import assert from 'node:assert/strict';
import test from 'node:test';

import { gradientVector, layoutDocument, RenderTheme, watermarkGeometry } from '../src/core/layout';
import { DEFAULT_OPTIONS, RenderOptions, SnapDocument } from '../src/core/model';

const theme: RenderTheme = {
  background: '#1e1e1e',
  foreground: '#d4d4d4',
  lineNumber: '#858585',
  border: 'rgba(255,255,255,0.1)',
  titleBar: '#252526',
  shadow: 'rgba(0,0,0,0.45)',
};

const measure = (text: string) => text.length * 8;
const metrics = { measure, ascent: 10 };

function doc(): SnapDocument {
  return {
    languageId: 'typescript',
    languageName: 'typescript',
    lines: [
      {
        number: 10,
        tokens: [
          { text: 'const', scope: [] },
          { text: ' ', scope: [] },
          { text: 'a', scope: [] },
          { text: ' =', scope: [] },
        ],
      },
      {
        number: 11,
        tokens: [{ text: 'x = 1;', scope: [] }],
      },
      {
        number: 12,
        tokens: [],
      },
    ],
  };
}

function options(patch: Partial<RenderOptions> = {}): RenderOptions {
  return {
    ...DEFAULT_OPTIONS,
    fontFamily: 'Test Mono',
    fontSize: 14,
    lineHeight: 21,
    padding: 20,
    margin: 30,
    showLineNumbers: true,
    frame: 'basic',
    ratio: 'auto',
    backgroundId: 'editor',
    shadow: true,
    watermark: null,
    ...patch,
  };
}

test('layout computes window, gutter and canvas geometry', () => {
  const layout = layoutDocument(doc(), options(), theme, metrics);
  assert.equal(layout.canvasWidth, 206);
  assert.equal(layout.canvasHeight, 165);
  assert.equal(layout.window.x, 30);
  assert.equal(layout.window.y, 30);
  assert.equal(layout.window.width, 146);
  assert.equal(layout.window.height, 105);
  assert.equal(layout.gutterWidth, 32);
  assert.equal(layout.codeX, 83);
  assert.equal(layout.codeTop, 51);
  assert.equal(layout.lines.length, 3);
  assert.equal(layout.lines[0].baseline, 64.5);
  assert.equal(layout.lines[0].number, '10');
  assert.equal(layout.lines[0].numberX, 67);
});

test('layout places runs at cumulative measured x positions', () => {
  const layout = layoutDocument(doc(), options(), theme, metrics);
  const runs = layout.lines[0].runs;
  assert.equal(runs[0].x, 83);
  assert.equal(runs[1].x, 123);
  assert.equal(runs[2].x, 131);
  assert.equal(runs[3].x, 139);
  assert.equal(runs[0].width, 40);
});

test('line numbers can be turned off and shrink the gutter', () => {
  const layout = layoutDocument(doc(), options({ showLineNumbers: false }), theme, metrics);
  assert.equal(layout.gutterWidth, 0);
  assert.equal(layout.codeX, 51);
  assert.equal(layout.lines[0].number, null);
  assert.equal(layout.canvasWidth, 174);
});

test('aspect ratio presets expand the canvas and keep the window centred', () => {
  const layout = layoutDocument(doc(), options({ ratio: '16:9' }), theme, metrics);
  assert.equal(layout.canvasHeight, 165);
  assert.equal(layout.canvasWidth, 294);
  assert.equal(layout.window.x, Math.round(((294 - layout.window.width) / 2) * 100) / 100);
  assert.ok(Math.abs(layout.canvasWidth / layout.canvasHeight - 16 / 9) < 0.02);

  const square = layoutDocument(doc(), options({ ratio: '1:1' }), theme, metrics);
  assert.equal(square.canvasWidth, square.canvasHeight);
});

test('frame chrome shifts the code down by the title bar height', () => {
  const layout = layoutDocument(doc(), options({ frame: 'macos' }), theme, metrics);
  assert.equal(layout.window.chromeHeight, 38);
  assert.equal(layout.lines[0].top, 51 + 38);
  assert.equal(layout.window.height, 105 + 38);
});

test('tokens without a colour fall back to the theme foreground', () => {
  const layout = layoutDocument(doc(), options(), theme, metrics);
  assert.equal(layout.lines[0].runs[0].color, '#d4d4d4');
  const colored: SnapDocument = {
    languageId: 'typescript',
    languageName: 'typescript',
    lines: [{ number: 1, tokens: [{ text: 'x', scope: [], color: '#ff0000' }] }],
  };
  const layout2 = layoutDocument(colored, options(), theme, metrics);
  assert.equal(layout2.lines[0].runs[0].color, '#ff0000');
});

test('empty documents still render one padded line', () => {
  const layout = layoutDocument(
    { languageId: 'plaintext', languageName: 'plaintext', lines: [] },
    options(),
    theme,
    metrics,
  );
  assert.equal(layout.lines.length, 1);
  assert.equal(layout.lines[0].number, '1');
});

test('watermark geometry follows the requested corner', () => {
  const layout = layoutDocument(
    doc(),
    options({
      watermark: { text: '@doking', position: 'bottom-right', color: '#ffffff', fontSize: 15, opacity: 0.5 },
    }),
    theme,
    metrics,
  );
  assert.ok(layout.watermark);
  assert.equal(layout.watermark?.anchor, 'end');
  assert.equal(layout.watermark?.x, layout.canvasWidth - 24);
  assert.equal(layout.watermark?.y, layout.canvasHeight - 24 - 15 * 0.2);

  const topLeft = watermarkGeometry(
    { text: 'x', position: 'top-left', color: '#fff', fontSize: 12, opacity: 1 },
    500,
    400,
  );
  assert.equal(topLeft?.anchor, 'start');
  assert.equal(topLeft?.x, 24);
});

test('empty watermark text produces no watermark', () => {
  assert.equal(watermarkGeometry({ text: '   ', position: 'top-left', color: '#fff', fontSize: 12, opacity: 1 }, 10, 10), null);
  assert.equal(watermarkGeometry(null, 10, 10), null);
});

test('gradientVector maps CSS angles to SVG endpoints', () => {
  const toRight = gradientVector(90);
  assert.deepEqual(toRight, { x1: 0, y1: 0.5, x2: 1, y2: 0.5 });
  const toTop = gradientVector(0);
  assert.ok(Math.abs(toTop.y2 - 0) < 1e-6);
  assert.ok(Math.abs(toTop.y1 - 1) < 1e-6);
});

test('background presets fall back to the editor background', () => {
  const layout = layoutDocument(doc(), options({ backgroundId: 'editor' }), theme, metrics);
  assert.deepEqual(layout.background.stops, [
    { offset: 0, color: '#1e1e1e' },
    { offset: 1, color: '#1e1e1e' },
  ]);
  const aurora = layoutDocument(doc(), options({ backgroundId: 'aurora' }), theme, metrics);
  assert.equal(aurora.background.stops.length, 3);
});
