import assert from 'node:assert/strict';
import test from 'node:test';

import {
  BACKGROUNDS,
  DEFAULT_OPTIONS,
  findBackground,
  findFrame,
  findRatio,
  FREE_MAX_SCALE,
  FREE_SCALES,
  FRAMES,
  isProBackground,
  isProFrame,
  isProRatio,
  normalizeHexColor,
  parseLineSelection,
  PRO_SCALES,
  RATIOS,
  resolveBackgroundStops,
  usesProStyle,
  WATERMARK_POSITIONS,
} from '../src/core/model';

test('at least 12 curated Pro gradients are available', () => {
  const gradients = BACKGROUNDS.filter((background) => background.id !== 'editor');
  assert.ok(gradients.length >= 12, `expected 12+ gradients, got ${gradients.length}`);
  assert.ok(gradients.every((gradient) => gradient.pro));
  assert.ok(gradients.every((gradient) => gradient.stops.length >= 2));
});

test('background ids are unique and the editor preset is free', () => {
  const ids = BACKGROUNDS.map((background) => background.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(isProBackground('editor'), false);
  assert.equal(isProBackground('aurora'), true);
});

test('unknown presets fall back to safe defaults', () => {
  assert.equal(findBackground('nope').id, 'editor');
  assert.equal(findFrame('nope' as never).id, 'basic');
  assert.equal(findRatio('nope').id, 'auto');
});

test('all window frame styles exist and the free one is basic', () => {
  const ids = FRAMES.map((frame) => frame.id);
  for (const id of ['basic', 'macos', 'windows', 'minimal', 'none'] as const) {
    assert.ok(ids.includes(id), `missing frame ${id}`);
  }
  assert.equal(isProFrame('basic'), false);
  assert.equal(isProFrame('macos'), true);
  assert.equal(isProFrame('none'), true);
});

test('aspect ratio presets cover auto plus aspect and exact SNS sizes, all Pro except auto', () => {
  assert.deepEqual(
    RATIOS.map((ratio) => ratio.id),
    ['auto', '16:9', '4:5', '1:1', '1080x1350', '1080x1080', '1200x630', '1920x1080'],
  );
  assert.equal(RATIOS[1].value, 16 / 9);
  assert.equal(RATIOS[2].value, 4 / 5);
  assert.equal(RATIOS[3].value, 1);
  assert.equal(isProRatio('auto'), false);
  assert.equal(isProRatio('16:9'), true);
  const exact = RATIOS.filter((ratio) => ratio.width && ratio.height);
  assert.deepEqual(
    exact.map((ratio) => `${ratio.width}x${ratio.height}`),
    ['1080x1350', '1080x1080', '1200x630', '1920x1080'],
  );
  // Exact sizes advertise the platform they fit.
  assert.match(exact[0].name, /IG \/ LinkedIn 4:5/);
  assert.match(exact[2].name, /X \/ Open Graph/);
});

test('free export scales stop at 2x', () => {
  assert.deepEqual(FREE_SCALES, [1, 2]);
  assert.equal(FREE_MAX_SCALE, 2);
  assert.deepEqual(PRO_SCALES, [1, 2, 3, 4]);
});

test('hex colours are normalised and rejected when invalid', () => {
  assert.equal(normalizeHexColor('#FF9933'), '#ff9933');
  assert.equal(normalizeHexColor('f93'), '#ff9933');
  assert.equal(normalizeHexColor('  #0F2027 '), '#0f2027');
  assert.equal(normalizeHexColor('nope'), null);
  assert.equal(normalizeHexColor(''), null);
  assert.equal(normalizeHexColor(null), null);
});

test('line selections parse ranges, spaces and delimiters, bounded to the document', () => {
  assert.deepEqual(parseLineSelection('3, 5-8', 1, 20), [3, 5, 6, 7, 8]);
  assert.deepEqual(parseLineSelection('9 2 2', 1, 20), [2, 9]);
  assert.deepEqual(parseLineSelection('8-5', 1, 20), [5, 6, 7, 8]);
  assert.deepEqual(parseLineSelection('1-100', 10, 12), [10, 11, 12]);
  assert.deepEqual(parseLineSelection('0, -4, abc', 1, 20), []);
});

test('the free look is free and every Pro style is detected for the preview banner', () => {
  assert.equal(usesProStyle(DEFAULT_OPTIONS), false);
  assert.equal(usesProStyle({ ...DEFAULT_OPTIONS, backgroundId: 'aurora' }), true);
  assert.equal(usesProStyle({ ...DEFAULT_OPTIONS, frame: 'macos' }), true);
  assert.equal(usesProStyle({ ...DEFAULT_OPTIONS, ratio: '1080x1350' }), true);
  assert.equal(usesProStyle({ ...DEFAULT_OPTIONS, transparentBackground: true }), true);
  assert.equal(usesProStyle({ ...DEFAULT_OPTIONS, customBackground: '#123456' }), true);
  assert.equal(usesProStyle({ ...DEFAULT_OPTIONS, highlightedLines: [2] }), true);
  assert.equal(
    usesProStyle({
      ...DEFAULT_OPTIONS,
      watermark: { text: '@me', position: 'bottom-right', color: '#fff', fontSize: 12, opacity: 0.5 },
    }),
    true,
  );
});

test('six watermark positions are offered', () => {
  assert.equal(WATERMARK_POSITIONS.length, 6);
});

test('editor preset resolves to the editor background', () => {
  const stops = resolveBackgroundStops(findBackground('editor'), '#abcdef');
  assert.deepEqual(stops, [
    { offset: 0, color: '#abcdef' },
    { offset: 1, color: '#abcdef' },
  ]);
});

test('default options are within sane bounds', () => {
  assert.ok(DEFAULT_OPTIONS.fontSize >= 10);
  assert.ok(DEFAULT_OPTIONS.padding >= 8);
  assert.equal(DEFAULT_OPTIONS.backgroundId, 'editor');
  assert.equal(DEFAULT_OPTIONS.frame, 'basic');
});
