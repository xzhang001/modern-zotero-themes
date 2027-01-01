/* Floating theme editor in the main window: every color of one theme, grouped by use, previewed live. */
(function (scope) {
  "use strict";
  const groups = [
    { id: "accent", keys: ["accent"] },
    { id: "surfaces", keys: ["background", "sidebar", "toolbar", "elevated", "border", "shadow"] },
    { id: "text", keys: ["text", "muted", "subtle"] },
    { id: "selection", keys: ["selected", "selectedText", "inactiveSelected", "hover"] }
  ];
  // Areas of the main window and the color each is mostly painted in per layout
  // (null: in that layout the area shows its parent's color). Pointing at a color row
  // highlights the areas painted in it, or, for a color that paints no area by itself,
  // the areas it appears in.
  const regions = [
    { id: "selectedRow", selector: ":is(#zotero-collections-tree, .zotero-collections-tree, #zotero-items-tree, .zotero-items-tree) .row.selected",
      key: "selected", related: ["selectedText", "inactiveSelected", "accent"] },
    { id: "search", selector: ":is(#zotero-pane, library-view) :is(search-textbox, query-textbox)",
      key: { modern: "hover", classic: "elevated" }, related: ["elevated", "accent", "text", "subtle"] },
    { id: "currentTab", selector: "#tab-bar-container .tab.selected",
      key: { modern: "elevated", classic: "background" }, related: ["accent", "text", "shadow"] },
    { id: "columns", selector: ":is(#zotero-items-tree, .zotero-items-tree) .virtualized-table-header",
      key: { modern: "background", classic: "toolbar" }, related: ["muted", "border"] },
    { id: "sections", selector: ":is(#zotero-item-pane, .zotero-item-pane, #zotero-context-pane) collapsible-section > .head",
      key: { modern: null, classic: "toolbar" }, related: ["muted"] },
    { id: "toolbar", selector: ":is(#zotero-pane, library-view) .zotero-toolbar",
      key: { modern: null, classic: "toolbar" }, related: ["text", "hover", "border"] },
    { id: "tags", selector: ":is(#zotero-tag-selector-container, .zotero-tag-selector-container)", key: "sidebar",
      related: ["text", "muted", "border"] },
    { id: "collections", selector: ":is(#zotero-collections-pane, .zotero-collections-pane)", key: "sidebar",
      related: ["text", "hover", "inactiveSelected"] },
    { id: "items", selector: "#zotero-items-pane-container, .zotero-items-pane-container, #zotero-items-pane, .zotero-items-pane",
      key: "background", related: ["text", "muted", "hover", "border", "shadow"] },
    { id: "itemPane", selector: "#zotero-item-pane, .zotero-item-pane, #zotero-context-pane",
      key: "background", related: ["text", "subtle", "border", "accent", "shadow"] },
    { id: "titleBar", selector: "#zotero-title-bar, #titlebar", key: "sidebar", related: ["text", "muted", "hover"] }
  ];
  const regionKey = (region, layout) =>
    typeof region.key === "string" ? region.key : region.key[layout === "classic" ? "classic" : "modern"];
  // The areas a color's row points at.
  function regionsFor(key, layout) {
    const live = regions.filter(region => regionKey(region, layout) !== null);
    const main = live.filter(region => regionKey(region, layout) === key);
    return main.length ? main : live.filter(region => region.related.includes(key));
  }
  const strings = {
    en: {
      titles: { builtin: "Customize theme", custom: "Edit theme", new: "New theme" },
      close: "Close", cancel: "Cancel", save: "Save", create: "Create", resetAll: "Reset all",
      delete: "Delete", export: "Export…", name: "Name", from: "Start from", newName: "My theme",
      confirmDelete: name => `Delete the theme “${name}”? This can't be undone.`,
      exported: "Exported", exportFailed: "Export failed",
      resetColor: "Reset to the original color", invalid: "Use #rrggbb",
      regions: {
        selectedRow: "Selected row", search: "Search box", currentTab: "Current tab", columns: "Column headers",
        sections: "Section headers", toolbar: "Toolbar", tags: "Tag selector", collections: "Collections pane",
        items: "Item list", itemPane: "Item pane", titleBar: "Title bar"
      },
      groups: { accent: "Accent", surfaces: "Surfaces", text: "Text", selection: "Selection & hover" },
      colors: {
        accent: "Accent", background: "Background", sidebar: "Sidebar",
        toolbar: "Toolbar", elevated: "Menus & popups", border: "Borders", shadow: "Shadow", text: "Text",
        muted: "Secondary text", subtle: "Tertiary text", selected: "Selected row", selectedText: "Selected row text",
        inactiveSelected: "Unfocused selection", hover: "Hover"
      }
    },
    zh: {
      titles: { builtin: "自定义主题", custom: "编辑主题", new: "新建主题" },
      close: "关闭", cancel: "取消", save: "保存", create: "创建", resetAll: "全部重置",
      delete: "删除", export: "导出…", name: "名称", from: "基于", newName: "我的主题",
      confirmDelete: name => `删除主题「${name}」？删除后无法恢复。`,
      exported: "已导出", exportFailed: "导出失败",
      resetColor: "恢复原来的颜色", invalid: "格式为 #rrggbb",
      regions: {
        selectedRow: "选中行", search: "搜索框", currentTab: "当前标签页", columns: "列标题",
        sections: "分区标题", toolbar: "工具栏", tags: "标签选择器", collections: "分类栏",
        items: "条目列表", itemPane: "条目信息栏", titleBar: "标题栏"
      },
      groups: { accent: "强调色", surfaces: "背景", text: "文字", selection: "选中与悬停" },
      colors: {
        accent: "强调色", background: "内容背景", sidebar: "侧栏",
        toolbar: "工具栏", elevated: "菜单与弹出层", border: "边框与分隔线", shadow: "阴影", text: "正文",
        muted: "次要文字", subtle: "辅助文字", selected: "选中行", selectedText: "选中行文字",
        inactiveSelected: "未聚焦的选中行", hover: "悬停"
      }
    }
  };

  // kind: "builtin" (a built-in theme's colors), "custom" (a user theme) or "new".
  // reference: the theme changes are marked against and reset to; start: the colors to begin with;
  // choices: for "new", the themes it can start from. onPreview(theme) on every change;
  // onSave(theme), onDelete() or onCancel() end it. theme: { name, mode, colors, page }.
  function open({ win, themes, locale, kind, reference, start, choices, onPreview, onSave, onDelete, onCancel }) {
    const doc = win.document;
    const t = strings[String(locale || "").startsWith("zh") ? "zh" : "en"];
    for (const id of ["mzt-theme-editor", "mzt-inspect-layer"]) doc.getElementById(id)?.remove();
    const html = (tag, className, text) => {
      const node = doc.createElementNS("http://www.w3.org/1999/xhtml", tag);
      if (className) node.className = className;
      if (text) node.textContent = text;
      return node;
    };
    const button = (className, text, title) => {
      const node = html("button", className, text);
      node.type = "button";
      if (title) node.title = title;
      return node;
    };
    let ref = reference;
    const draft = { ...start.colors };
    // Colors the user set by hand in this session; a new accent doesn't overwrite them.
    const manual = new Set();
    const current = () => ({
      name: nameInput?.value.trim() || (kind === "new" ? t.newName : start.name),
      mode: ref.mode, colors: { ...draft }, page: { ...ref.page }
    });

    // The panel keeps the colors it opened with, so it stays readable whatever is being tried.
    const panel = html("div");
    panel.id = "mzt-theme-editor";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", t.titles[kind]);
    // Outlines over the main window when hovering a color row: under the panel and never takes the pointer.
    const layer = html("div");
    layer.id = "mzt-inspect-layer";
    const paint = theme => {
      for (const node of [panel, layer]) {
        node.style.colorScheme = theme.mode;
        for (const key of themes.colorKeys) node.style.setProperty("--mzt-e-" + key, theme.colors[key]);
      }
    };
    paint(start);

    const head = html("div", "mzt-e-head");
    const titles = html("div", "mzt-e-titles");
    titles.append(html("div", "mzt-e-title", t.titles[kind]));
    if (kind === "builtin") titles.append(html("div", "mzt-e-subtitle", reference.name));
    const close = button("mzt-e-close", "×", t.close);
    close.setAttribute("aria-label", t.close);
    head.append(titles, close);

    // A user theme has a name; a new one also picks the theme it starts from.
    let nameInput = null;
    let fromSelect = null;
    const fields = html("div", "mzt-e-fields");
    if (kind !== "builtin") {
      const nameRow = html("label", "mzt-e-field");
      nameInput = html("input", "mzt-e-text");
      nameInput.type = "text";
      nameInput.maxLength = 60;
      nameInput.placeholder = t.newName;
      nameInput.value = kind === "new" ? "" : start.name;
      nameRow.append(html("span", "mzt-e-field-label", t.name), nameInput);
      fields.append(nameRow);
    }
    if (kind === "new") {
      const fromRow = html("label", "mzt-e-field");
      fromSelect = html("select", "mzt-e-select");
      for (const theme of choices) {
        const option = html("option", null, theme.name);
        option.value = theme.id;
        option.selected = theme.id === start.id;
        fromSelect.append(option);
      }
      fromRow.append(html("span", "mzt-e-field-label", t.from), fromSelect);
      fields.append(fromRow);
      fromSelect.addEventListener("change", () => {
        ref = choices.find(theme => theme.id === fromSelect.value) || ref;
        Object.assign(draft, ref.colors);
        manual.clear();
        paint(ref);
        changed();
      });
    }

    const body = html("div", "mzt-e-body");
    const rows = new Map();
    for (const group of groups) {
      const section = html("section", "mzt-e-group");
      section.append(html("h4", "mzt-e-group-title", t.groups[group.id]));
      for (const key of group.keys) {
        const row = html("div", "mzt-e-row");
        row.dataset.key = key;
        const label = html("span", "mzt-e-name", t.colors[key]);
        const swatch = html("span", "mzt-e-swatch");
        const picker = html("input", "mzt-e-picker");
        picker.type = "color";
        picker.title = t.colors[key];
        swatch.append(picker);
        const hex = html("input", "mzt-e-hex");
        hex.type = "text";
        hex.spellcheck = false;
        hex.maxLength = key === "shadow" ? 9 : 7;
        hex.setAttribute("aria-label", t.colors[key]);
        const reset = button("mzt-e-reset", "↺", t.resetColor);
        reset.setAttribute("aria-label", `${t.resetColor}: ${t.colors[key]}`);
        row.append(label, swatch, hex, reset);
        section.append(row);
        rows.set(key, { row, picker, hex, reset });
        // Pointing at a color, by mouse or keyboard, outlines where it shows in the window.
        row.addEventListener("pointerenter", () => showKey(key));
        row.addEventListener("pointerleave", () => showKey(null));
        row.addEventListener("focusin", () => showKey(key));
        row.addEventListener("focusout", () => showKey(null));

        // A shadow keeps its alpha; the color input has none.
        const applyPicker = () => {
          const value = picker.value + (key === "shadow" ? draft.shadow.slice(7) : "");
          if (value !== draft[key]) set(key, value);
        };
        picker.addEventListener("input", applyPicker);
        picker.addEventListener("change", applyPicker);
        const normalizeHex = raw => {
          let value = raw.trim().toLowerCase();
          if (value && !value.startsWith("#")) value = "#" + value;
          return value;
        };
        hex.addEventListener("input", () => {
          const value = normalizeHex(hex.value);
          if (!themes.isColor(key, value)) return;
          hex.removeAttribute("aria-invalid");
          hex.title = "";
          if (value !== draft[key]) set(key, value);
        });
        const applyHex = () => {
          let value = normalizeHex(hex.value);
          if (/^#[0-9a-f]{3}$/.test(value)) value = "#" + value.slice(1).replace(/./g, "$&$&");
          if (!themes.isColor(key, value)) { hex.setAttribute("aria-invalid", "true"); hex.title = t.invalid; return; }
          hex.removeAttribute("aria-invalid");
          hex.title = "";
          set(key, value);
        };
        hex.addEventListener("change", applyHex);
        hex.addEventListener("keydown", event => {
          if (event.key === "Enter") { event.preventDefault(); applyHex(); }
        });
        hex.addEventListener("blur", () => {
          if (!hex.getAttribute("aria-invalid")) hex.value = draft[key];
        });
        reset.addEventListener("click", () => {
          manual.delete(key);
          set(key, ref.colors[key], { byHand: false });
        });
      }
      body.append(section);
    }

    const foot = html("div", "mzt-e-foot");
    const resetAll = button("mzt-e-text-button", t.resetAll);
    const remove = button("mzt-e-text-button mzt-e-danger", t.delete);
    const exportButton = button("mzt-e-text-button", t.export);
    const cancel = button("mzt-e-button", t.cancel);
    const save = button("mzt-e-button mzt-e-primary", kind === "new" ? t.create : t.save);
    foot.append(kind === "custom" ? remove : resetAll, exportButton, html("span", "mzt-e-spacer"), cancel, save);
    panel.append(head);
    if (fields.childElementCount) panel.append(fields);
    panel.append(body, foot);

    // Library tabs in the background stay in the document and keep their size (Zotero 11).
    const inShownTab = element => element.checkVisibility?.({ checkVisibilityCSS: true }) !== false;

    // Clicking inside the panel moves focus off the tree, which would hide focused selection colors
    // (Accent / Selected row / Selected row text). Keep one tree's selected row showing the focused
    // color while editing, except while working on "Unfocused selection".
    function setPreviewFocus(on) {
      if (on && !closed) {
        const selectedItems = [...doc.querySelectorAll?.(":is(#zotero-items-tree, .zotero-items-tree) .row.selected") || []];
        const target = selectedItems.some(inShownTab) ? "items" : "collections";
        doc.documentElement.setAttribute("data-mzt-preview-focus", target);
      }
      else doc.documentElement.removeAttribute("data-mzt-preview-focus");
    }

    let frame = 0;
    function changed() {
      render();
      if (frame) return;
      frame = win.requestAnimationFrame(() => { frame = 0; onPreview(current()); });
    }
    function set(key, value, { byHand = true } = {}) {
      draft[key] = value.toLowerCase();
      if (byHand) manual.add(key);
      if (key === "accent") {
        const derived = themes.accentDerived(ref, draft.accent);
        for (const [k, v] of Object.entries(derived)) if (!manual.has(k)) draft[k] = v;
      }
      if (key === "inactiveSelected") setPreviewFocus(false);
      else if (key === "accent" || key === "selected" || key === "selectedText") setPreviewFocus(true);
      changed();
    }
    function render() {
      for (const [key, { row, picker, hex, reset }] of rows) {
        picker.value = draft[key].slice(0, 7);
        if (doc.activeElement !== hex) { hex.value = draft[key]; hex.removeAttribute("aria-invalid"); }
        const differs = draft[key] !== ref.colors[key];
        row.toggleAttribute("data-changed", differs);
        reset.disabled = !differs;
      }
      resetAll.disabled = themes.colorKeys.every(key => draft[key] === ref.colors[key]);
    }

    // Outlines over the main window for the hovered/focused color row.
    const layout = () => doc.documentElement.getAttribute("data-mzt-layout") || "modern";
    function outline(targets) {
      layer.replaceChildren();
      for (const { element, label } of targets) {
        const r = element.getBoundingClientRect();
        const left = Math.max(r.left, 0);
        const top = Math.max(r.top, 0);
        const width = Math.min(r.right, win.innerWidth) - left;
        const height = Math.min(r.bottom, win.innerHeight) - top;
        if (width < 2 || height < 2) continue;
        const box = html("div", "mzt-inspect-box");
        Object.assign(box.style, { left: left + "px", top: top + "px", width: width + "px", height: height + "px" });
        if (label) {
          const tag = html("div", "mzt-inspect-label", label);
          if (top < 24) tag.dataset.inside = "";
          box.append(tag);
        }
        layer.append(box);
      }
    }
    // The visible elements of an area, leaving out collapsed slivers and any inside another one of them.
    function regionElements(region) {
      const found = [...doc.querySelectorAll(region.selector)].filter(element => {
        if (!inShownTab(element)) return false;
        const r = element.getBoundingClientRect();
        return r.width > 8 && r.height > 8 && r.bottom > 0 && r.right > 0 && r.top < win.innerHeight && r.left < win.innerWidth;
      });
      return found.filter(element => !found.some(other => other !== element && other.contains(element)));
    }
    function showKey(key) {
      if (closed) return;
      const editingInactive = key === "inactiveSelected"
        || (!key && rows.get("inactiveSelected")?.row.contains(doc.activeElement));
      setPreviewFocus(!editingInactive);
      const targets = [];
      for (const region of key ? regionsFor(key, layout()) : []) {
        regionElements(region).slice(0, 12)
          .forEach((element, i) => targets.push({ element, label: i ? "" : t.regions[region.id] }));
      }
      outline(targets);
    }

    let closed = false;
    let exportTimer = 0;
    function finish(callback) {
      if (closed) return;
      closed = true;
      doc.documentElement.removeAttribute("data-mzt-preview-focus");
      if (frame) win.cancelAnimationFrame(frame);
      if (exportTimer) win.clearTimeout(exportTimer);
      panel.remove();
      layer.remove();
      callback();
    }
    // Only an explicit Cancel or × throws the changes away (not Escape, which is easy to hit by accident).
    close.addEventListener("click", () => finish(onCancel));
    cancel.addEventListener("click", () => finish(onCancel));
    save.addEventListener("click", () => finish(() => onSave(current())));
    remove.addEventListener("click", () => {
      if (win.confirm(t.confirmDelete(start.name))) finish(onDelete);
    });
    resetAll.addEventListener("click", () => {
      Object.assign(draft, ref.colors);
      manual.clear();
      changed();
    });
    // Saves what is in the editor now (not necessarily saved yet) as a theme file.
    exportButton.addEventListener("click", async () => {
      try {
        const { FilePicker } = win.ChromeUtils.importESModule("chrome://zotero/content/modules/filePicker.mjs");
        const picker = new FilePicker();
        picker.init(win, t.export.replace("…", ""), picker.modeSave);
        picker.appendFilter("JSON", "*.json");
        picker.defaultString = current().name.replace(/[\\/:*?"<>|]+/g, "-") + ".json";
        if (await picker.show() === picker.returnCancel) return;
        await win.IOUtils.writeUTF8(picker.file, themes.exportTheme(current()));
        exportButton.textContent = "✓ " + t.exported;
      }
      catch (error) {
        exportButton.textContent = t.exportFailed;
        win.console?.error?.(error);
      }
      win.clearTimeout(exportTimer);
      exportTimer = win.setTimeout(() => { exportButton.textContent = t.export; }, 2500);
    });

    // Dragged by its header; it stays where it is put until it closes.
    head.addEventListener("pointerdown", event => {
      if (event.button !== 0 || event.target.closest("button")) return;
      const rect = panel.getBoundingClientRect();
      const dx = event.clientX - rect.left;
      const dy = event.clientY - rect.top;
      head.setPointerCapture(event.pointerId);
      const move = e => {
        panel.style.transform = "none";
        panel.style.left = Math.min(Math.max(0, e.clientX - dx), Math.max(0, win.innerWidth - rect.width)) + "px";
        panel.style.top = Math.min(Math.max(0, e.clientY - dy), Math.max(0, win.innerHeight - 48)) + "px";
      };
      const up = () => {
        head.removeEventListener("pointermove", move);
        head.removeEventListener("pointerup", up);
        head.removeEventListener("pointercancel", up);
      };
      head.addEventListener("pointermove", move);
      head.addEventListener("pointerup", up);
      head.addEventListener("pointercancel", up);
    });

    render();
    doc.documentElement.append(layer, panel);
    setPreviewFocus(true);
    // A new theme previews from the start: it may begin from a theme other than the one in use.
    if (kind === "new") changed();
    nameInput?.focus();
    return { panel, close: () => finish(onCancel) };
  }

  const api = Object.freeze({ groups, regions, regionKey, regionsFor, strings, open });
  scope.MZTThemeEditor = api;
  if (typeof module !== "undefined") module.exports = api;
})(this);
