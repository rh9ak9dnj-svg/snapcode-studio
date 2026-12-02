import assert from 'node:assert/strict';
import test from 'node:test';

import { SIZE_EXPORT_TARGETS, sizeExportFileName } from '../src/core/sizeSet';

test('the size set covers every exact feed size once, biggest reach first', () => {
  assert.deepEqual(
    SIZE_EXPORT_TARGETS.map((target) => `${target.width}x${target.height}`),
    ['1080x1350', '1080x1080', '1200x630', '1920x1080'],
  );
  for (const target of SIZE_EXPORT_TARGETS) {
    assert.ok(target.width > 0 && target.height > 0);
    assert.ok(target.label.length > 0);
    assert.equal(new Set(SIZE_EXPORT_TARGETS.map((entry) => entry.suffix)).size, SIZE_EXPORT_TARGETS.length);
  }
});

test('batch file names keep the base name and add the size suffix', () => {
  const [feed, square, og, wide] = SIZE_EXPORT_TARGETS;
  assert.equal(sizeExportFileName('snapcode-20261202-141900', feed), 'snapcode-20261202-141900-feed-1080x1350.png');
  assert.equal(sizeExportFileName('launch.png', square), 'launch-square-1080x1080.png');
  assert.equal(sizeExportFileName('cool/card:final', og), 'cool-card-final-og-1200x630.png');
  assert.equal(sizeExportFileName('', wide), 'snapcode-wide-1920x1080.png');
});
