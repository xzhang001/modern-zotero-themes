const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const themes = require('../plugin/themes.js');
const editor = require('../plugin/theme-editor.js');

test('the editor lists every user-facing color once with labels in every language', () => {
  const hidden = ['onAccent', 'error', 'errorBackground'];
  const keys = editor.groups.flatMap(group => group.keys);
  assert.deepEqual([...keys].sort(), themes.colorKeys.filter(key => !hidden.includes(key)).sort());
  for (const strings of Object.values(editor.strings)) {
    for (const group of editor.groups) assert.ok(strings.groups[group.id], group.id);
    for (const key of keys) assert.ok(strings.colors[key], key);
  }
});

test('highlight areas name real colors and have a name in every language', () => {
  for (const region of editor.regions) {
    for (const layout of ['modern', 'classic']) {
      const key = editor.regionKey(region, layout);
      assert.ok(key === null || themes.colorKeys.includes(key), `${region.id} ${layout}: ${key}`);
    }
    for (const key of region.related) assert.ok(themes.colorKeys.includes(key), `${region.id}: ${key}`);
    for (const strings of Object.values(editor.strings)) assert.ok(strings.regions[region.id], region.id);
  }
});

// Zotero 11 adds the tab ID to these ids in every library view but a window's first; the class stays.
test('selectors for parts of a library view match every library view', () => {
  const ids = ['trees', 'collections-pane', 'collections-tree', 'collections-splitter', 'toolbar-collection-tree', 'tags-splitter',
    'tag-selector-container', 'tag-selector', 'layout-switcher', 'items-pane-container', 'toolbar-item-tree', 'items-pane',
    'items-tree', 'items-splitter', 'item-pane'].map(name => 'zotero-' + name);
  const sources = Object.fromEntries(['modern', 'layout', 'collection-icons'].map(name => [name + '.css',
    fs.readFileSync(path.join(__dirname, `../plugin/styles/${name}.css`), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')]));
  for (const region of editor.regions) sources['region ' + region.id] = region.selector;
  for (const [name, source] of Object.entries(sources)) {
    for (const id of ids) {
      const alone = new RegExp(`#${id}(?![\\w-])(?!,\\s*(?:\\.${id}(?![\\w-])|splitter\\[id\\^="${id}-"\\]))`);
      assert.doesNotMatch(source, alone, `${name}: #${id}`);
    }
    assert.doesNotMatch(source, /#zotero-pane(?![\w-])(?!, library-view)/, name);
  }
});

test('a color points at the areas painted in it, else the areas it appears in', () => {
  const ids = (key, layout) => editor.regionsFor(key, layout).map(region => region.id);
  assert.deepEqual(ids('sidebar', 'modern'), ['tags', 'collections', 'titleBar']);
  assert.deepEqual(ids('toolbar', 'modern'), []);
  assert.deepEqual(ids('toolbar', 'classic'), ['columns', 'sections', 'toolbar']);
  assert.deepEqual(ids('hover', 'modern'), ['search']);
  assert.ok(ids('hover', 'classic').includes('collections'));
  assert.deepEqual(ids('accent', 'modern'), ['selectedRow', 'search', 'currentTab', 'itemPane']);
});

function fakeNode(tag) {
  const attrs = new Map();
  const listeners = new Map();
  const node = {
    tag, className: '', textContent: '', value: '', children: [], dataset: {},
    style: { setProperty(k, v) { this[k] = v; } },
    get childElementCount() { return this.children.length; },
    append(...items) { this.children.push(...items); },
    remove() {},
    replaceChildren() { this.children = []; },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.get(k) ?? null; },
    removeAttribute(k) { attrs.delete(k); },
    toggleAttribute(k, on) { if (on) attrs.set(k, ''); else attrs.delete(k); },
    addEventListener(type, fn) { (listeners.get(type) || listeners.set(type, new Set()).get(type)).add(fn); },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    dispatch(type, event) { for (const fn of [...(listeners.get(type) || [])]) fn(event); },
    setPointerCapture() {},
    closest() { return null; },
    contains() { return false; },
    getBoundingClientRect: () => ({ left: 420, top: 180, width: 360, height: 540 })
  };
  return node;
}
function fakeMainWindow(selectedItems = []) {
  const root = fakeNode('window');
  const win = {
    innerWidth: 1200, innerHeight: 900,
    requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    setTimeout: () => 0, clearTimeout() {},
    document: {
      documentElement: root,
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => selectedItems,
      createElementNS: (_, tag) => fakeNode(tag)
    }
  };
  return win;
}

test('the editor opens centered in the window and drags without jumping', () => {
  const css = fs.readFileSync(path.join(__dirname, '../plugin/styles/theme-editor.css'), 'utf8');
  const rule = css.match(/#mzt-theme-editor\s*\{[^}]*\}/)?.[0] || '';
  assert.match(rule, /top:\s*50%/);
  assert.match(rule, /left:\s*50%/);
  assert.match(rule, /transform:\s*translate\(-50%,\s*-50%\)/);

  const win = fakeMainWindow();
  const theme = themes.get('modern-light');
  const handle = editor.open({
    win, themes, locale: 'en', kind: 'builtin', reference: theme, start: theme,
    onPreview() {}, onSave() {}, onDelete() {}, onCancel() {}
  });
  const head = handle.panel.children[0];
  head.dispatch('pointerdown', { button: 0, clientX: 500, clientY: 200, pointerId: 1, target: head });
  head.dispatch('pointermove', { clientX: 530, clientY: 240 });
  assert.equal(handle.panel.style.transform, 'none');
  assert.equal(handle.panel.style.left, '450px');
  assert.equal(handle.panel.style.top, '220px');
  head.dispatch('pointerup', {});
  handle.close();
});

test('the selection preview ignores items selected in a background library tab', () => {
  const theme = themes.get('modern-light');
  const previewFocus = selectedItems => {
    const win = fakeMainWindow(selectedItems);
    const handle = editor.open({
      win, themes, locale: 'en', kind: 'builtin', reference: theme, start: theme,
      onPreview() {}, onSave() {}, onDelete() {}, onCancel() {}
    });
    const target = win.document.documentElement.getAttribute('data-mzt-preview-focus');
    handle.close();
    return target;
  };
  const shown = { checkVisibility: () => true };
  const background = { checkVisibility: () => false };
  assert.equal(previewFocus([background]), 'collections');
  assert.equal(previewFocus([background, shown]), 'items');
  // Zotero versions without checkVisibility() have one library view.
  assert.equal(previewFocus([{}]), 'items');
});
