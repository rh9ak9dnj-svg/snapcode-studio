import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildTokenTheme,
  fallbackTokenTheme,
  loadThemeFile,
  parseTokenColors,
  pickEditorColors,
  resolveScopeStyle,
  stripJsonComments,
  withAlpha,
} from '../src/core/theme';
import { colorizeLines } from '../src/core/theme';

test('stripJsonComments handles comments, strings and trailing commas', () => {
  const input = `{
    // a comment
    "name": "Dark /* not a comment */ Modern", /* block */
    "list": [1, 2, 3,],
  }`;
  const stripped = stripJsonComments(input);
  assert.equal(JSON.parse(stripped).name, 'Dark /* not a comment */ Modern');
  assert.deepEqual(JSON.parse(stripped).list, [1, 2, 3]);
});

test('parseTokenColors keeps string and array scopes, drops empty settings', () => {
  const rules = parseTokenColors([
    { scope: 'keyword.control', settings: { foreground: '#ff0000' } },
    { scope: ['comment', 'comment.line'], settings: { foreground: '#00ff00', fontStyle: 'italic' } },
    { scope: 'ignored', settings: {} },
  ]);
  assert.equal(rules.length, 2);
  assert.deepEqual(rules[1].selectors, [['comment'], ['comment.line']]);
  assert.equal(rules[1].fontStyle, 'italic');
});

test('resolveScopeStyle matches the most specific selector', () => {
  const rules = parseTokenColors([
    { scope: 'keyword', settings: { foreground: '#111111' } },
    { scope: 'keyword.control', settings: { foreground: '#222222' } },
    { scope: 'string', settings: { foreground: '#333333' } },
  ]);
  assert.equal(resolveScopeStyle(rules, ['keyword.control']).color, '#222222');
  assert.equal(resolveScopeStyle(rules, ['keyword.other']).color, '#111111');
  assert.equal(resolveScopeStyle(rules, ['string.quoted.double']).color, '#333333');
  assert.equal(resolveScopeStyle(rules, ['variable.other']).color, undefined);
});

test('resolveScopeStyle supports descendant selectors', () => {
  const rules = parseTokenColors([
    { scope: 'entity.name.function', settings: { foreground: '#aaaaaa' } },
    {
      scope: 'meta.function-call entity.name.function',
      settings: { foreground: '#bbbbbb', fontStyle: 'bold' },
    },
  ]);
  const call = resolveScopeStyle(rules, ['meta.function-call', 'entity.name.function']);
  assert.equal(call.color, '#bbbbbb');
  assert.equal(call.bold, true);
  const definition = resolveScopeStyle(rules, ['meta.function', 'entity.name.function']);
  assert.equal(definition.color, '#aaaaaa');
});

test('later rules win when specificity is equal', () => {
  const rules = parseTokenColors([
    { scope: 'constant.language', settings: { foreground: '#1' } },
    { scope: 'constant.language', settings: { foreground: '#2' } },
  ]);
  assert.equal(resolveScopeStyle(rules, ['constant.language']).color, '#2');
});

test('fontStyle flags are parsed', () => {
  const rules = parseTokenColors([
    { scope: 'comment', settings: { foreground: '#999', fontStyle: 'italic underline' } },
  ]);
  const style = resolveScopeStyle(rules, ['comment.block']);
  assert.equal(style.italic, true);
  assert.equal(style.underline, true);
  assert.equal(style.bold, false);
});

test('pickEditorColors falls back to readable defaults', () => {
  const colors = pickEditorColors({ 'editor.background': '#101010', 'editor.foreground': '#eeeeee' });
  assert.equal(colors.background, '#101010');
  assert.equal(colors.foreground, '#eeeeee');
  assert.match(colors.lineNumber, /rgba\(238, 238, 238, 0\.45\)/);
});

test('withAlpha converts hex colours', () => {
  assert.equal(withAlpha('#fff', 0.5), 'rgba(255, 255, 255, 0.5)');
  assert.equal(withAlpha('#102030', 0.25), 'rgba(16, 32, 48, 0.25)');
  assert.equal(withAlpha('rgba(1,2,3,0.4)', 0.5), 'rgba(1,2,3,0.4)');
});

test('loadThemeFile merges include chains (parent rules first, child overrides)', () => {
  const files: Record<string, string> = {
    '/themes/child.json': JSON.stringify({
      name: 'Child',
      include: './base.json',
      colors: { 'editor.background': '#000000' },
      tokenColors: [{ scope: 'keyword', settings: { foreground: '#ff0000' } }],
    }),
    '/themes/base.json': JSON.stringify({
      name: 'Base',
      colors: { 'editor.background': '#111111', 'editor.foreground': '#dddddd' },
      tokenColors: [{ scope: 'string', settings: { foreground: '#00ff00' } }],
    }),
  };
  const { theme, tokenColorEntries } = loadThemeFile('/themes/child.json', (path) => {
    const value = files[path];
    if (!value) throw new Error(`missing ${path}`);
    return value;
  });
  assert.equal(theme.colors?.['editor.background'], '#000000');
  assert.equal(theme.colors?.['editor.foreground'], '#dddddd');
  assert.equal(tokenColorEntries.length, 2);
  const rules = parseTokenColors(tokenColorEntries);
  assert.equal(resolveScopeStyle(rules, ['string.quoted']).color, '#00ff00');
  assert.equal(resolveScopeStyle(rules, ['keyword.control']).color, '#ff0000');
});

test('fallbackTokenTheme provides colours for the core scopes', () => {
  const theme = fallbackTokenTheme('dark');
  assert.equal(resolveScopeStyle(theme.rules, ['comment.line']).color, '#6a9955');
  assert.equal(resolveScopeStyle(theme.rules, ['string.quoted.double']).color, '#ce9178');
  assert.equal(theme.kind, 'dark');
});

test('colorizeLines attaches theme colours and document line numbers', () => {
  const theme = buildTokenTheme(
    [
      { scope: 'keyword', settings: { foreground: '#ff0000' } },
      { scope: 'string', settings: { foreground: '#00ff00' } },
    ],
    {},
    'test',
    'dark',
  );
  const lines = colorizeLines(
    [
      [
        { text: 'const', scope: ['storage.type'] },
        { text: ' ', scope: [] },
        { text: '"x"', scope: ['string.quoted.double'] },
      ],
    ],
    theme,
    42,
  );
  assert.equal(lines[0].number, 42);
  assert.equal(lines[0].tokens[2].color, '#00ff00');
  assert.equal(lines[0].tokens[0].color, undefined);
});
