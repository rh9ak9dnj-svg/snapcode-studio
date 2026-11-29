import assert from 'node:assert/strict';
import test from 'node:test';

import { layoutDocument, RenderTheme } from '../src/core/layout';
import { DEFAULT_OPTIONS, SnapDocument } from '../src/core/model';
import { escapeXml, renderSvg } from '../src/core/svg';

const theme: RenderTheme = {
  background: '#1e1e1e',
  foreground: '#d4d4d4',
  lineNumber: '#858585',
  border: 'rgba(255,255,255,0.1)',
  titleBar: '#252526',
  shadow: 'rgba(0,0,0,0.45)',
};

const metrics = { measure: (text: string) => text.length * 8, ascent: 10 };

const document: SnapDocument = {
  languageId: 'typescript',
  languageName: 'typescript',
  lines: [
    {
      number: 1,
      tokens: [
        { text: 'const', scope: [], color: '#569cd6' },
        { text: ' ', scope: [] },
        { text: 'x', scope: [], color: '#9cdcfe' },
        { text: ' = ', scope: [] },
        { text: '"<a & b>"', scope: [], color: '#ce9178' },
        { text: ';', scope: [] },
      ],
    },
  ],
};

function svg(patch: Partial<typeof DEFAULT_OPTIONS> = {}): string {
  const layout = layoutDocument(
    document,
    {
      ...DEFAULT_OPTIONS,
      fontFamily: 'Test Mono',
      fontSize: 14,
      lineHeight: 21,
      padding: 20,
      margin: 30,
      frame: 'basic',
      backgroundId: 'aurora',
      watermark: null,
      ...patch,
    },
    theme,
    metrics,
  );
  return renderSvg(layout);
}

test('escapeXml escapes markup characters', () => {
  assert.equal(escapeXml('<a & "b">\'c\''), '&lt;a &amp; &quot;b&quot;&gt;&apos;c&apos;');
});

test('svg has the right root, size and font', () => {
  const output = svg();
  assert.ok(output.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.match(output, /width="\d+"/);
  assert.match(output, /height="\d+"/);
  assert.match(output, /font-family="Test Mono"/);
  assert.ok(output.endsWith('</svg>'));
});

test('svg renders the gradient background and shadow', () => {
  const output = svg();
  assert.match(output, /<linearGradient id="snap-bg"/);
  assert.match(output, /stop-color="#0f2027"/);
  assert.match(output, /stop-color="#2c5364"/);
  assert.match(output, /feDropShadow/);
});

test('svg escapes code text and keeps spaces', () => {
  const output = svg();
  assert.match(output, /xml:space="preserve"/);
  assert.ok(output.includes('&quot;&lt;a &amp; b&gt;&quot;'));
  assert.ok(!output.includes('<a & b>'));
});

test('svg includes coloured runs and line numbers', () => {
  const output = svg();
  assert.match(output, /fill="#569cd6"/);
  assert.match(output, /fill="#ce9178"/);
  assert.match(output, />const</);
  assert.match(output, />1</);
});

test('svg draws macOS traffic lights and a title bar', () => {
  const output = svg({ frame: 'macos', title: 'example.ts' });
  assert.match(output, /#ff5f57/);
  assert.match(output, /#febc2e/);
  assert.match(output, /#28c840/);
  assert.match(output, />example\.ts</);
});

test('svg draws a Windows title bar with window controls', () => {
  const output = svg({ frame: 'windows', title: 'main.py' });
  assert.match(output, />main\.py</);
  assert.match(output, /stroke-width="1.2"/);
});

test('svg renders the watermark with position anchors', () => {
  const output = svg({
    watermark: { text: '@doking', position: 'bottom-right', color: '#ffffff', fontSize: 15, opacity: 0.55 },
  });
  assert.match(output, /@doking/);
  assert.match(output, /text-anchor="end"/);
  assert.match(output, /opacity="0.55"/);
});

test('svg omits the shadow when disabled and keeps the border', () => {
  const output = svg({ shadow: false });
  assert.ok(!output.includes('feDropShadow'));
  assert.match(output, /stroke="rgba\(255,255,255,0\.1\)"/);
});
