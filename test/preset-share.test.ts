import assert from 'node:assert/strict';
import test from 'node:test';

import {
  decodeSharedPreset,
  encodeSharedPreset,
  PRESET_DOCUMENT_TYPE,
  presetNeedsPro,
} from '../src/core/presetShare';

const style = {
  backgroundId: 'sunset',
  customBackground: null,
  transparentBackground: false,
  frame: 'macos' as const,
  ratio: '1080x1350' as const,
  showTitle: false,
  watermark: {
    text: '@pixelforge-studio',
    position: 'bottom-left' as const,
    color: '#FFFFFF',
    fontSize: 14,
    opacity: 0.6,
  },
};

test('a preset round-trips through the clipboard format with a stable shape', () => {
  const text = encodeSharedPreset('  Launch post  ', style);
  const document = JSON.parse(text) as { type: string; version: number; name: string };
  assert.equal(document.type, PRESET_DOCUMENT_TYPE);
  assert.equal(document.version, 1);
  assert.equal(document.name, 'Launch post');

  const decoded = decodeSharedPreset(text);
  assert.equal(decoded.ok, true);
  if (!decoded.ok) return;
  assert.equal(decoded.name, 'Launch post');
  assert.equal(decoded.style.backgroundId, 'sunset');
  assert.equal(decoded.style.frame, 'macos');
  assert.equal(decoded.style.ratio, '1080x1350');
  assert.equal(decoded.style.showTitle, false);
  assert.equal(decoded.style.watermark?.text, '@pixelforge-studio');
  assert.equal(decoded.style.watermark?.color, '#ffffff');
});

test('typography never travels with a shared preset', () => {
  const text = encodeSharedPreset('Mine', {
    ...style,
    fontSize: 48,
    fontFamily: 'Comic Sans MS',
    padding: 2,
    highlightedLines: [1, 2],
  });
  const parsed = JSON.parse(text) as { style: Record<string, unknown> };
  assert.equal(parsed.style.fontSize, undefined);
  assert.equal(parsed.style.fontFamily, undefined);
  assert.equal(parsed.style.padding, undefined);
  assert.equal(parsed.style.highlightedLines, undefined);
});

test('invalid or foreign JSON is rejected with a readable message', () => {
  for (const input of ['', '   ', 'not json', '[]', '42', '"hello"']) {
    const result = decodeSharedPreset(input);
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /preset|clipboard/i);
  }

  const foreign = decodeSharedPreset(JSON.stringify({ type: 'figma-plugin', style }));
  assert.equal(foreign.ok, false);

  const emptyStyle = decodeSharedPreset(JSON.stringify({ name: 'Nope', style: { nonsense: true } }));
  assert.equal(emptyStyle.ok, false);
});

test('unknown keys and out-of-range values are dropped or clamped', () => {
  const result = decodeSharedPreset(
    JSON.stringify({
      name: 'Hand written',
      style: {
        backgroundId: 'does-not-exist',
        frame: 'aqua',
        ratio: '3000x3000',
        transparentBackground: true,
        showTitle: 'yes',
        evilKey: '<script>',
        watermark: { text: 'x'.repeat(60), position: 'middle', fontSize: 999, opacity: 4 },
      },
    }),
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.style.backgroundId, 'editor');
  assert.equal(result.style.frame, undefined);
  assert.equal(result.style.ratio, undefined);
  assert.equal(result.style.transparentBackground, true);
  assert.equal(result.style.showTitle, undefined);
  assert.equal((result.style as Record<string, unknown>).evilKey, undefined);
  assert.equal(result.style.watermark?.text.length, 40);
  assert.equal(result.style.watermark?.position, 'bottom-right');
  assert.equal(result.style.watermark?.fontSize, 72);
  assert.equal(result.style.watermark?.opacity, 1);
});

test('a Pro look is flagged so the studio can show the upgrade banner', () => {
  assert.equal(presetNeedsPro({ backgroundId: 'aurora' }), true);
  assert.equal(presetNeedsPro({ frame: 'windows' }), true);
  assert.equal(presetNeedsPro({ ratio: '1200x630' }), true);
  assert.equal(presetNeedsPro({ transparentBackground: true }), true);
  assert.equal(presetNeedsPro({ customBackground: '#101010' }), true);
  assert.equal(
    presetNeedsPro({
      watermark: { text: '@me', position: 'bottom-right', color: '#fff', fontSize: 13, opacity: 0.5 },
    }),
    true,
  );
  assert.equal(presetNeedsPro({ backgroundId: 'editor', frame: 'basic', ratio: 'auto' }), false);
});
