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
      customize: "自定义", customized: "已自定义", edit: "编辑", mine: "我的主题",
      newTheme: "新建主题", importTheme: "导入 JSON…", imported: name => `✓ 已导入「${name}」`,
      importFailed: message => `无法导入：${message}`,
      importErrors: {
        json: () => "不是有效的 JSON 文件", notTheme: () => "不是主题文件", name: () => "缺少主题名称",
        mode: () => "缺少 mode（light 或 dark），或用 base 指定基础主题", unknownBase: d => `没有名为 ${d} 的内置主题`,
        missingColors: d => `缺少颜色：${d}`, unknownColor: d => `不认识的颜色名：${d}`,
        invalidColor: d => `颜色 ${d} 的格式应为 #rrggbb`, colors: () => "colors 应为一组颜色", page: d => `阅读页面颜色 ${d} 无效`
      },
      saved: "✓ 已保存", inactive: "主题插件已停用",
      modes: { light: "浅色", dark: "深色" },
      modeNames: { light: "浅色", dark: "深色" },
      mismatch: m => `Zotero 自身外观为${m.current}，部分图标、PDF 页面和其他窗口仍会显示为${m.current}。`,
      matchMode: m => `改为${m.wanted}`
    } : {
      saved: "✓ Saved", inactive: "The theme plugin is disabled",
      customize: "Customize", customized: "Customized", edit: "Edit", mine: "My theme",
      newTheme: "New theme", importTheme: "Import JSON…", imported: name => `✓ Imported “${name}”`,
      importFailed: message => `Couldn't import: ${message}`,
      importErrors: {
        json: () => "not a valid JSON file", notTheme: () => "not a theme file", name: () => "the theme has no name",
        mode: () => "mode (light or dark) is missing; or name a built-in theme as base", unknownBase: d => `no built-in theme named ${d}`,
        missingColors: d => `missing colors: ${d}`, unknownColor: d => `unknown color name: ${d}`,
        invalidColor: d => `color ${d} should be #rrggbb`, colors: () => "colors should be a set of colors", page: d => `invalid reading page color: ${d}`
      },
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
    const showStatus = (text, ms = 2000) => {
      status.textContent = text;
      status.classList.add("mzt-visible");
      clearTimeout(statusTimer);
      statusTimer = setTimeout(() => status.classList.remove("mzt-visible"), ms);
    };
    // Confirm only after the user changes something, not when the pane opens.
    const save = (...changes) => {
      for (const [key, value] of changes) api.set(key, value);
      showStatus(copy.saved);
    };

    // A radio group of buttons saving `key`: click selects; arrows move and select, Home/End jump.
    const radioGroup = (group, key) => {
      group.addEventListener("click", event => {
        const button = event.target.closest("[role=radio]");
        if (button && !button.disabled && button.getAttribute("aria-checked") !== "true") save([key, button.dataset.value]);
      });
      group.addEventListener("keydown", event => {
        const buttons = Array.from(group.querySelectorAll("[role=radio]"));
        const index = buttons.indexOf(event.target.closest("[role=radio]"));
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

    // Each card is a radio; its Customize button sits beside it (a button can't hold another one).
    // The editor opens in the main window, so the settings window closes out of its way.
    const cards = root.querySelector("#mzt-theme-cards");
    let themeCards = [];
    let cardsKey = "";
    const openEditor = open => {
      if (open()) window.close();
    };
    async function importTheme() {
      try {
        const { FilePicker } = ChromeUtils.importESModule("chrome://zotero/content/modules/filePicker.mjs");
        const picker = new FilePicker();
        picker.init(window, (copy.importTheme || "Import JSON…").replace("…", ""), picker.modeOpen);
        picker.appendFilter("JSON", "*.json");
        if (await picker.show() !== picker.returnOK) return;
        const id = api.importTheme(await IOUtils.readUTF8(picker.file));
        api.set("theme", id);
        showStatus(copy.imported(api.theme(id).name), 3000);
      }
      catch (error) {
        const explain = copy.importErrors?.[error.code];
        showStatus(copy.importFailed(explain ? explain(error.detail) : error.message), 6000);
      }
    }
    function buildCards(themes) {
      cards.replaceChildren();
      themeCards = [];
      for (const theme of themes) {
        const custom = api.isCustomTheme(theme.id);
        const item = make("div", "mzt-theme-item");
        const card = make("button", "mzt-theme-card");
        card.type = "button";
        card.dataset.value = theme.id;
        card.setAttribute("role", "radio");
        const preview = make("span", "mzt-miniature");
        preview.setAttribute("aria-hidden", "true");
        for (const [name, lines] of [["sidebar", 5], ["list", 6], ["detail", 4]]) {
          const column = make("span", "mzt-mini-" + name);
          for (let i = 0; i < lines; i++) column.append(make("i"));
          preview.append(column);
        }
        const label = make("span", "mzt-theme-label");
        label.append(make("span", "mzt-theme-name", theme.name));
        const check = make("span", "mzt-check");
        check.setAttribute("aria-hidden", "true");
        // Marks the user's own theme, or a built-in one with the user's colors, on the miniature (the label
        // row holds the button).
        const badge = make("span", "mzt-custom-badge", custom ? copy.mine || "My theme" : copy.customized || "Customized");
        if (custom) badge.dataset.mine = "true";
        card.append(preview, label, check, badge);
        const action = custom ? copy.edit || "Edit" : copy.customize || "Customize";
        const edit = make("button", "mzt-theme-edit", action);
        edit.type = "button";
        edit.setAttribute("aria-label", `${action}: ${theme.name}`);
        edit.addEventListener("click", () => openEditor(() => api.editTheme(theme.id)));
        item.append(card, edit);
        cards.append(item);
        themeCards.push({ theme, item, card, badge });
      }
      // Last: make a theme (starting from the one in use) or import one from a file.
      const addItem = make("div", "mzt-theme-item mzt-add-item");
      const add = make("button", "mzt-theme-add");
      add.type = "button";
      add.append(make("span", "mzt-add-plus", "+"), make("span", "mzt-theme-name", copy.newTheme || "New theme"));
      add.addEventListener("click", () => openEditor(() => api.newTheme()));
      const importButton = make("button", "mzt-theme-edit mzt-theme-import", copy.importTheme || "Import JSON…");
      importButton.type = "button";
      importButton.addEventListener("click", importTheme);
      addItem.append(add, importButton);
      cards.append(addItem);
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

    const notice = root.querySelector("#mzt-appearance-notice");
    const noticeText = root.querySelector("#mzt-appearance-message");
    const noticeButton = root.querySelector("#mzt-appearance-fix");
    let wantedAppearance = null;
    noticeButton.addEventListener("click", () => wantedAppearance && api.setZoteroAppearance(wantedAppearance));
    // Zotero's own appearance drives prefers-color-scheme, which native icons and other windows follow.
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    function render() {
      const available = Zotero.ModernZoteroThemes === api;
      for (const control of root.querySelectorAll("button:not([role=tab])")) control.disabled = !available;
      if (!available) {
        clearTimeout(statusTimer);
        status.textContent = copy.inactive;
        status.classList.add("mzt-visible");
      }
      const settings = api.settings();
      const allThemes = api.allThemes();
      // Rebuilt when themes are added, renamed or deleted.
      const key = allThemes.map(t => t.id + ":" + t.name + ":" + t.mode).join("|");
      if (key !== cardsKey) {
        cardsKey = key;
        const focused = cards.contains(document.activeElement);
        buildCards(allThemes);
        if (focused) cards.querySelector('[aria-checked="true"]')?.focus();
      }
      for (const control of cards.querySelectorAll("button")) control.disabled = !available;
      const activeTheme = api.theme(settings.theme);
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

      // Cards show each theme as it is used, with the user's colors.
      for (const { theme, item, card, badge } of themeCards) {
        const shown = api.theme(theme.id);
        // On the card, so the miniature and the badge both draw from the theme's colors.
        for (const [key, color] of Object.entries(shown.colors)) card.style.setProperty("--mzt-" + key, color);
        badge.hidden = !shown.customized && !badge.dataset.mine;
        card.setAttribute("aria-checked", String(theme.id === activeTheme.id));
        card.tabIndex = theme.id === activeTheme.id ? 0 : -1;
        item.toggleAttribute("data-active", theme.id === activeTheme.id);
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
