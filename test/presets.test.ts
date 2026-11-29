import assert from 'node:assert/strict';
import test from 'node:test';

import {
  BACKGROUNDS,
  DEFAULT_OPTIONS,
  findBackground,
  findFrame,
  findRatio,
  FRAMES,
  isProBackground,
  isProFrame,
  isProRatio,
  RATIOS,
  resolveBackgroundStops,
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

test('aspect ratio presets cover auto, 16:9, 4:5 and 1:1', () => {
  assert.deepEqual(
    RATIOS.map((ratio) => ratio.id),
    ['auto', '16:9', '4:5', '1:1'],
  );
  assert.equal(RATIOS[1].value, 16 / 9);
  assert.equal(RATIOS[2].value, 4 / 5);
  assert.equal(RATIOS[3].value, 1);
  assert.equal(isProRatio('auto'), false);
  assert.equal(isProRatio('16:9'), true);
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
