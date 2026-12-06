/* Shared by Zotero, the settings panel, tests, and the browser design preview. */
(function (scope) {
  "use strict";
  const themes = [
    {
      id: "modern-light", name: "Modern Light", mode: "light", author: "Modern Zotero Themes",
      colors: {
        background: "#ffffff", sidebar: "#f5f5f7", toolbar: "#fafafa", elevated: "#ffffff",
        text: "#24252b", muted: "#656771", subtle: "#858792", border: "#e4e4e9",
        hover: "#ededf1", selected: "#6554c0", selectedText: "#ffffff",
        inactiveSelected: "#e7e7ec", accent: "#6554c0", onAccent: "#ffffff",
        error: "#b42338", errorBackground: "#fff0f1", shadow: "#18182414"
      },
      // Reading page (Zotero reader theme): background and text the PDF/EPUB page is redrawn with.
      page: { background: "#ffffff", foreground: "#24252b" }
    },
    {
      id: "modern-dark", name: "Modern Dark", mode: "dark", author: "Modern Zotero Themes",
      colors: {
        background: "#1c1c20", sidebar: "#18181b", toolbar: "#202024", elevated: "#27272c",
        text: "#ededf1", muted: "#a6a6b2", subtle: "#81818f", border: "#34343b",
        hover: "#2c2c33", selected: "#6450a8", selectedText: "#ffffff",
        inactiveSelected: "#303037", accent: "#b3a0ff", onAccent: "#221a3b",
        error: "#ffa0ac", errorBackground: "#48252f", shadow: "#00000040"
      },
      // Softer than pure white on black, and a step above the dark canvas so the page still reads as paper.
      page: { background: "#232328", foreground: "#d9d9e0" }
    },
    {
      id: "catppuccin-latte", name: "Catppuccin Latte", mode: "light", author: "Catppuccin",
      colors: {
        background: "#eff1f5", sidebar: "#e6e9ef", toolbar: "#e6e9ef", elevated: "#eff1f5",
        text: "#4c4f69", muted: "#5c5f77", subtle: "#6c6f85", border: "#ccd0da",
        hover: "#dce0e8", selected: "#8839ef", selectedText: "#ffffff",
        inactiveSelected: "#dce0e8", accent: "#8839ef", onAccent: "#ffffff",
        error: "#d20f39", errorBackground: "#fbecef", shadow: "#4c4f6914"
      },
      page: { background: "#eff1f5", foreground: "#4c4f69" }
    },
    {
      // Focused selection is a deepened mauve: Zotero swaps in white icons there, which pale mauve can't carry.
      id: "catppuccin-frappe", name: "Catppuccin Frappé", mode: "dark", author: "Catppuccin",
      colors: {
        background: "#303446", sidebar: "#292c3c", toolbar: "#292c3c", elevated: "#414559",
        text: "#c6d0f5", muted: "#a5adce", subtle: "#949cbb", border: "#414559",
        hover: "#3a3e51", selected: "#7f5aa8", selectedText: "#ffffff",
        inactiveSelected: "#414559", accent: "#ca9ee6", onAccent: "#232634",
        error: "#e78284", errorBackground: "#3b3040", shadow: "#00000040"
      },
      page: { background: "#303446", foreground: "#c6d0f5" }
    },
    {
      // Warm paper for long reading sessions; the page is a shade deeper than the cards so it reads as a sheet.
      id: "paper", name: "Paper", mode: "light", author: "Modern Zotero Themes",
      colors: {
        background: "#fbf7ef", sidebar: "#f2ebdd", toolbar: "#f7f1e5", elevated: "#fffcf6",
        text: "#3b2f25", muted: "#6b5a49", subtle: "#857261", border: "#e5dac7",
        hover: "#eee5d4", selected: "#9a5b2e", selectedText: "#ffffff",
        inactiveSelected: "#e9dfcc", accent: "#9a5b2e", onAccent: "#ffffff",
        error: "#b3261e", errorBackground: "#fbe9e4", shadow: "#3b2f2514"
      },
      page: { background: "#f6efe1", foreground: "#3b2f25" }
    },
    {
      // Solarized's body tone (base00) is under 4.5:1 on base3, so text uses base02 and muted a darkened base01;
      // blue is deepened for white selected text and icons.
      id: "solarized-light", name: "Solarized Light", mode: "light", author: "Ethan Schoonover",
      colors: {
        background: "#fdf6e3", sidebar: "#eee8d5", toolbar: "#f5efdc", elevated: "#fdf6e3",
        text: "#073642", muted: "#4f6369", subtle: "#6c7f84", border: "#e0d9c3",
        hover: "#e9e2cc", selected: "#1f6fa8", selectedText: "#ffffff",
        inactiveSelected: "#e6dfc8", accent: "#1f6fa8", onAccent: "#ffffff",
        error: "#b8261f", errorBackground: "#f9e6d8", shadow: "#586e7514"
      },
      page: { background: "#fdf6e3", foreground: "#3b4f55" }
    },
    {
      // Polar Night surfaces with Frost accents; selection is a deepened nord10, error a lightened nord11.
      id: "nord", name: "Nord", mode: "dark", author: "Arctic Ice Studio",
      colors: {
        background: "#2e3440", sidebar: "#2a2f3a", toolbar: "#2a2f3a", elevated: "#3b4252",
        text: "#eceff4", muted: "#b9c1ce", subtle: "#949eb0", border: "#3b4252",
        hover: "#353b48", selected: "#4c6a92", selectedText: "#ffffff",
        inactiveSelected: "#3b4252", accent: "#88c0d0", onAccent: "#2e3440",
        error: "#e0868e", errorBackground: "#3e2d34", shadow: "#00000040"
      },
      page: { background: "#2e3440", foreground: "#d8dee9" }
    },
    {
      // Eye-care green as in Kindle's green page and WeChat Read; the page is the classic #c7edcc.
      id: "sage", name: "Sage", mode: "light", author: "Modern Zotero Themes",
      colors: {
        background: "#f1f6ec", sidebar: "#e4eedd", toolbar: "#eaf2e4", elevated: "#f8fbf5",
        text: "#1f3326", muted: "#4a5e4f", subtle: "#6a7d6d", border: "#cfdcc7",
        hover: "#dde9d5", selected: "#3b7550", selectedText: "#ffffff",
        inactiveSelected: "#d6e4cd", accent: "#3b7550", onAccent: "#ffffff",
        error: "#b3261e", errorBackground: "#fbe9e4", shadow: "#1f332614"
      },
      page: { background: "#c7edcc", foreground: "#1f3326" }
    },
    {
      // Pine is the accent because iris can't carry white text; muted is a darkened subtle, error a darkened love,
      // and the page text a darkened text so the page reaches 7:1.
      id: "rose-pine-dawn", name: "Rosé Pine Dawn", mode: "light", author: "Rosé Pine",
      colors: {
        background: "#faf4ed", sidebar: "#f2e9e1", toolbar: "#f4ede8", elevated: "#fffaf3",
        text: "#575279", muted: "#625e7e", subtle: "#797593", border: "#dfdad9",
        hover: "#ebe3db", selected: "#286983", selectedText: "#ffffff",
        inactiveSelected: "#e6ddd5", accent: "#286983", onAccent: "#ffffff",
        error: "#9a4560", errorBackground: "#f8e8ea", shadow: "#57527914"
      },
      page: { background: "#faf4ed", foreground: "#4a4568" }
    },
    {
      // Everforest Dark Medium. grey2 and grey1 are lightened for muted and subtle, red lightened on a darker
      // bg_red for errors, and selection is a deepened green for white text and icons.
      id: "everforest-dark", name: "Everforest Dark", mode: "dark", author: "sainnhe",
      colors: {
        background: "#2d353b", sidebar: "#232a2e", toolbar: "#232a2e", elevated: "#3d484d",
        text: "#d3c6aa", muted: "#a7b2a9", subtle: "#909c93", border: "#3d484d",
        hover: "#343f44", selected: "#4b6a4a", selectedText: "#ffffff",
        inactiveSelected: "#3d484d", accent: "#a7c080", onAccent: "#2d353b",
        error: "#ec8f90", errorBackground: "#40333a", shadow: "#00000040"
      },
      page: { background: "#2d353b", foreground: "#d3c6aa" }
    }
  ];
  const required = Object.keys(themes[0].colors);
  function validate(theme) {
    if (!theme || !/^[a-z][a-z0-9-]*$/.test(theme.id) || typeof theme.name !== "string"
      || !theme.name.trim() || !["light", "dark"].includes(theme.mode)) {
      throw new Error("Invalid theme metadata");
    }
    for (const key of required) {
      if (!/^#[0-9a-f]{6}$/i.test(theme.colors?.[key] || "")
        && !(key === "shadow" && /^#[0-9a-f]{8}$/i.test(theme.colors?.[key] || ""))) {
        throw new Error(`Invalid or missing color: ${key}`);
      }
    }
    for (const key of ["background", "foreground"]) {
      if (!/^#[0-9a-f]{6}$/i.test(theme.page?.[key] || "")) throw new Error(`Invalid or missing page color: ${key}`);
    }
    return theme;
  }
  themes.forEach(theme => {
    validate(theme);
    Object.freeze(theme.colors);
    Object.freeze(theme.page);
    Object.freeze(theme);
  });
  Object.freeze(themes);
  function get(id, mode) {
    return themes.find(t => t.id === id && (!mode || t.mode === mode))
      || themes.find(t => t.mode === (mode || "light"));
  }
  function css(theme, selector = ":root[data-mzt-theme]") {
    validate(theme);
    const c = theme.colors;
    const map = {
      "color-background": c.background, "color-background30": c.background + "4d",
      "color-background50": c.background + "80", "color-background70": c.background + "b3",
      "color-sidepane": c.sidebar, "color-toolbar": c.toolbar, "color-tabbar": c.sidebar,
      "color-button": c.elevated, "color-control": c.elevated, "color-menu": c.elevated,
      "color-menu-opaque": c.elevated, "color-border": c.border, "color-border50": c.border,
      "color-panedivider": c.border, "fill-primary": c.text, "fill-secondary": c.muted,
      "fill-tertiary": c.subtle, "fill-quarternary": c.text.slice(0, 7) + "1a",
      "fill-quinary": c.text.slice(0, 7) + "0d", "fill-senary": c.text.slice(0, 7) + "05",
      "color-accent": c.accent, "color-accent-text": c.onAccent,
      "color-quinary-on-background": c.hover, "color-quarternary-on-background": c.inactiveSelected,
      "color-quinary-on-sidepane": c.hover, "color-quarternary-on-sidepane": c.inactiveSelected,
      "color-stripe": c.background, "color-stripe-on-background": c.background,
      "color-invalid": c.error, "color-invalid-background": c.errorBackground,
      "color-scrollbar": c.border, "color-scrollbar-hover": c.subtle,
      "color-scrollbar-background": "transparent"
    };
    for (const [key, value] of Object.entries(c)) map[`mzt-${key}`] = value;
    for (const key of ["background", "background50", "background70", "button", "control", "menu", "sidepane", "tabbar", "toolbar"]) {
      map[`material-${key}`] = `var(--color-${key})`;
    }
    map["material-mix-quinary"] = c.hover;
    map["material-mix-quarternary"] = c.inactiveSelected;
    map["material-stripe"] = c.background;
    // Modern layout canvas: a step below the sidebar; dark surfaces need a bigger step to read.
    map["mzt-canvas"] = `color-mix(in srgb, ${c.sidebar} ${theme.mode === "dark" ? 70 : 95}%, #000)`;
    return `@media (forced-colors: none) { ${selector} {\ncolor-scheme: ${theme.mode};\n`
      + Object.entries(map).map(([k, v]) => `--${k}: ${v};`).join("\n") + "\n} }";
  }
  // The theme's reading page in the shape Zotero's reader expects for a reading theme.
  function readerTheme(theme) {
    validate(theme);
    return { id: "mzt-" + theme.id, label: theme.name, background: theme.page.background, foreground: theme.page.foreground };
  }
  // WCAG contrast ratio of two #rrggbb colors (a shadow's alpha is ignored).
  function luminance(hex) {
    return hex.slice(1, 7).match(/../g).map(v => parseInt(v, 16) / 255)
      .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  }
  function contrast(a, b) {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  }
  // An error whose `code` (and `detail`) the settings pane turns into a message in the user's language.
  function fail(code, detail = "") {
    const error = new Error(detail ? `${code}: ${detail}` : code);
    error.code = code;
    error.detail = detail;
    return error;
  }
  const isColor = (key, color) => typeof color === "string"
    && (/^#[0-9a-f]{6}$/i.test(color) || key === "shadow" && /^#[0-9a-f]{8}$/i.test(color));
  // One theme's color overrides: known color keys to colors. Throws on anything else.
  function parseOverrides(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw fail("colors");
    const out = {};
    for (const [key, color] of Object.entries(value)) {
      if (!required.includes(key)) throw fail("unknownColor", key);
      if (!isColor(key, color)) throw fail("invalidColor", key);
      out[key] = color.toLowerCase();
    }
    return out;
  }
  // The theme with the user's overrides; the same object when there are none.
  function customize(theme, overrides) {
    const o = parseOverrides(overrides || {});
    for (const key of Object.keys(o)) if (o[key] === theme.colors[key]) delete o[key];
    if (!Object.keys(o).length) return theme;
    return validate({ ...theme, colors: { ...theme.colors, ...o }, customized: Object.keys(o) });
  }
  // hex mixed with black by `percent`.
  function shade(hex, percent) {
    return "#" + hex.slice(1, 7).match(/../g)
      .map(v => Math.round(parseInt(v, 16) * (100 - percent) / 100).toString(16).padStart(2, "0")).join("");
  }
  // Colors that follow a new accent: the text on it (white or the theme's dark tone, whichever reads
  // better) and the selection, darkened until the selected text (white in every theme, as are Zotero's
  // selected-row icons) stays readable. The theme's own accent gives back the theme's own colors.
  // After PR #5 by noahweidig.
  function accentDerived(theme, accent) {
    const c = theme.colors;
    accent = accent.toLowerCase();
    if (accent === c.accent) return { onAccent: c.onAccent, selected: c.selected };
    const dark = theme.mode === "dark" ? c.background : c.text;
    let mix = 0;
    while (mix < 100 && contrast(c.selectedText, shade(accent, mix)) < 4.5) mix += 5;
    return {
      onAccent: contrast("#ffffff", accent) >= contrast(dark, accent) ? "#ffffff" : dark,
      selected: contrast(c.selectedText, shade(accent, mix)) >= 4.5 ? shade(accent, mix) : c.selected
    };
  }
  // A theme the user made or imported, as stored or read from a file: { name, mode, colors, page }.
  // `base` (a built-in theme ID) fills in the mode and any colors left out, so a hand-written file can
  // name just the colors it changes. Throws with a message for the user on anything else.
  const fileType = "modern-zotero-theme";
  function userTheme(input, id) {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw fail("notTheme");
    if (input.type !== undefined && input.type !== fileType) throw fail("notTheme");
    const base = input.base === undefined ? null : themes.find(t => t.id === input.base);
    if (input.base !== undefined && !base) throw fail("unknownBase", String(input.base));
    const name = typeof input.name === "string" ? input.name.trim().slice(0, 60) : "";
    if (!name) throw fail("name");
    const colors = { ...base?.colors, ...parseOverrides(input.colors ?? {}) };
    const mode = input.mode ?? base?.mode;
    if (!["light", "dark"].includes(mode)) throw fail("mode");
    const missing = required.filter(key => !colors[key]);
    if (missing.length) throw fail("missingColors", missing.join(", "));
    const page = input.page ?? base?.page ?? { background: colors.background, foreground: colors.text.slice(0, 7) };
    const theme = { id, name, mode, author: "", colors, page: { background: page.background, foreground: page.foreground } };
    for (const key of ["background", "foreground"]) {
      if (!/^#[0-9a-f]{6}$/i.test(theme.page[key] || "")) throw fail("page", key);
      theme.page[key] = theme.page[key].toLowerCase();
    }
    return validate(theme);
  }
  // The file a theme is exported to; userTheme() reads it back.
  function exportTheme(theme) {
    return JSON.stringify({ type: fileType, version: 1, name: theme.name, mode: theme.mode,
      colors: Object.fromEntries(required.map(key => [key, theme.colors[key]])), page: { ...theme.page } }, null, 2);
  }
  const api = Object.freeze({ themes, get, validate, css, readerTheme, colorKeys: required, isColor, contrast,
    parseOverrides, customize, accentDerived, userTheme, exportTheme });
  scope.MZTThemes = api;
  if (typeof module !== "undefined") module.exports = api;
})(this);
