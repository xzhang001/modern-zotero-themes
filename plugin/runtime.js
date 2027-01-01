(function (scope) {
  "use strict";
  scope.MZTCreateRuntime = function ({ Zotero, Services, Ci, Cu, rootURI, id, version, themes, collectionIcons, readingProgress, themeEditor, paneImage }) {
    // Gecko caches stylesheets by URL, and an upgraded XPI keeps the same jar: URL, so without a
    // per-startup query the old CSS stays in effect until Zotero restarts.
    const assetQuery = `?v=${encodeURIComponent(version || "dev")}.${Date.now()}`;
    const prefix = "extensions.modernZoteroThemes.";
    const defaults = { theme: "modern-light", layout: "modern", emptyFields: "hide", folderIcons: "color", pageTheme: "zotero",
      readingProgress: "show" };
    const layouts = ["modern", "classic"];
    const emptyFieldModes = ["hide", "show"];
    const folderIconModes = ["color", "mono"];
    // Reading page: the theme's own page, Zotero's unthemed page, Zotero's reader setting (Aa menu), or a theme ID.
    const pageModes = ["follow", "original", "zotero"];
    const readingProgressModes = ["show", "hide"];
    const stylesheets = { "mzt-components": "styles/modern.css", "mzt-layout": "styles/layout.css",
      "mzt-collection-icons-sheet": "styles/collection-icons.css", "mzt-theme-editor-sheet": "styles/theme-editor.css" };
    // Custom collection icons: JSON map of Zotero libraryKey ("<libraryID>/<key>") to a validated entry.
    // Local to this profile by design; Zotero has no synced field for it.
    const iconsPref = prefix + "collectionIcons";
    // The user's colors for built-in themes: JSON map of theme ID to { colorKey: "#rrggbb" }.
    const overridesPref = prefix + "themeOverrides";
    // Themes the user made or imported: JSON array of { id, name, mode, colors, page }.
    const customThemesPref = prefix + "customThemes";
    const customIDPattern = /^custom-[a-z0-9]+$/;
    const libraryKeyPattern = /^\d+\/[23456789ABCDEFGHIJKLMNPQRSTUVWXYZ]{8}$/;
    const menuItemID = "mzt-set-collection-icon";
    const rootAttributes = ["data-mzt-theme", "data-mzt-layout", "data-mzt-empty-fields", "data-mzt-folder-icons",
      "data-mzt-zotero-scheme"];
    // Zotero's General → Appearance setting (Zotero 7–11).
    const appearancePref = "browser.theme.toolbar-theme";
    const appearances = { dark: 0, light: 1, auto: 2 };
    // Built-in views that close each library in the collection tree. The modern layout opens a gap with a
    // divider above the first one by shifting that row and every row after it (rows are absolutely
    // positioned by Zotero, so no real space can be inserted). Computed from Zotero's row data because
    // the virtualized list appends rows in scroll order, so DOM neighbours are not reliable.
    const builtInRowTypes = new Set(["search", "publications", "duplicates", "unfiled", "retracted", "trash"]);
    const sectionStartAttribute = "data-mzt-section-start";
    const sectionShiftProperty = "--mzt-section-shift";
    const sectionTotalProperty = "--mzt-section-shift-total";
    // "collection-tree-row-3"; Zotero 11 puts the tab ID in the middle in all but a window's first library view.
    const rowIDPattern = /^collection-tree(?:-.+)?-row-(\d+)$/;
    // Reader tabs load reader.html in a <browser> inside the main window, and the PDF view loads viewer.html
    // in a frame inside that; note editors (item pane, reader side pane) load editor.html in an iframe inside
    // <note-editor>. Their stylesheets can't be linked from the plugin (these pages' principal can't load
    // jar:/file: URLs), so the text is read once at startup and injected.
    const frameKinds = {
      "resource://zotero/reader/reader.html": { kind: "reader", file: "styles/reader.css" },
      "resource://zotero/reader/pdf/web/viewer.html": { kind: "viewer", file: "styles/viewer.css" },
      "resource://zotero/note-editor/editor.html": { kind: "note", file: "styles/note.css" }
    };
    // data-mzt-zotero-scheme is Zotero's own light/dark appearance (the main window's prefers-color-scheme,
    // which the plugin's color-scheme doesn't change), not the plugin theme's mode.
    const frameAttributes = ["data-mzt-theme", "data-mzt-layout", "data-mzt-zotero-scheme"];
    const frameCSS = new Map();
    const windows = new Map();
    const subscribers = new Set();
    let paneID;
    let active = false;
    // The open theme editor, and the theme it is previewing in place of the one in use (not saved yet).
    let editor = null;
    let draft = null;
    function settings() {
      return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) =>
        [key, Services.prefs.getStringPref(prefix + key, fallback)]));
    }
    // Up to 0.14 the default was to match the system with a light and a dark theme. The first window after
    // the upgrade (or a new install) keeps the theme that would show now, then "mode" marks this as done.
    function migrateMode(dark) {
      const legacy = key => Services.prefs.getStringPref(prefix + key, "");
      if (legacy("mode") === "fixed") return;
      const theme = themes.get(legacy(dark ? "darkTheme" : "lightTheme"), dark ? "dark" : "light");
      Services.prefs.setStringPref(prefix + "theme", theme.id);
      Services.prefs.setStringPref(prefix + "mode", "fixed");
      for (const key of ["lightTheme", "darkTheme"]) Services.prefs.clearUserPref(prefix + key);
    }
    function storedOverrides() {
      let parsed;
      try { parsed = JSON.parse(Services.prefs.getStringPref(overridesPref, "{}")); }
      catch (error) { return {}; }
      const out = {};
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return out;
      for (const [themeID, overrides] of Object.entries(parsed)) {
        if (!themes.themes.some(t => t.id === themeID)) continue;
        try { out[themeID] = themes.parseOverrides(overrides); }
        catch (error) { /* Skip a theme whose stored colors this version can't read. */ }
      }
      return out;
    }
    function storedCustomThemes() {
      let parsed;
      try { parsed = JSON.parse(Services.prefs.getStringPref(customThemesPref, "[]")); }
      catch (error) { return []; }
      if (!Array.isArray(parsed)) return [];
      const out = [];
      for (const entry of parsed) {
        if (!customIDPattern.test(entry?.id || "") || out.some(t => t.id === entry.id)) continue;
        try { out.push(themes.userTheme(entry, entry.id)); }
        catch (error) { /* Skip a theme this version can't read. */ }
      }
      return out;
    }
    function writeCustomThemes(list) {
      Services.prefs.setStringPref(customThemesPref, JSON.stringify(list.map(({ id, name, mode, colors, page }) =>
        ({ id, name, mode, colors, page }))));
    }
    const isBuiltIn = themeID => themes.themes.some(t => t.id === themeID);
    function allThemes() { return [...themes.themes, ...storedCustomThemes()]; }
    // A theme as saved: a user theme, or a built-in one with the user's colors. Unknown IDs fall back like themes.get().
    function customized(themeID) {
      const custom = isBuiltIn(themeID) ? null : storedCustomThemes().find(t => t.id === themeID);
      if (custom) return custom;
      const base = themes.get(themeID);
      try { return themes.customize(base, storedOverrides()[base.id]); }
      catch (error) { Zotero.logError(error); return base; }
    }
    // The theme in use as shown right now: the editor's preview while there is one.
    function shown(themeID) {
      return draft && editor?.themeID === themeID ? draft : customized(themeID);
    }
    function notify() {
      for (const callback of subscribers) {
        try { callback(); } catch (error) { Zotero.logError(error); }
      }
    }
    // Only the color tokens: called for every step of a color being dragged in the editor.
    function previewTokens() {
      const theme = shown(settings().theme);
      const css = themes.css(theme);
      const iconCSS = collectionIcons.css(theme.mode);
      for (const [win, state] of windows) {
        if (win.closed) continue;
        state.tokens.textContent = css;
        state.iconStyles.textContent = iconCSS;
        for (const frame of state.frames.values()) {
          try { frame.tokens.textContent = css; } catch (error) { /* Frame already gone. */ }
        }
      }
      notify();
    }
    function closeEditor() {
      const open = editor;
      editor = null;
      draft = null;
      open?.close();
    }
    function update() {
      // Switching to another theme ends an edit of the previous one.
      if (editor && settings().theme !== editor.themeID) closeEditor();
      for (const [win, state] of windows) {
        if (win.closed) { detach(win); continue; }
        const config = settings();
        const theme = shown(config.theme);
        const layout = layouts.includes(config.layout) ? config.layout : defaults.layout;
        state.tokens.textContent = themes.css(theme);
        state.iconStyles.textContent = collectionIcons.css(theme.mode);
        win.document.documentElement.setAttribute("data-mzt-theme", theme.id);
        win.document.documentElement.setAttribute("data-mzt-layout", layout);
        win.document.documentElement.setAttribute("data-mzt-zotero-scheme", state.media.matches ? "dark" : "light");
        win.document.documentElement.setAttribute("data-mzt-empty-fields",
          emptyFieldModes.includes(config.emptyFields) ? config.emptyFields : defaults.emptyFields);
        win.document.documentElement.setAttribute("data-mzt-folder-icons",
          folderIconModes.includes(config.folderIcons) ? config.folderIcons : defaults.folderIcons);
        markCollectionSections(win);
        state.page = pageFor(config, theme);
        state.readingProgress = config.readingProgress !== "hide";
        for (const frameDoc of Array.from(state.frames.keys())) paintFrame(win, frameDoc);
      }
      notify();
    }
    // The collection trees of a window, each with the data behind its rows: one per library view in
    // Zotero 11 (possibly none), and a single one before that. `view` is missing while Zotero is still loading it.
    function collectionTrees(win) {
      const pane = win.ZoteroPane;
      const trees = pane?.libraryViews
        ? Array.from(pane.libraryViews, view => ({ view: view.collectionsView, tree: view.getElement("zotero-collections-tree") }))
        : [{ view: pane?.collectionsView, tree: win.document.getElementById?.("zotero-collections-tree") }];
      return trees.filter(({ tree }) => tree);
    }
    const rowIndex = row => Number(row.id.match(rowIDPattern)?.[1] ?? -1);
    function collectionRows(tree) {
      return Array.from(tree.querySelectorAll('.row[id^="collection-tree"]')).filter(row => rowIndex(row) >= 0);
    }
    function storedIcons() {
      let parsed;
      try { parsed = JSON.parse(Services.prefs.getStringPref(iconsPref, "{}")); }
      catch (error) { return new Map(); }
      const entries = new Map();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return entries;
      for (const [key, value] of Object.entries(parsed)) {
        if (!libraryKeyPattern.test(key)) continue;
        try {
          const entry = collectionIcons.validate(value);
          if (entry) entries.set(key, entry);
        }
        catch (error) { /* Skip entries this version can't show. */ }
      }
      return entries;
    }
    function decorateIcon(row, treeRow, icons) {
      const icon = row.querySelector?.(".cell-icon");
      if (!icon) return;
      const entry = treeRow?.type === "collection" ? icons.get(treeRow.ref?.libraryKey) : null;
      if (entry?.icon) icon.setAttribute("data-mzt-icon", entry.icon);
      else icon.removeAttribute("data-mzt-icon");
      if (entry?.emoji) icon.setAttribute("data-mzt-emoji", entry.emoji);
      else icon.removeAttribute("data-mzt-emoji");
      if (entry?.color) icon.style.setProperty("--mzt-icon-color", `var(--mzt-icon-${entry.color})`);
      else icon.style.removeProperty("--mzt-icon-color");
    }
    function markCollectionSections(win) {
      collectionTrees(win).forEach(markTree);
    }
    function markTree({ view, tree }) {
      if (!view) return;
      const builtIn = index => builtInRowTypes.has(view.getRow(index)?.type);
      // shifts[i]: section starts at or before row i
      const shifts = [];
      for (let i = 0, shift = 0; i < view.rowCount; i++) {
        if (i > 0 && builtIn(i) && !builtIn(i - 1)) shift++;
        shifts.push(shift);
      }
      tree.style.setProperty(sectionTotalProperty, shifts.length ? shifts[shifts.length - 1] : 0);
      const icons = storedIcons();
      for (const row of collectionRows(tree)) {
        const index = rowIndex(row);
        decorateIcon(row, view.getRow(index), icons);
        const shift = shifts[index] ?? 0;
        row.toggleAttribute(sectionStartAttribute, index > 0 && shift > shifts[index - 1]);
        if (shift) row.style.setProperty(sectionShiftProperty, shift);
        else row.style.removeProperty(sectionShiftProperty);
      }
    }
    function unmarkTree(tree) {
      for (const row of collectionRows(tree)) {
        row.removeAttribute(sectionStartAttribute);
        row.style.removeProperty(sectionShiftProperty);
        decorateIcon(row, null, new Map());
      }
      tree.style.removeProperty(sectionTotalProperty);
    }
    // Follows the library views a window has right now: watches new collection trees and lets go of closed ones.
    function syncLibraryViews(win) {
      const state = windows.get(win);
      if (!state) return;
      const trees = collectionTrees(win);
      for (const [tree, observer] of state.sections) {
        if (trees.some(entry => entry.tree === tree)) continue;
        observer.disconnect();
        state.sections.delete(tree);
      }
      for (const { tree } of trees) {
        if (state.sections.has(tree)) continue;
        // Only this tree, but with its data looked up each time: Zotero may still be loading it now.
        const observer = new win.MutationObserver(() => collectionTrees(win).filter(entry => entry.tree === tree).forEach(markTree));
        observer.observe(tree, { childList: true, subtree: true });
        state.sections.set(tree, observer);
      }
      markCollectionSections(win);
    }
    // "Set Icon…" in the collection context menu, shown only for collections.
    function addIconMenu(win) {
      const doc = win.document;
      const menu = doc.getElementById?.("zotero-collectionmenu");
      if (!menu || !doc.createXULElement) return null;
      const t = collectionIcons.strings[String(Zotero.locale || "").startsWith("zh") ? "zh" : "en"];
      const item = doc.createXULElement("menuitem");
      item.id = menuItemID;
      item.setAttribute("label", t.menu);
      const separator = doc.createXULElement("menuseparator");
      // Must stay after Zotero's own entries: buildCollectionContextMenu() maps its options to
      // menu.childNodes by index, so anything inserted in between shifts and breaks the whole menu.
      menu.append(separator, item);
      // The one collection the menu is for. Since Zotero 11, right-clicking an unselected row leaves the
      // selection alone and marks that row as the target instead.
      const menuCollection = () => {
        const pane = win.ZoteroPane;
        const active = collectionTrees(win).find(({ view }) => view && view === pane.collectionsView);
        if (!active) return null;
        const rows = collectionRows(active.tree);
        const target = rows.find(row => row.classList?.contains("target"));
        // getCollectionTreeRow() throws for a multiple selection in Zotero 10 and later.
        const treeRows = target ? [active.view.getRow(rowIndex(target))]
          : pane.getCollectionTreeRows?.() ?? [pane.getCollectionTreeRow?.()];
        const ref = treeRows.length === 1 && treeRows[0]?.type === "collection" ? treeRows[0].ref : null;
        if (!libraryKeyPattern.test(ref?.libraryKey)) return null;
        const focused = active.view.selection?.focused;
        return { key: ref.libraryKey, anchor: target || rows.find(row => rowIndex(row) === focused) || active.tree };
      };
      // Read when the menu opens: Zotero may clear the target row before the command arrives.
      let chosen = null;
      const showing = event => {
        if (event.target !== menu) return;
        chosen = menuCollection();
        item.hidden = separator.hidden = !chosen;
      };
      const command = event => {
        // The menu's own handler throws in Zotero 7 for items it doesn't know.
        event.stopPropagation();
        if (!chosen) return;
        const { key, anchor } = chosen;
        collectionIcons.openPicker({
          win, anchor, current: storedIcons().get(key) || null, locale: Zotero.locale,
          onChange: entry => api.setCollectionIcon(key, entry)
        });
      };
      menu.addEventListener("popupshowing", showing);
      item.addEventListener("command", command);
      return {
        remove() {
          menu.removeEventListener("popupshowing", showing);
          item.remove();
          separator.remove();
        }
      };
    }
    // Not Zotero.File.getContentsFromURLAsync: it goes through Zotero.HTTP, which fails to parse jar: URLs
    // containing "@", and an installed XPI is named after the add-on ID. A channel reads them fine.
    function readResource(url) {
      const channel = Services.io.newChannelFromURI(Services.io.newURI(url), null,
        Services.scriptSecurityManager.getSystemPrincipal(), null,
        Ci.nsILoadInfo.SEC_ALLOW_CROSS_ORIGIN_SEC_CONTEXT_IS_NULL, Ci.nsIContentPolicy.TYPE_OTHER);
      return Zotero.File.getContentsAsync(channel, "UTF-8");
    }
    // undefined leaves the page to Zotero's reader setting (the default, also for unknown stored values);
    // null is Zotero's unthemed page.
    function pageFor(config, theme) {
      if (config.pageTheme === "original") return null;
      if (config.pageTheme === "follow") return themes.readerTheme(theme);
      const fixed = themes.themes.find(t => t.id === config.pageTheme);
      return fixed ? themes.readerTheme(fixed) : undefined;
    }
    function paintFrame(win, frameDoc) {
      const state = windows.get(win);
      const frame = state?.frames.get(frameDoc);
      if (!frame) return;
      try {
        frame.tokens.textContent = state.tokens.textContent;
        const source = win.document.documentElement;
        const values = { "data-mzt-theme": source.getAttribute("data-mzt-theme"),
          "data-mzt-layout": source.getAttribute("data-mzt-layout"),
          "data-mzt-zotero-scheme": state.media.matches ? "dark" : "light" };
        for (const name of frameAttributes) frameDoc.documentElement.setAttribute(name, values[name]);
      }
      catch (error) {
        // The tab closed without an unload reaching us; the document is gone.
        state.frames.delete(frameDoc);
        return;
      }
      if (frame.kind === "reader") applyPage(win, frameDoc).catch(error => Zotero.logError(error));
      if (frame.kind === "viewer") syncProgress(state, frame, frameDoc);
    }
    // The page is drawn by Zotero's reader from its light/dark reading theme. Setting them on the reader's
    // state (not Zotero's prefs or its synced custom themes) keeps the user's own reader settings intact;
    // picking a theme in the reader's Aa menu still works until the plugin's page setting changes again.
    async function applyPage(win, frameDoc) {
      const frame = windows.get(win)?.frames.get(frameDoc);
      if (!frame) return;
      const page = windows.get(win).page;
      const key = page === undefined ? "zotero" : JSON.stringify(page);
      if (frame.pageKey === key) return;
      // Matched by browsing context ID: document wrappers seen from this sandbox and from Zotero differ.
      const contextID = frame.frameWin?.browsingContext?.id;
      frame.instance ||= contextID !== undefined
        && Zotero.Reader?._readers?.find(reader => reader._iframe?.browsingContext?.id === contextID);
      if (!frame.instance) return;
      frame.pageKey = key;
      try { await frame.instance._initPromise; }
      catch (error) { return; }
      if (windows.get(win)?.frames.get(frameDoc) !== frame || frame.pageKey !== key) return;
      const reader = frame.instance._internalReader;
      // Zotero versions without reading themes have neither.
      if (typeof reader?._updateState !== "function" || typeof reader.setLightTheme !== "function") return;
      if (page === undefined) {
        if (frame.pageApplied) restorePage(frame);
        return;
      }
      // The whole update object must live in the reader's scope, or its code sees an opaque wrapper.
      reader._updateState(Cu.cloneInto({ lightTheme: page, darkTheme: page }, frame.instance._iframeWindow));
      frame.pageApplied = true;
    }
    // The progress bar sits at the top of the reader's view container that holds this PDF frame.
    function syncProgress(state, frame, frameDoc) {
      if (state.readingProgress && !frame.progress) {
        try {
          const host = frame.frameWin?.frameElement?.parentElement;
          frame.progress = host && readingProgress.attach({ viewerDoc: frameDoc, host, locale: Zotero.locale }) || null;
        }
        catch (error) { Zotero.logError(error); }
      }
      else if (!state.readingProgress && frame.progress) {
        frame.progress.remove();
        frame.progress = null;
      }
    }
    function restorePage(frame) {
      frame.pageApplied = false;
      try {
        const reader = frame.instance._internalReader;
        reader.setLightTheme(Zotero.Prefs.get("reader.lightTheme"));
        reader.setDarkTheme(Zotero.Prefs.get("reader.darkTheme"));
      }
      catch (error) { /* Reader already closed. */ }
    }
    function attachFrame(win, frameDoc) {
      const state = windows.get(win);
      const spec = frameKinds[frameDoc?.documentURI];
      if (!state || !spec || !frameCSS.has(spec.kind) || state.frames.has(frameDoc)) return;
      const parent = frameDoc.head || frameDoc.documentElement;
      if (!parent) return;
      // Zotero 11 moves a reader tab to another window together with its document.
      for (const other of windows.keys()) if (other !== win) detachFrame(other, frameDoc);
      const tokens = frameDoc.createElement("style");
      tokens.id = "mzt-" + spec.kind + "-tokens";
      const sheet = frameDoc.createElement("style");
      sheet.id = "mzt-" + spec.kind;
      sheet.textContent = frameCSS.get(spec.kind);
      const frameWin = frameDoc.defaultView;
      const unload = () => detachFrame(win, frameDoc);
      // A reader tab with its sheet draws its own card edge (reader.css); the <browser>'s border steps aside.
      const host = spec.kind === "reader"
        ? Array.from(win.document.querySelectorAll?.("browser.reader") || []).find(browser => browser.contentDocument === frameDoc)
        : null;
      host?.setAttribute("data-mzt-framed", "true");
      state.frames.set(frameDoc, { kind: spec.kind, sheet, tokens, frameWin, unload, host });
      // After the page's own sheet, so equal-specificity rules resolve to the theme; the plugin sheet last
      // so its layout-specific overrides beat the shared tokens.
      parent.append(tokens, sheet);
      frameWin?.addEventListener("unload", unload, { once: true });
      paintFrame(win, frameDoc);
      // PDF views already open inside a reader that was open before the plugin started.
      for (const frame of frameDoc.querySelectorAll?.("iframe") || []) attachFrame(win, frame.contentDocument);
    }
    function detachFrame(win, frameDoc, { restore = false } = {}) {
      const state = windows.get(win);
      const frame = state?.frames.get(frameDoc);
      if (!frame) return;
      state.frames.delete(frameDoc);
      if (restore && frame.pageApplied) restorePage(frame);
      frame.progress?.remove();
      try {
        frame.host?.removeAttribute("data-mzt-framed");
        frame.frameWin?.removeEventListener("unload", frame.unload);
        frame.sheet.remove();
        frame.tokens.remove();
        for (const name of frameAttributes) frameDoc.documentElement.removeAttribute(name);
      }
      catch (error) { /* Already unloaded. */ }
    }
    // Reader tabs and note editors that are already open in a window.
    function attachOpenFrames(win) {
      const doc = win.document;
      for (const browser of doc.querySelectorAll?.("browser.reader") || []) attachFrame(win, browser.contentDocument);
      for (const frame of doc.querySelectorAll?.("note-editor #editor-view") || []) attachFrame(win, frame.contentDocument);
    }
    function attach(win) {
      if (!active || windows.has(win) || win.closed) return;
      const doc = win.document;
      const root = doc.documentElement;
      const links = Object.entries(stylesheets).map(([linkID, path]) => {
        const link = doc.createElementNS("http://www.w3.org/1999/xhtml", "link");
        link.id = linkID;
        link.rel = "stylesheet";
        link.href = rootURI + path + assetQuery;
        return link;
      });
      const tokens = doc.createElementNS("http://www.w3.org/1999/xhtml", "style");
      tokens.id = "mzt-tokens";
      const iconStyles = doc.createElementNS("http://www.w3.org/1999/xhtml", "style");
      iconStyles.id = "mzt-collection-icons";
      const media = win.matchMedia("(prefers-color-scheme: dark)");
      const unload = () => detach(win);
      // hasAttribute: on XUL elements Zotero 7 (Gecko 115) returns "" rather than null for a missing attribute.
      const previous = Object.fromEntries(rootAttributes.map(name => [name, root.hasAttribute(name) ? root.getAttribute(name) : null]));
      const menu = addIconMenu(win);
      // DOMContentLoaded from reader tabs (and frames inside them) reaches the main window, as Zotero's own
      // reader listener relies on.
      const frameLoaded = event => attachFrame(win, event.target);
      windows.set(win, { links, tokens, iconStyles, media, unload, previous, sections: new Map(), menu, frameLoaded,
        frames: new Map() });
      root.append(...links, tokens, iconStyles);
      syncLibraryViews(win);
      migrateMode(media.matches);
      media.addEventListener("change", update);
      win.addEventListener("unload", unload, { once: true });
      win.addEventListener("DOMContentLoaded", frameLoaded, true);
      update();
      attachOpenFrames(win);
    }
    function detach(win) {
      const state = windows.get(win);
      if (!state) return;
      if (editor?.win === win) closeEditor();
      state.media.removeEventListener("change", update);
      win.removeEventListener("unload", state.unload);
      win.removeEventListener("DOMContentLoaded", state.frameLoaded, true);
      for (const frameDoc of Array.from(state.frames.keys())) detachFrame(win, frameDoc, { restore: true });
      for (const [tree, observer] of state.sections) {
        observer.disconnect();
        unmarkTree(tree);
      }
      state.menu?.remove();
      win.document.getElementById?.("mzt-icon-picker")?.hidePopup?.();
      for (const link of state.links) link.remove();
      state.tokens.remove();
      state.iconStyles.remove();
      const root = win.document.documentElement;
      root.removeAttribute("data-mzt-preview-focus");
      for (const [name, value] of Object.entries(state.previous)) {
        if (value === null) root.removeAttribute(name);
        else root.setAttribute(name, value);
      }
      windows.delete(win);
      // Reader tabs that were moved out of this window (Zotero 11) lost their styles above.
      for (const other of windows.keys()) if (active && !other.closed) attachOpenFrames(other);
    }
    const observer = { observe: update };
    // `kind`: "builtin" edits a built-in theme's colors, "custom" a user theme, "new" makes a user theme
    // starting from `fromID`. The editor previews over the theme in use and closes if that changes.
    function openEditor(kind, themeID, fromID) {
      if (!active || !themeEditor) return null;
      const win = Zotero.getMainWindow?.();
      if (!win || !windows.has(win)) return null;
      if (kind !== "new" && settings().theme !== themeID) api.set("theme", themeID);
      closeEditor();
      const inUse = settings().theme;
      const current = customized(kind === "new" ? fromID : themeID);
      const reference = kind === "builtin" ? themes.get(themeID) : current;
      const done = () => {
        if (editor !== opened) return false;
        editor = null;
        draft = null;
        return true;
      };
      const handle = themeEditor.open({
        win, themes, locale: Zotero.locale, kind, reference, start: current,
        choices: kind === "new" ? allThemes().map(t => customized(t.id)) : null,
        onPreview({ mode, colors, page }) {
          if (editor !== opened) return;
          draft = themes.validate({ ...customized(inUse), mode, colors, page });
          previewTokens();
        },
        onSave(theme) {
          if (!done()) return;
          if (kind === "builtin") {
            api.setThemeOverrides(themeID, Object.fromEntries(Object.entries(theme.colors)
              .filter(([key, color]) => color !== reference.colors[key])));
          }
          else if (kind === "custom") api.updateTheme(themeID, theme);
          else api.set("theme", api.createTheme(theme));
          previewTokens();
        },
        onDelete() {
          if (!done()) return;
          api.deleteTheme(themeID);
        },
        onCancel() {
          if (done()) previewTokens();
        }
      });
      const opened = { win, themeID: inUse, close: handle.close };
      editor = opened;
      win.focus();
      return handle;
    }
    const api = {
      // Built-in themes; allThemes() adds the user's.
      themes: themes.themes,
      allThemes,
      isCustomTheme: themeID => !isBuiltIn(themeID) && storedCustomThemes().some(t => t.id === themeID),
      settings,
      set(key, value) {
        if (!active) return;
        if (!Object.prototype.hasOwnProperty.call(defaults, key)) throw new Error("Unknown setting");
        if (key === "layout") {
          if (!layouts.includes(value)) throw new Error("Invalid layout");
        }
        else if (key === "emptyFields") {
          if (!emptyFieldModes.includes(value)) throw new Error("Invalid empty field mode");
        }
        else if (key === "folderIcons") {
          if (!folderIconModes.includes(value)) throw new Error("Invalid folder icon mode");
        }
        else if (key === "readingProgress") {
          if (!readingProgressModes.includes(value)) throw new Error("Invalid reading progress mode");
        }
        else if (key === "pageTheme") {
          if (!pageModes.includes(value) && !themes.themes.some(t => t.id === value)) throw new Error("Invalid page theme");
        }
        else if (!allThemes().some(t => t.id === value)) throw new Error("Invalid theme");
        Services.prefs.setStringPref(prefix + key, value);
      },
      collectionIcon(libraryKey) {
        return storedIcons().get(libraryKey) || null;
      },
      // entry: { icon, color } or { emoji }; null restores Zotero's folder icon.
      setCollectionIcon(libraryKey, entry) {
        if (!active) return;
        if (!libraryKeyPattern.test(libraryKey)) throw new Error("Invalid collection");
        const normalized = collectionIcons.validate(entry);
        const icons = storedIcons();
        if (normalized) icons.set(libraryKey, normalized);
        else icons.delete(libraryKey);
        Services.prefs.setStringPref(iconsPref, JSON.stringify(Object.fromEntries(icons)));
      },
      // The theme as shown: built-in colors with the user's saved ones (or the editor's preview).
      theme(themeID) { return customized(themeID); },
      themeOverrides(themeID) { return { ...(storedOverrides()[themeID] || {}) }; },
      // overrides: { colorKey: "#rrggbb" }; empty or null goes back to the theme's own colors.
      setThemeOverrides(themeID, overrides) {
        if (!active) return;
        if (!themes.themes.some(t => t.id === themeID)) throw new Error("Invalid theme");
        const all = storedOverrides();
        const base = themes.get(themeID);
        const changed = Object.entries(themes.parseOverrides(overrides || {})).filter(([key, color]) => color !== base.colors[key]);
        if (changed.length) all[themeID] = Object.fromEntries(changed);
        else delete all[themeID];
        Services.prefs.setStringPref(overridesPref, JSON.stringify(all));
      },
      // A new user theme from { name, mode, colors, page } or { name, base, colors }; returns its ID.
      createTheme(input) {
        if (!active) return null;
        const id = "custom-" + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36);
        const theme = themes.userTheme(input, id);
        writeCustomThemes([...storedCustomThemes(), theme]);
        return id;
      },
      updateTheme(themeID, input) {
        if (!active) return;
        const list = storedCustomThemes();
        const index = list.findIndex(t => t.id === themeID);
        if (index < 0) throw new Error("Not a user theme");
        list[index] = themes.userTheme(input, themeID);
        writeCustomThemes(list);
      },
      // Deleting the theme in use switches to the built-in default of the same mode.
      deleteTheme(themeID) {
        if (!active) return;
        const list = storedCustomThemes();
        const theme = list.find(t => t.id === themeID);
        if (!theme) throw new Error("Not a user theme");
        if (settings().theme === themeID) api.set("theme", themes.get(null, theme.mode).id);
        writeCustomThemes(list.filter(t => t.id !== themeID));
      },
      // The text of a theme file (as exportTheme writes); returns the new theme's ID.
      importTheme(text) {
        let data;
        try { data = JSON.parse(text); }
        catch (error) { throw Object.assign(new Error("json"), { code: "json", detail: "" }); }
        return api.createTheme(data);
      },
      exportTheme(themeID) { return themes.exportTheme(customized(themeID)); },
      // Opens the floating editor in the main window for a theme, switching to it first.
      editTheme(themeID) {
        if (!allThemes().some(t => t.id === themeID)) throw new Error("Invalid theme");
        return openEditor(isBuiltIn(themeID) ? "builtin" : "custom", themeID);
      },
      // Opens the editor to make a new theme, starting from a theme's colors (the one in use by default).
      newTheme(fromID = settings().theme) {
        if (!allThemes().some(t => t.id === fromID)) throw new Error("Invalid theme");
        return openEditor("new", null, fromID);
      },
      // Only called from an explicit button in the settings pane; never changed on the user's behalf.
      setZoteroAppearance(value) {
        if (!active) return;
        if (!Object.prototype.hasOwnProperty.call(appearances, value)) throw new Error("Invalid appearance");
        Services.prefs.setIntPref(appearancePref, appearances[value]);
      },
      subscribe(callback) { subscribers.add(callback); return () => subscribers.delete(callback); }
    };
    return {
      attach, detach, syncLibraryViews,
      async start() {
        if (active) return;
        active = true;
        Zotero.ModernZoteroThemes = api;
        Services.prefs.addObserver(prefix, observer);
        Services.prefs.addObserver(appearancePref, observer);
        // Without them reader tabs just keep Zotero's look; the rest of the plugin still starts.
        const loadingFrameCSS = Promise.all(Object.values(frameKinds).map(spec =>
          (async () => readResource(rootURI + spec.file))()
            .then(css => typeof css === "string" && frameCSS.set(spec.kind, css))
            .catch(error => Zotero.logError(error))));
        const registeredPane = await Zotero.PreferencePanes.register({
          pluginID: id, label: "Modern Themes", src: rootURI + "preferences.xhtml", image: paneImage,
          scripts: [rootURI + "preferences.js"], stylesheets: [rootURI + "styles/preferences.css" + assetQuery]
        });
        if (!active) {
          Zotero.PreferencePanes.unregister(registeredPane);
          return;
        }
        paneID = registeredPane;
        await loadingFrameCSS;
        if (!active) return;
        for (const win of Zotero.getMainWindows()) attach(win);
      },
      stop() {
        if (!active) return;
        active = false;
        closeEditor();
        Services.prefs.removeObserver(prefix, observer);
        Services.prefs.removeObserver(appearancePref, observer);
        for (const win of Array.from(windows.keys())) detach(win);
        frameCSS.clear();
        if (Zotero.ModernZoteroThemes === api) delete Zotero.ModernZoteroThemes;
        // Let open settings panes release callbacks and disable their controls.
        for (const callback of subscribers) {
          try { callback(); } catch (error) { Zotero.logError(error); }
        }
        subscribers.clear();
        if (paneID && Zotero.PreferencePanes.unregister) Zotero.PreferencePanes.unregister(paneID);
        paneID = null;
      }
    };
  };
  if (typeof module !== "undefined") module.exports = scope.MZTCreateRuntime;
})(this);
