const { test } = require('node:test');
const assert = require('node:assert/strict');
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

test('a color points at the areas painted in it, else the areas it appears in', () => {
  const ids = (key, layout) => editor.regionsFor(key, layout).map(region => region.id);
  assert.deepEqual(ids('sidebar', 'modern'), ['tags', 'collections', 'titleBar']);
  assert.deepEqual(ids('toolbar', 'modern'), []);
  assert.deepEqual(ids('toolbar', 'classic'), ['columns', 'sections', 'toolbar']);
  assert.deepEqual(ids('hover', 'modern'), ['search']);
  assert.ok(ids('hover', 'classic').includes('collections'));
  assert.deepEqual(ids('accent', 'modern'), ['selectedRow', 'search', 'currentTab', 'itemPane']);
});
