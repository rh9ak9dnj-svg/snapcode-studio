import assert from 'node:assert/strict';
import test from 'node:test';

import {
  dedentLines,
  expandTabs,
  formatFileName,
  normalizeLines,
  splitLines,
  stripTrailingWhitespace,
  trimBlankEdges,
} from '../src/core/text';

test('splitLines normalises CRLF and CR', () => {
  assert.deepEqual(splitLines('a\r\nb\rc\nd'), ['a', 'b', 'c', 'd']);
});

test('expandTabs lands on tab stops, not a fixed count', () => {
  assert.equal(expandTabs('\tx', 4), '    x');
  assert.equal(expandTabs('ab\tx', 4), 'ab  x');
  assert.equal(expandTabs('abcd\tx', 4), 'abcd    x');
  assert.equal(expandTabs('\t\tx', 2), '    x');
});

test('trailing whitespace is removed', () => {
  assert.equal(stripTrailingWhitespace('const a = 1;   '), 'const a = 1;');
  assert.equal(stripTrailingWhitespace('   '), '');
});

test('dedentLines removes only the common indentation', () => {
  const lines = ['    function a() {', '        return 1;', '    }'];
  assert.deepEqual(dedentLines(lines), ['function a() {', '    return 1;', '}']);
});

test('dedentLines ignores blank lines when computing the common prefix', () => {
  const lines = ['    a', '', '        b'];
  assert.deepEqual(dedentLines(lines), ['a', '', '    b']);
});

test('normalizeLines expands tabs, dedents and trims blank edges', () => {
  const raw = ['', '\tif (x) {', '\t\treturn 1;', '\t}', '', ''];
  assert.deepEqual(normalizeLines(raw, { tabSize: 4 }), ['if (x) {', '    return 1;', '}']);
});

test('normalizeLines can keep indentation and blank edges', () => {
  const raw = ['', '    x', ''];
  assert.deepEqual(
    normalizeLines(raw, { tabSize: 4, dedent: false, trimBlankLines: false }),
    ['', '    x', ''],
  );
});

test('trimBlankEdges keeps inner blank lines', () => {
  assert.deepEqual(trimBlankEdges(['', 'a', '', 'b', '']), ['a', '', 'b']);
});

test('formatFileName expands tokens and sanitises the result', () => {
  const date = new Date(2026, 0, 5, 7, 8, 9);
  assert.equal(
    formatFileName('snapcode-{yyyyMMdd}-{HHmmss}', { date, name: 'a', lang: 'ts' }),
    'snapcode-20260105-070809',
  );
  assert.equal(
    formatFileName('shot {name}', { date, name: 'index.ts', lang: 'ts' }),
    'shot-index.ts',
  );
  assert.equal(formatFileName('', { date, name: 'x', lang: 'ts' }), 'snapcode-20260105-070809');
});
