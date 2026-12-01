window.MZTPreferences = {
  init() {
    const root = document.getElementById("mzt-preferences");
    if (!root || root.dataset.ready) return;
    root.dataset.ready = "true";
    // Zotero puts the pane's name above it as a heading; the sidebar already shows it.
    if (root.previousElementSibling?.localName === "h1") root.previousElementSibling.hidden = true;
    const api = Zotero.ModernZoteroThemes;
    if (!api) return;
    const zh = (Zotero.locale || navigator.language).startsWith("zh");
    const copy = zh ? {
      colors: "颜色", themes: "主题", interface: "界面",
      page: "阅读页面", pageFollow: "跟随主题", pageOriginal: "原始", pageOriginalMeta: "PDF 原本的颜色",
      pageZotero: "Zotero 设置", pageZoteroMeta: "阅读器 Aa 菜单",
      layout: "界面风格",
      layoutModern: "现代", layoutClassic: "经典",
      emptyFields: "空字段", emptyHide: "隐藏", emptyShow: "显示",
      folderIcons: "文件夹图标", iconsColor: "彩色", iconsMono: "单色",
      readingProgress: "阅读进度条", progressShow: "显示", progressHide: "隐藏",
      accent: "强调色", palette: "自定义配色…", reset: "重置", apply: "应用",
      paletteError: e => `配色无效：${e}`,
      lowContrast: list => `对比度不足，可能难以阅读：${list}`,
      saved: "✓ 已保存", inactive: "主题插件已停用",
      modes: { light: "浅色", dark: "深色" },
      modeNames: { light: "浅色", dark: "深色" },
      mismatch: m => `Zotero 自身外观为${m.current}，部分图标、PDF 页面和其他窗口仍会显示为${m.current}。`,
      matchMode: m => `改为${m.wanted}`
    } : {
      paletteError: e => `Invalid palette: ${e}`,
      lowContrast: list => `Low contrast, may be hard to read: ${list}`,
      saved: "✓ Saved", inactive: "The theme plugin is disabled",
      pageOriginalMeta: "The PDF's own colors", pageZoteroMeta: "Reader's Aa menu",
      modes: { light: "light", dark: "dark" },
      modeNames: { light: "Light", dark: "Dark" },
      mismatch: m => `Zotero itself is set to ${m.current} appearance, so some icons, PDF pages and other windows will stay ${m.current}.`,
      matchMode: m => `Switch to ${m.wanted}`
    };
    for (const node of root.querySelectorAll("[data-mzt-text]")) {
      if (copy[node.dataset.mztText]) node.textContent = copy[node.dataset.mztText];
    }
    const make = (tag, className, text) => {
      const node = document.createElementNS("http://www.w3.org/1999/xhtml", tag);
      if (className) node.className = className;
      if (text) node.textContent = text;
      return node;
    };
    const status = root.querySelector("#mzt-status");
    let statusTimer;
    // Confirm only after the user changes something, not when the pane opens.
    const save = (...changes) => {
      for (const [key, value] of changes) api.set(key, value);
      status.textContent = copy.saved;
      status.classList.add("mzt-visible");
      clearTimeout(statusTimer);
      statusTimer = setTimeout(() => status.classList.remove("mzt-visible"), 2000);
    };

    // A radio group of buttons saving `key`: click selects; arrows move and select, Home/End jump.
    const radioGroup = (group, key) => {
      group.addEventListener("click", event => {
        const button = event.target.closest("button");
        if (button && !button.disabled && button.getAttribute("aria-checked") !== "true") save([key, button.dataset.value]);
      });
      group.addEventListener("keydown", event => {
        const buttons = Array.from(group.querySelectorAll("button"));
        const index = buttons.indexOf(event.target.closest("button"));
        if (index < 0) return;
        const rtl = getComputedStyle(group).direction === "rtl";
        const step = { ArrowDown: 1, ArrowUp: -1, ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }[event.key];
        let next;
        if (step) next = buttons[(index + step + buttons.length) % buttons.length];
        else if (event.key === "Home") next = buttons[0];
        else if (event.key === "End") next = buttons[buttons.length - 1];
        if (!next) return;
        event.preventDefault();
        next.focus();
        next.click();
      });
    };
    // Two-way choices are segmented controls: native <select> popups can't be styled.
    const segments = new Map();
    for (const group of root.querySelectorAll(".mzt-seg[data-key]")) {
      segments.set(group.dataset.key, { group, buttons: Array.from(group.querySelectorAll("button")) });
      radioGroup(group, group.dataset.key);
    }

    // Colors tabs: the theme cards or the reading page tiles. Not saved; the pane opens on the theme.
    const tabs = Array.from(root.querySelectorAll("#mzt-color-tabs [role=tab]"));
    const selectTab = selected => {
      for (const tab of tabs) {
        tab.setAttribute("aria-selected", String(tab === selected));
        tab.tabIndex = tab === selected ? 0 : -1;
        root.querySelector("#" + tab.getAttribute("aria-controls")).hidden = tab !== selected;
      }
    };
    root.querySelector("#mzt-color-tabs").addEventListener("click", event => {
      const tab = event.target.closest("[role=tab]");
      if (tab) selectTab(tab);
    });
    root.querySelector("#mzt-color-tabs").addEventListener("keydown", event => {
      const index = tabs.indexOf(event.target.closest("[role=tab]"));
      if (index < 0 || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
      const step = (event.key === "ArrowRight") !== rtl ? 1 : -1;
      const next = event.key === "Home" ? tabs[0] : event.key === "End" ? tabs[tabs.length - 1]
        : tabs[(index + step + tabs.length) % tabs.length];
      next.focus();
      selectTab(next);
    });
    selectTab(tabs[0]);

    const cards = root.querySelector("#mzt-theme-cards");
    for (const theme of api.themes) {
      const card = make("button", "mzt-theme-card");
      card.type = "button";
      card.dataset.value = theme.id;
      card.setAttribute("role", "radio");
      const preview = make("span", "mzt-miniature");
      preview.setAttribute("aria-hidden", "true");
      for (const [key, color] of Object.entries(theme.colors)) preview.style.setProperty("--mzt-" + key, color);
      for (const [name, lines] of [["sidebar", 5], ["list", 6], ["detail", 4]]) {
        const column = make("span", "mzt-mini-" + name);
        for (let i = 0; i < lines; i++) column.append(make("i"));
        preview.append(column);
      }
      const label = make("span", "mzt-theme-label");
      label.append(make("span", "mzt-theme-name", theme.name), make("span", "mzt-theme-meta", copy.modeNames[theme.mode]));
      const check = make("span", "mzt-check");
      check.setAttribute("aria-hidden", "true");
      card.append(preview, label, check);
      cards.append(card);
    }
    radioGroup(cards, "theme");

    // Reading page tiles: a miniature page in each option's background and text colors.
    const pageOptions = root.querySelector("#mzt-page-options");
    const original = { background: "#ffffff", foreground: "#1f1f1f" };
    const pageTile = (value, name, meta, page) => {
      const tile = make("button", "mzt-page-option");
      tile.type = "button";
      tile.dataset.value = value;
      tile.setAttribute("role", "radio");
      const swatch = make("span", "mzt-page-swatch");
      swatch.setAttribute("aria-hidden", "true");
      if (page) {
        swatch.style.setProperty("--mzt-page-bg", page.background);
        swatch.style.setProperty("--mzt-page-fg", page.foreground);
        for (let i = 0; i < 4; i++) swatch.append(make("i"));
      }
      else swatch.append(make("b", null, "Aa"));
      const label = make("span", "mzt-theme-label");
      label.append(make("span", "mzt-theme-name", name), make("span", "mzt-theme-meta", meta));
      tile.append(swatch, label);
      pageOptions.append(tile);
      return tile;
    };
    const followTile = pageTile("follow", copy.pageFollow || "Follow theme", "", api.themes[0].page);
    pageTile("original", copy.pageOriginal || "Original", copy.pageOriginalMeta, original);
    for (const theme of api.themes) pageTile(theme.id, theme.name, copy.modeNames[theme.mode], theme.page);
    pageTile("zotero", copy.pageZotero || "Zotero setting", copy.pageZoteroMeta, null);
    radioGroup(pageOptions, "pageTheme");

    // Custom colors: accent picker, a JSON palette of overrides, and contrast warnings for the result.
    const accentInput = root.querySelector("#mzt-accent");
    const paletteToggle = root.querySelector("#mzt-palette-toggle");
    const palette = root.querySelector("#mzt-palette");
    const paletteJSON = root.querySelector("#mzt-palette-json");
    const customMessage = root.querySelector("#mzt-custom-message");
    let paletteError = "";
    const overrides = () => { try { return api.parseOverrides(api.settings().customColors); } catch { return {}; } };
    const saveOverrides = value => {
      try { save(["customColors", JSON.stringify(value)]); paletteError = ""; }
      catch (error) { paletteError = copy.paletteError(error.message); }
      render();
    };
    accentInput.addEventListener("change", () => saveOverrides({ ...overrides(), accent: accentInput.value }));
    paletteToggle.addEventListener("click", () => {
      palette.hidden = !palette.hidden;
      paletteToggle.setAttribute("aria-expanded", String(!palette.hidden));
      if (!palette.hidden) paletteJSON.value = JSON.stringify(overrides(), null, 2);
    });
    root.querySelector("#mzt-palette-apply").addEventListener("click", () => {
      try { saveOverrides(api.parseOverrides(paletteJSON.value)); }
      catch (error) { paletteError = copy.paletteError(error.message); render(); }
    });
    root.querySelector("#mzt-custom-reset").addEventListener("click", () => {
      paletteJSON.value = "{}";
      saveOverrides({});
    });

    const notice = root.querySelector("#mzt-appearance-notice");
    const noticeText = root.querySelector("#mzt-appearance-message");
    const noticeButton = root.querySelector("#mzt-appearance-fix");
    let wantedAppearance = null;
    noticeButton.addEventListener("click", () => wantedAppearance && api.setZoteroAppearance(wantedAppearance));
    // Zotero's own appearance drives prefers-color-scheme, which native icons and other windows follow.
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    function render() {
      const available = Zotero.ModernZoteroThemes === api;
      for (const control of root.querySelectorAll("button:not([role=tab]), #mzt-accent, #mzt-palette-json")) control.disabled = !available;
      if (!available) {
        clearTimeout(statusTimer);
        status.textContent = copy.inactive;
        status.classList.add("mzt-visible");
      }
      const settings = api.settings();
      const activeTheme = api.themes.find(t => t.id === settings.theme) || api.themes[0];
      wantedAppearance = activeTheme.mode !== (media.matches ? "dark" : "light") ? activeTheme.mode : null;
      if (wantedAppearance) {
        noticeText.textContent = copy.mismatch({ current: copy.modes[media.matches ? "dark" : "light"] });
        noticeButton.textContent = copy.matchMode({ wanted: copy.modes[wantedAppearance] });
      }
      notice.hidden = !wantedAppearance;

      // Empty fields and folder icons belong to the modern layout; classic only changes colors.
      const modern = settings.layout === "modern";
      for (const row of root.querySelectorAll(".mzt-row[data-modern-only]")) row.toggleAttribute("data-disabled", !modern);
      for (const [key, { buttons }] of segments) {
        const value = settings[key];
        const checked = buttons.find(b => b.dataset.value === value) || buttons[0];
        for (const button of buttons) {
          button.setAttribute("aria-checked", String(button === checked));
          button.tabIndex = button === checked ? 0 : -1;
          if (key === "emptyFields" || key === "folderIcons") button.disabled = !available || !modern;
        }
      }

      // "Follow theme" previews the page of the theme currently in use.
      const followSwatch = followTile.querySelector(".mzt-page-swatch");
      followSwatch.style.setProperty("--mzt-page-bg", activeTheme.page.background);
      followSwatch.style.setProperty("--mzt-page-fg", activeTheme.page.foreground);
      followTile.querySelector(".mzt-theme-meta").textContent = activeTheme.name;
      const pageChoice = Array.from(pageOptions.children).find(t => t.dataset.value === settings.pageTheme)
        || pageOptions.querySelector('[data-value="zotero"]');
      for (const tile of pageOptions.children) {
        tile.setAttribute("aria-checked", String(tile === pageChoice));
        tile.tabIndex = tile === pageChoice ? 0 : -1;
      }

      const custom = api.activeTheme();
      accentInput.value = custom.colors.accent;
      const issues = api.contrastIssues(custom.colors)
        .map(i => `${i.fg}/${i.bg} ${i.ratio.toFixed(1)}:1 (< ${i.min}:1)`).join(", ");
      customMessage.textContent = paletteError || (issues ? copy.lowContrast(issues) : "");
      customMessage.hidden = !customMessage.textContent;

      for (const card of cards.children) {
        card.setAttribute("aria-checked", String(card.dataset.value === activeTheme.id));
        card.tabIndex = card.dataset.value === activeTheme.id ? 0 : -1;
      }
    }
    const unsubscribe = api.subscribe(render);
    media.addEventListener("change", render);
    window.addEventListener("unload", () => {
      unsubscribe();
      clearTimeout(statusTimer);
      media.removeEventListener("change", render);
    }, { once: true });
    render();
  }
};
