/**
 * Generates the marketplace icon and screenshots by running the real render
 * pipeline (tokenizer → theme → layout → SVG → PNG) and composing product shots
 * from it. Every screenshot is a real SnapCode render — nothing is faked with a
 * mock font or hand-drawn colours.
 *
 *   npm run screenshots
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Resvg } from '@resvg/resvg-js';

import { colorizeLines, buildTokenTheme, loadThemeFile } from '../src/core/theme';
import { layoutDocument, RenderTheme } from '../src/core/layout';
import { renderSvg } from '../src/core/svg';
import { tokenize } from '../src/core/tokenizer';
import { normalizeLines } from '../src/core/text';
import { BACKGROUNDS, RenderOptions, WatermarkPosition } from '../src/core/model';

const root = path.resolve(__dirname, '..');
const fixtureTheme = path.join(root, 'test', 'fixtures', 'dark_modern.json');
const MONO = 'Liberation Mono';
const SANS = 'Liberation Sans';
const charWidthRatio = 0.6;

const FONT_FILES = [
  '/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationMono-Italic.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationMono-BoldItalic.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-Italic.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-BoldItalic.ttf',
];

function renderPng(svg: string, width: number, outputPath: string): void {
  // SNAPCODE_ASSET_DEBUG=1 keeps the composed SVG next to the PNG.
  if (process.env.SNAPCODE_ASSET_DEBUG === '1') {
    fs.writeFileSync(outputPath.replace(/\.png$/, '.svg'), svg);
  }
  const renderer = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    font: {
      loadSystemFonts: false,
      defaultFontFamily: SANS,
      fontFiles: FONT_FILES,
    },
    background: 'rgba(0,0,0,0)',
  });
  const png = renderer.render().asPng();
  fs.writeFileSync(outputPath, png);
  console.log(`wrote ${path.relative(root, outputPath)} (${Math.round(png.length / 1024)} KB)`);
}

function themeData() {
  const { theme, tokenColorEntries } = loadThemeFile(fixtureTheme, (file) =>
    fs.readFileSync(file, 'utf8'),
  );
  return buildTokenTheme(tokenColorEntries, theme.colors ?? {}, theme.name ?? 'Dark Modern', 'dark');
}

function renderThemeFor(theme = themeData()): RenderTheme {
  return {
    background: (theme.colors['editor.background'] as string) ?? '#1F1F1F',
    foreground: (theme.colors['editor.foreground'] as string) ?? '#CCCCCC',
    lineNumber: (theme.colors['editorLineNumber.foreground'] as string) ?? '#6E7681',
    border: 'rgba(255,255,255,0.10)',
    titleBar: (theme.colors['editorGroupHeader.tabsBackground'] as string) ?? '#181818',
    shadow: 'rgba(0,0,0,0.45)',
  };
}

function documentFrom(code: string, languageId: string, firstLine = 1) {
  const theme = themeData();
  const lines = normalizeLines(code.replace(/^\n/, '').split('\n'), { tabSize: 2 });
  return {
    languageId,
    languageName: languageId,
    lines: colorizeLines(tokenize(lines.join('\n'), languageId), theme, firstLine),
  };
}

const metrics = (fontSize: number) => ({
  measure: (text: string) => text.length * fontSize * charWidthRatio,
  ascent: Math.round(fontSize * 0.8 * 100) / 100,
});

interface SnapshotRequest {
  code: string;
  languageId: string;
  options: Partial<RenderOptions>;
  idPrefix: string;
}

/** One real snapshot, as an SVG string. */
function snapshotSvg({ code, languageId, options, idPrefix }: SnapshotRequest): string {
  const theme = themeData();
  const doc = documentFrom(code, languageId);
  const fontSize = options.fontSize ?? 14;
  const fullOptions: RenderOptions = {
    fontFamily: MONO,
    fontSize,
    lineHeight: Math.round(fontSize * 1.5),
    padding: 32,
    margin: 48,
    showLineNumbers: true,
    backgroundId: 'editor',
    customBackground: null,
    transparentBackground: false,
    frame: 'basic',
    ratio: 'auto',
    title: 'snapshot.ts',
    showTitle: true,
    highlightedLines: [],
    shadow: true,
    watermark: null,
    ...options,
  };
  const layout = layoutDocument(doc, fullOptions, renderThemeFor(theme), metrics(fullOptions.fontSize));
  return renderSvg(layout, idPrefix);
}

function svgSize(svg: string): { width: number; height: number } {
  const match = /width="([\d.]+)" height="([\d.]+)"/.exec(svg);
  return { width: Number(match?.[1] ?? 0), height: Number(match?.[2] ?? 0) };
}

/** Place a snapshot inside a composed document at an explicit box. */
function nest(
  svg: string,
  x: number,
  y: number,
  width: number,
  height: number,
): string {
  const { width: w, height: h } = svgSize(svg);
  const inner = svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'));
  // A nested <svg> is resvg's weakest path: font attributes inside it are
  // dropped (the code falls back to the proportional UI font, so tokens drift
  // apart while the layout still reserves monospace advances). A transformed
  // group keeps the snapshot byte-for-byte, fonts included.
  const sx = width / w;
  const sy = height / h;
  return `<g transform="translate(${round(x)} ${round(y)}) scale(${round(sx, 5)} ${round(sy, 5)})">${inner}</g>`;
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function nestFitWidth(svg: string, x: number, top: number, width: number): { markup: string; height: number } {
  const { width: w, height: h } = svgSize(svg);
  const height = (width * h) / w;
  return { markup: nest(svg, x, top, width, height), height };
}

/* ---------- tiny SVG drawing helpers ---------- */

function esc(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

interface TextOptions {
  size?: number;
  fill?: string;
  weight?: number;
  anchor?: 'start' | 'middle' | 'end';
  family?: string;
  spacing?: number;
  opacity?: number;
}

function text(x: number, y: number, content: string, options: TextOptions = {}): string {
  const {
    size = 13,
    fill = '#cccccc',
    weight = 400,
    anchor = 'start',
    family = SANS,
    spacing,
    opacity,
  } = options;
  const attributes = [
    `x="${x}"`,
    `y="${y}"`,
    `font-family="${family}"`,
    `font-size="${size}"`,
    `fill="${fill}"`,
    `font-weight="${weight}"`,
  ];
  if (anchor !== 'start') attributes.push(`text-anchor="${anchor}"`);
  if (spacing) attributes.push(`letter-spacing="${spacing}"`);
  if (opacity !== undefined) attributes.push(`opacity="${opacity}"`);
  return `<text ${attributes.join(' ')}>${esc(content)}</text>`;
}

interface RectOptions {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  rx?: number;
  opacity?: number;
}

function rect(x: number, y: number, w: number, h: number, options: RectOptions = {}): string {
  const { fill = 'none', stroke, strokeWidth = 1, rx = 0, opacity } = options;
  const attributes = [
    `x="${x}"`,
    `y="${y}"`,
    `width="${w}"`,
    `height="${h}"`,
    `rx="${rx}"`,
    `fill="${fill}"`,
  ];
  if (stroke) {
    attributes.push(`stroke="${stroke}"`, `stroke-width="${strokeWidth}"`);
  }
  if (opacity !== undefined) attributes.push(`opacity="${opacity}"`);
  return `<rect ${attributes.join(' ')}/>`;
}

function linearGradient(id: string, stops: { offset: number; color: string }[], angle = 135): string {
  const radians = ((angle - 90) * Math.PI) / 180;
  const dx = Math.cos(radians) / 2;
  const dy = Math.sin(radians) / 2;
  const body = stops
    .map((stop) => `<stop offset="${stop.offset * 100}%" stop-color="${stop.color}"/>`)
    .join('');
  return `<linearGradient id="${id}" x1="${0.5 - dx}" y1="${0.5 - dy}" x2="${0.5 + dx}" y2="${0.5 + dy}">${body}</linearGradient>`;
}

function background(id: string) {
  const preset = BACKGROUNDS.find((entry) => entry.id === id) ?? BACKGROUNDS[0];
  return {
    id,
    preset,
    def: linearGradient(`g-${id}`, preset.stops, preset.angle),
    fill: preset.stops.length > 0 ? `url(#g-${id})` : '#1f1f1f',
  };
}

function chip(
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  options: { selected?: boolean; swatch?: string; badge?: string } = {},
): string {
  const { selected = false, swatch, badge } = options;
  const parts: string[] = [];
  parts.push(
    rect(x, y, w, h, {
      fill: selected ? 'rgba(74,158,255,0.16)' : 'rgba(255,255,255,0.03)',
      stroke: selected ? '#4a9eff' : '#3d3d3d',
      strokeWidth: 1,
      rx: h / 2,
    }),
  );
  let labelX = x + 10;
  if (swatch) {
    parts.push(
      `<circle cx="${labelX + 6}" cy="${y + h / 2}" r="6" fill="${swatch}"/>`,
      `<circle cx="${labelX + 6}" cy="${y + h / 2}" r="6" fill="none" stroke="rgba(255,255,255,0.25)"/>`,
    );
    labelX += 20;
  }
  parts.push(text(labelX, y + h / 2 + 4, label, { size: 10.5, fill: selected ? '#dce9ff' : '#c9c9c9' }));
  if (badge) {
    parts.push(
      rect(x + w - 34, y + h / 2 - 7, 27, 14, { fill: 'rgba(255,209,102,0.16)', stroke: 'rgba(255,209,102,0.4)', rx: 7 }),
      text(x + w - 34 + 13.5, y + h / 2 + 3.5, badge, {
        size: 7.5,
        fill: '#ffd166',
        weight: 700,
        anchor: 'middle',
        spacing: 0.4,
      }),
    );
  }
  return parts.join('');
}

function selectBox(x: number, y: number, w: number, h: number, value: string, label?: string): string {
  const parts: string[] = [];
  if (label) {
    parts.push(text(x + 2, y - 6, label, { size: 8.5, fill: '#8a8a8a', weight: 700, spacing: 0.6 }));
  }
  parts.push(
    rect(x, y, w, h, { fill: '#1f1f1f', stroke: '#3d3d3d', rx: 6 }),
    text(x + 10, y + h / 2 + 4, value, { size: 11, fill: '#d7d7d7' }),
    `<path d="M${x + w - 20} ${y + h / 2 - 2} l4 4 l4 -4" stroke="#8a8a8a" stroke-width="1.4" fill="none"/>`,
  );
  return parts.join('');
}

function toggle(x: number, y: number, on: boolean, label?: string): string {
  const h = 14;
  const w = 26;
  const parts = [
    rect(x, y, w, h, { fill: on ? '#0e639c' : 'rgba(128,128,128,0.35)', rx: h / 2 }),
    `<circle cx="${on ? x + w - 7 : x + 7}" cy="${y + h / 2}" r="5" fill="#ffffff"/>`,
  ];
  if (label) {
    parts.push(text(x - 8, y + h / 2 + 4, label, { size: 10.5, fill: '#9a9a9a', anchor: 'end' }));
  }
  return parts.join('');
}

function panelFrame(x: number, y: number, w: number, h: number, title: string, pro = false): string {
  const parts = [
    rect(x, y, w, h, { fill: 'rgba(255,255,255,0.035)', stroke: '#3a3a3a', rx: 8 }),
    text(x + 12, y + 21, title, { size: 8.5, fill: '#8f8f8f', weight: 700, spacing: 0.8 }),
  ];
  if (pro) {
    const badgeX = x + 12 + title.length * 6.2 + 8;
    parts.push(
      rect(badgeX, y + 10, 26, 13, { fill: 'rgba(255,209,102,0.16)', stroke: 'rgba(255,209,102,0.4)', rx: 6.5 }),
      text(badgeX + 13, y + 19.5, 'PRO', { size: 7, fill: '#ffd166', weight: 700, anchor: 'middle', spacing: 0.3 }),
    );
  }
  return parts.join('');
}

/* ---------- code snippets ---------- */

const snippetPanel = `export async function shareCode(selection: string): Promise<ShareResult> {
  const theme = await resolveTheme();
  const card = renderSnapshot(selection, theme);

  // One call: vector SVG in, PNG out.
  const svg = toSvg(card);
  return { png: await rasterize(svg, { scale: 2 }), svg };
}`;

const snippetHero = `export async function shareCode(selection: string): Promise<ShareResult> {
  const theme = await resolveTheme();
  const card = renderSnapshot(selection, theme);
  const svg = toSvg(card);

  return { png: await rasterize(svg, { scale: 2 }), svg };
}`;

const snippetPortrait = `const card = await snap(
  selection,
  {
    theme: 'ocean',
    scale: 2,
  },
);

// Share it anywhere.
await share(card);`;

const snippetSquare = `const png = await snap(
  code,
  {
    theme: 'Aurora',
  },
);`;

const snippetWide = `const png = await snap(code, {
  scale: 2,
});`;

const snippetSlide = `snap(selection, {
  frame: 'macos',
  scale: 2,
});`;

const snippetAurora = `const png = await snap(
  code, { scale: 2 },
);`;

const snippetSunset = `snap(code, 'Sunset');
share(card);`;

const snippetOcean = `await snap(
  code, { theme },
);`;

const snippetGrape = `const card = snap(code);
await share(card);`;

const snippetForest = `snap(code, {
  frame: 'macos',
});`;

const snippetEmber = `const png = await snap(
  selection,
);`;

/* ---------- shot 1: the studio panel ---------- */

function panelShot(): string {
  const W = 1600;
  const H = 1000;
  const sidebarX = 1244;
  const innerX = sidebarX + 14;
  const innerW = 328;
  const parts: string[] = [];

  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`);
  parts.push('<defs>');
  parts.push(linearGradient('brand', [{ offset: 0, color: '#7f5af0' }, { offset: 0.55, color: '#2cb67d' }, { offset: 1, color: '#ffd166' }], 125));
  parts.push(linearGradient('gold', [{ offset: 0, color: '#ffd166' }, { offset: 1, color: '#ffb347' }], 120));
  parts.push(
    '<radialGradient id="stage-glow" cx="50%" cy="45%" r="60%"><stop offset="0%" stop-color="#2a3550" stop-opacity="0.55"/><stop offset="100%" stop-color="#2a3550" stop-opacity="0"/></radialGradient>',
  );
  parts.push(
    '<pattern id="checker" width="32" height="32" patternUnits="userSpaceOnUse"><rect width="32" height="32" fill="#1d1d1d"/><rect width="16" height="16" fill="#242424"/><rect x="16" y="16" width="16" height="16" fill="#242424"/></pattern>',
    '<filter id="preview-shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="18" stdDeviation="22" flood-color="#000000" flood-opacity="0.45"/></filter>',
  );
  parts.push('</defs>');

  // Window body.
  parts.push(rect(0, 0, W, H, { fill: '#1e1e1e', rx: 14 }));

  // Toolbar.
  parts.push(rect(0, 0, W, 48, { fill: '#252526' }));
  parts.push(`<line x1="0" y1="48" x2="${W}" y2="48" stroke="#3a3a3a"/>`);
  parts.push(rect(22, 16, 16, 16, { fill: 'url(#brand)', rx: 5 }));
  parts.push(text(46, 31, 'SnapCode Studio', { size: 13.5, fill: '#ececec', weight: 700 }));
  parts.push(rect(190, 16, 42, 17, { fill: 'url(#gold)', rx: 8.5 }));
  parts.push(text(211, 28, 'PRO', { size: 8.5, fill: '#1b1b1b', weight: 700, anchor: 'middle', spacing: 0.6 }));

  // Zoom cluster.
  parts.push(text(1384, 31, '−', { size: 14, fill: '#9a9a9a' }));
  parts.push(text(1414, 31, '100%', { size: 11, fill: '#9a9a9a', anchor: 'middle' }));
  parts.push(text(1446, 31, '+', { size: 14, fill: '#9a9a9a' }));
  parts.push(rect(1466, 15, 44, 20, { fill: 'none', stroke: '#3d3d3d', rx: 6 }));
  parts.push(text(1488, 29, 'Fit', { size: 11, fill: '#c9c9c9', anchor: 'middle' }));

  // Stage with checkerboard + glow.
  parts.push(rect(0, 49, sidebarX, H - 49, { fill: 'url(#checker)' }));
  parts.push(rect(0, 49, sidebarX, H - 49, { fill: 'url(#stage-glow)' }));

  // Preview: the real snapshot, transparent background + highlighted lines.
  const preview = snapshotSvg({
    code: snippetPanel,
    languageId: 'typescript',
    idPrefix: 'preview',
    options: {
      backgroundId: 'aurora',
      transparentBackground: true,
      frame: 'macos',
      title: 'share.ts',
      padding: 30,
      margin: 40,
      showLineNumbers: true,
      highlightedLines: [5, 6],
    },
  });
  const previewWidth = 860;
  const previewFit = nestFitWidth(preview, 0, 0, previewWidth);
  const previewTop = 49 + (H - 49 - previewFit.height) / 2;
  parts.push(
    `<g filter="url(#preview-shadow)">${rect((sidebarX - previewWidth) / 2, previewTop, previewWidth, previewFit.height, { fill: '#1f1f1f', rx: 12 })}</g>`,
  );
  parts.push(nest(preview, (sidebarX - previewWidth) / 2, previewTop, previewWidth, previewFit.height));

  // Sidebar.
  parts.push(rect(sidebarX, 48, W - sidebarX, H - 48, { fill: '#252526' }));
  parts.push(`<line x1="${sidebarX}" y1="48" x2="${sidebarX}" y2="${H}" stroke="#3a3a3a"/>`);

  /* Background panel */
  let y = 62;
  const bgPanelH = 128;
  parts.push(panelFrame(innerX, y, innerW, bgPanelH, 'BACKGROUND'));
  const chipW = (innerW - 24 - 16) / 3;
  const chipY = y + 34;
  const swatches = ['editor', 'aurora', 'sunset', 'ocean', 'grape', 'forest'];
  swatches.forEach((id, index) => {
    const column = index % 3;
    const row = Math.floor(index / 3);
    const preset = background(id);
    parts.push(
      chip(
        innerX + 12 + column * (chipW + 8),
        chipY + row * 30,
        chipW,
        24,
        preset.preset.name,
        { swatch: preset.preset.stops.length > 0 ? `url(#g-${id})` : '#1f1f1f', selected: id === 'aurora' },
      ),
    );
  });
  parts.push(chip(innerX + 12, chipY + 60, 96, 24, 'Custom', { swatch: '#0f2027' }));
  parts.push(text(innerX + 118, chipY + 76, 'Transparent', { size: 10.5, fill: '#9a9a9a' }));
  parts.push(toggle(innerX + 262, chipY + 65, true));

  /* Layout panel */
  y = 200;
  const layoutH = 196;
  parts.push(panelFrame(innerX, y, innerW, layoutH, 'LAYOUT'));
  const halfW = (innerW - 24 - 10) / 2;
  parts.push(selectBox(innerX + 12, y + 42, halfW, 28, 'macOS', 'FRAME'));
  parts.push(selectBox(innerX + 22 + halfW, y + 42, halfW, 28, '1080×1350', 'SIZE'));
  parts.push(selectBox(innerX + 12, y + 100, halfW, 28, '2× PNG', 'EXPORT'));
  parts.push(toggle(innerX + innerW - 38, y + 110, true));
  parts.push(text(innerX + innerW - 46, y + 121, 'Line numbers', { size: 10.5, fill: '#9a9a9a', anchor: 'end' }));
  parts.push(text(innerX + 12, y + 152, 'WINDOW TITLE', { size: 8.5, fill: '#8a8a8a', weight: 700, spacing: 0.6 }));
  parts.push(rect(innerX + 12, y + 160, innerW - 96, 26, { fill: '#1f1f1f', stroke: '#3d3d3d', rx: 6 }));
  parts.push(text(innerX + 22, y + 177, 'share.ts', { size: 11, fill: '#d7d7d7' }));
  parts.push(text(innerX + innerW - 52, y + 177, 'Show', { size: 10.5, fill: '#9a9a9a', anchor: 'end' }));
  parts.push(toggle(innerX + innerW - 38, y + 166, true));

  /* Highlight panel */
  y = 406;
  const highlightH = 106;
  parts.push(panelFrame(innerX, y, innerW, highlightH, 'HIGHLIGHT LINES', true));
  parts.push(rect(innerX + 12, y + 32, innerW - 24, 26, { fill: '#1f1f1f', stroke: '#3d3d3d', rx: 6 }));
  parts.push(text(innerX + 22, y + 49, '5,  6', { size: 11, fill: '#d7d7d7' }));
  for (let line = 1; line <= 12; line += 1) {
    const column = (line - 1) % 8;
    const row = Math.floor((line - 1) / 8);
    const selected = line === 5 || line === 6;
    parts.push(
      rect(innerX + 12 + column * 39, y + 66 + row * 20, 32, 17, {
        fill: selected ? '#4a9eff' : 'none',
        stroke: selected ? 'none' : '#3d3d3d',
        rx: 5,
      }),
      text(innerX + 12 + column * 39 + 16, y + 78 + row * 20, String(line), {
        size: 9.5,
        fill: selected ? '#10243d' : '#9a9a9a',
        weight: selected ? 700 : 400,
        anchor: 'middle',
      }),
    );
  }

  /* Watermark panel */
  y = 522;
  const watermarkH = 84;
  parts.push(panelFrame(innerX, y, innerW, watermarkH, 'WATERMARK', true));
  parts.push(rect(innerX + 12, y + 34, 176, 26, { fill: '#1f1f1f', stroke: '#3d3d3d', rx: 6 }));
  parts.push(text(innerX + 22, y + 51, '@pixelforge-studio', { size: 10.5, fill: '#d7d7d7' }));
  parts.push(selectBox(innerX + 198, y + 34, innerW - 210, 26, 'Bottom right'));

  /* Brand presets panel */
  y = 616;
  const presetsH = 142;
  parts.push(panelFrame(innerX, y, innerW, presetsH, 'BRAND PRESETS', true));
  parts.push(rect(innerX + 12, y + 32, 214, 26, { fill: '#1f1f1f', stroke: '#3d3d3d', rx: 6 }));
  parts.push(text(innerX + 22, y + 49, 'Launch post', { size: 10.5, fill: '#d7d7d7' }));
  parts.push(rect(innerX + 236, y + 32, 80, 26, { fill: 'none', stroke: '#3d3d3d', rx: 6 }));
  parts.push(text(innerX + 276, y + 49, 'Save', { size: 10.5, fill: '#c9c9c9', anchor: 'middle' }));
  parts.push(rect(innerX + 12, y + 66, 214, 26, { fill: '#1f1f1f', stroke: '#3d3d3d', rx: 6 }));
  parts.push(text(innerX + 22, y + 83, 'Launch post  ·  saved', { size: 10.5, fill: '#9a9a9a' }));
  parts.push(rect(innerX + 236, y + 66, 80, 26, { fill: 'none', stroke: '#3d3d3d', rx: 6 }));
  parts.push(text(innerX + 276, y + 83, 'Apply', { size: 10.5, fill: '#c9c9c9', anchor: 'middle' }));
  parts.push(rect(innerX + 12, y + 100, 150, 26, { fill: 'none', stroke: '#3d3d3d', rx: 6 }));
  parts.push(text(innerX + 87, y + 117, 'Copy preset', { size: 10.5, fill: '#c9c9c9', anchor: 'middle' }));
  parts.push(rect(innerX + 170, y + 100, innerW - 182, 26, { fill: 'none', stroke: '#3d3d3d', rx: 6 }));
  parts.push(text(innerX + 170 + (innerW - 182) / 2, y + 117, 'Import', { size: 10.5, fill: '#c9c9c9', anchor: 'middle' }));

  /* Tip panel */
  y = 768;
  const tipH = 62;
  parts.push(panelFrame(innerX, y, innerW, tipH, 'SHORTCUTS'));
  parts.push(text(innerX + 12, y + 38, 'Ctrl+C copies the PNG · Ctrl+S saves it', { size: 10.5, fill: '#b9b9b9' }));
  parts.push(text(innerX + 12, y + 54, 'Zoom with + / − · Fit resets the view', { size: 10.5, fill: '#8f8f8f' }));

  /* Export block */
  const exportY = 858;
  parts.push(`<line x1="${innerX}" y1="${exportY - 14}" x2="${innerX + innerW}" y2="${exportY - 14}" stroke="#3a3a3a"/>`);
  parts.push(rect(innerX, exportY, halfW, 32, { fill: '#0e639c', rx: 6 }));
  parts.push(text(innerX + halfW / 2, exportY + 21, 'Copy PNG', { size: 11.5, fill: '#ffffff', weight: 700, anchor: 'middle' }));
  parts.push(rect(innerX + 10 + halfW, exportY, halfW, 32, { fill: 'rgba(255,255,255,0.06)', stroke: '#3d3d3d', rx: 6 }));
  parts.push(text(innerX + 10 + halfW * 1.5, exportY + 21, 'Save PNG', { size: 11.5, fill: '#d7d7d7', anchor: 'middle' }));

  parts.push(rect(innerX, exportY + 40, halfW, 30, { fill: 'rgba(255,255,255,0.04)', stroke: '#3d3d3d', rx: 6 }));
  parts.push(text(innerX + halfW / 2, exportY + 59, 'SVG', { size: 11, fill: '#c9c9c9', anchor: 'middle' }));
  parts.push(text(innerX + halfW / 2 + 24, exportY + 59, 'PRO', { size: 7, fill: '#ffd166', weight: 700, anchor: 'middle' }));
  parts.push(rect(innerX + 10 + halfW, exportY + 40, halfW, 30, { fill: 'rgba(255,255,255,0.04)', stroke: '#3d3d3d', rx: 6 }));
  parts.push(text(innerX + 10 + halfW * 1.5, exportY + 59, 'PDF', { size: 11, fill: '#c9c9c9', anchor: 'middle' }));
  parts.push(text(innerX + 10 + halfW * 1.5 + 24, exportY + 59, 'PRO', { size: 7, fill: '#ffd166', weight: 700, anchor: 'middle' }));

  parts.push(rect(innerX, exportY + 78, innerW, 30, { fill: 'rgba(255,255,255,0.04)', stroke: '#3d3d3d', rx: 6 }));
  parts.push(text(innerX + innerW / 2 - 14, exportY + 97, 'All sizes', { size: 11, fill: '#c9c9c9', anchor: 'middle' }));
  parts.push(text(innerX + innerW / 2 + 28, exportY + 97, 'PRO', { size: 7, fill: '#ffd166', weight: 700, anchor: 'middle' }));

  parts.push('</svg>');
  return parts.join('');
}

/* ---------- shot 2: hero result ---------- */

function heroShot(): string {
  return snapshotSvg({
    code: snippetHero,
    languageId: 'typescript',
    idPrefix: 'hero',
    options: {
      backgroundId: 'mango',
      frame: 'macos',
      ratio: '1920x1080',
      title: 'share.ts',
      padding: 40,
      margin: 76,
      watermark: {
        text: '@pixelforge-studio',
        position: 'bottom-right' as WatermarkPosition,
        color: '#3a2600',
        fontSize: 15,
        opacity: 0.8,
      },
    },
  });
}

/* ---------- shot 3: exact SNS sizes ---------- */

function sizesShot(): string {
  const W = 1600;
  const H = 940;
  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`);
  parts.push('<defs>');
  ['ocean', 'forest', 'sunset', 'deep-space'].forEach((id) => parts.push(background(id).def));
  parts.push(
    '<filter id="card-shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="12" stdDeviation="16" flood-color="#0b1220" flood-opacity="0.2"/></filter>',
  );
  parts.push('</defs>');
  parts.push(rect(0, 0, W, H, { fill: '#f5f6f8' }));
  parts.push(text(72, 104, 'Every feed size, exactly', { size: 40, fill: '#0f172a', weight: 700 }));
  parts.push(
    text(72, 140, 'The card scales up to fill the frame — 1080×1350, 1080×1080, 1200×630 and 1920×1080.', {
      size: 18,
      fill: '#5a6472',
    }),
  );

  const shelfBottom = 700;
  const cards: {
    code: string;
    backgroundId: string;
    title: string;
    ratio: RenderOptions['ratio'];
    x: number;
    width: number;
    height: number;
    caption: string;
    sub: string;
  }[] = [
    {
      code: snippetPortrait,
      backgroundId: 'ocean',
      title: 'card.ts',
      ratio: '1080x1350',
      x: 72,
      width: 340,
      height: 425,
      caption: '1080 × 1350',
      sub: 'Instagram · LinkedIn 4:5',
    },
    {
      code: snippetSquare,
      backgroundId: 'forest',
      title: 'snap.ts',
      ratio: '1080x1080',
      x: 442,
      width: 310,
      height: 310,
      caption: '1080 × 1080',
      sub: 'Instagram square',
    },
    {
      code: snippetWide,
      backgroundId: 'sunset',
      title: 'share.ts',
      ratio: '1200x630',
      x: 782,
      width: 400,
      height: 210,
      caption: '1200 × 630',
      sub: 'X · Open Graph',
    },
    {
      code: snippetSlide,
      backgroundId: 'deep-space',
      title: 'deck.ts',
      ratio: '1920x1080',
      x: 1212,
      width: 380,
      height: 214,
      caption: '1920 × 1080',
      sub: 'Slides · 16:9',
    },
  ];

  for (const card of cards) {
    const top = shelfBottom - card.height;
    const svg = snapshotSvg({
      code: card.code,
      languageId: 'typescript',
      idPrefix: card.backgroundId,
      options: {
        backgroundId: card.backgroundId,
        frame: 'macos',
        ratio: card.ratio,
        title: card.title,
        padding: 40,
        margin: 56,
        fontSize: 19,
        showLineNumbers: true,
      },
    });
    parts.push(
      `<g filter="url(#card-shadow)">${rect(card.x, top, card.width, card.height, { fill: '#ffffff', rx: 10 })}</g>`,
    );
    parts.push(nest(svg, card.x, top, card.width, card.height));
    parts.push(text(card.x + 2, shelfBottom + 44, card.caption, { size: 19, fill: '#0f172a', weight: 700 }));
    parts.push(text(card.x + 2, shelfBottom + 68, card.sub, { size: 14, fill: '#5a6472' }));
  }

  parts.push(text(72, 890, 'Every size exports as PNG, SVG or PDF · 1× and 2× are free, 3× and 4× are Pro', {
    size: 15,
    fill: '#7b8494',
  }));
  parts.push('</svg>');
  return parts.join('');
}

/* ---------- shot 4: gradient gallery ---------- */

function galleryShot(): string {
  const W = 1600;
  const H = 900;
  const tiles: { id: string; code: string; frame: RenderOptions['frame'] }[] = [
    { id: 'aurora', code: snippetAurora, frame: 'macos' },
    { id: 'sunset', code: snippetSunset, frame: 'minimal' },
    { id: 'ocean', code: snippetOcean, frame: 'macos' },
    { id: 'grape', code: snippetGrape, frame: 'windows' },
    { id: 'forest', code: snippetForest, frame: 'macos' },
    { id: 'ember', code: snippetEmber, frame: 'minimal' },
  ];
  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`);
  parts.push('<defs>');
  tiles.forEach((tile) => parts.push(background(tile.id).def));
  parts.push(
    '<filter id="tile-shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="12" stdDeviation="16" flood-color="#000000" flood-opacity="0.35"/></filter>',
  );
  parts.push('</defs>');
  parts.push(rect(0, 0, W, H, { fill: '#0e1116' }));
  parts.push(text(72, 102, 'Gradients that make code look deliberate', { size: 36, fill: '#f5f7fa', weight: 700 }));
  parts.push(
    text(72, 136, 'Six of the sixteen Pro backgrounds — every tile below is a real snapshot, not a mockup.', {
      size: 17,
      fill: '#9aa4b2',
    }),
  );

  const tileW = 460;
  const tileH = 241;
  tiles.forEach((tile, index) => {
    const column = index % 3;
    const row = Math.floor(index / 3);
    const x = 72 + column * (tileW + 40);
    const y = 186 + row * 300;
    const preset = BACKGROUNDS.find((entry) => entry.id === tile.id)!;
    const svg = snapshotSvg({
      code: tile.code,
      languageId: 'typescript',
      idPrefix: `g${index}`,
      options: {
        backgroundId: tile.id,
        frame: tile.frame,
        ratio: '1200x630',
        title: 'snap.ts',
        padding: 32,
        margin: 34,
        fontSize: 15,
      },
    });
    parts.push(`<g filter="url(#tile-shadow)">${rect(x, y, tileW, tileH, { fill: '#101418', rx: 10 })}</g>`);
    parts.push(nest(svg, x, y, tileW, tileH));
    parts.push(text(x + 2, y + tileH + 34, preset.name, { size: 18, fill: '#e8edf5', weight: 700 }));
    parts.push(text(x + 2, y + tileH + 57, 'Gradient background', { size: 13, fill: '#8b95a5' }));
  });

  parts.push(
    text(72, 862, '16 gradients · 5 window frames · exact SNS sizes · line highlight · brand presets', {
      size: 15,
      fill: '#7c8798',
    }),
  );
  parts.push('</svg>');
  return parts.join('');
}

/* ---------- shot 5: transparent + custom background ---------- */

function transparentShot(): string {
  const W = 1600;
  const H = 840;
  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`);
  parts.push('<defs>');
  parts.push(
    '<pattern id="alpha" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="#e9edf2"/><rect width="12" height="12" fill="#dbe0e7"/><rect x="12" y="12" width="12" height="12" fill="#dbe0e7"/></pattern>',
  );
  parts.push(
    '<filter id="float" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="14" stdDeviation="18" flood-color="#0b1220" flood-opacity="0.22"/></filter>',
  );
  parts.push('</defs>');
  parts.push(rect(0, 0, W, H, { fill: '#f5f6f8' }));
  parts.push(text(72, 100, 'Drop it straight onto a slide', { size: 38, fill: '#0f172a', weight: 700 }));
  parts.push(
    text(72, 136, 'Transparent PNG, any hex background colour, watermark included — light or dark decks both work.', {
      size: 17,
      fill: '#5a6472',
    }),
  );

  const bottom = 640;

  // Transparent card on a checkerboard.
  parts.push(rect(72, 180, 700, bottom - 180, { fill: 'url(#alpha)', rx: 12 }));
  const transparentCard = snapshotSvg({
    code: snippetSquare,
    languageId: 'typescript',
    idPrefix: 'transparent',
    options: {
      transparentBackground: true,
      frame: 'macos',
      title: 'card.ts',
      ratio: '1080x1080',
      padding: 36,
      margin: 24,
      fontSize: 15,
    },
  });
  const transparentWidth = 430;
  const transparentFit = nestFitWidth(transparentCard, 0, 0, transparentWidth);
  parts.push(
    nest(
      transparentCard,
      72 + (700 - transparentWidth) / 2,
      180 + (bottom - 180 - transparentFit.height) / 2,
      transparentWidth,
      transparentFit.height,
    ),
  );

  // Custom solid background card.
  const solidCard = snapshotSvg({
    code: snippetSquare,
    languageId: 'typescript',
    idPrefix: 'solid',
    options: {
      customBackground: '#fde68a',
      frame: 'windows',
      title: 'snap.ts',
      ratio: '1200x630',
      padding: 40,
      margin: 56,
      fontSize: 15,
      watermark: {
        text: '@pixelforge-studio',
        position: 'bottom-right' as WatermarkPosition,
        color: '#4a3208',
        fontSize: 12,
        opacity: 0.75,
      },
    },
  });
  const solidWidth = 700;
  const solidFit = nestFitWidth(solidCard, 0, 0, solidWidth);
  const solidTop = 180 + (bottom - 180 - solidFit.height) / 2;
  parts.push(`<g filter="url(#float)">${rect(800, solidTop, solidWidth, solidFit.height, { fill: '#ffffff', rx: 10 })}</g>`);
  parts.push(nest(solidCard, 800, solidTop, solidWidth, solidFit.height));

  parts.push(text(72, bottom + 44, 'Transparent PNG', { size: 19, fill: '#0f172a', weight: 700 }));
  parts.push(text(72, bottom + 68, 'Real alpha channel — paste it on any colour.', { size: 14, fill: '#5a6472' }));
  parts.push(text(800, bottom + 44, 'Any hex colour', { size: 19, fill: '#0f172a', weight: 700 }));
  parts.push(text(800, bottom + 68, 'Match your brand, your deck, or your docs.', { size: 14, fill: '#5a6472' }));

  parts.push(text(72, 790, 'Both export as PNG (1×-4×), SVG or PDF · line highlight and brand presets included with Pro', {
    size: 15,
    fill: '#7b8494',
  }));
  parts.push('</svg>');
  return parts.join('');
}

/* ---------- icon ---------- */

function iconAsset(): void {
  const iconSvg = fs.readFileSync(path.join(root, 'media', 'icon.svg'), 'utf8');
  renderPng(iconSvg, 128, path.join(root, 'icon.png'));
}

function main(): void {
  const out = path.join(root, 'media', 'screenshots');
  fs.mkdirSync(out, { recursive: true });

  iconAsset();

  renderPng(panelShot(), 1600, path.join(out, 'studio-panel.png'));
  renderPng(heroShot(), 1920, path.join(out, 'studio-hero.png'));
  renderPng(sizesShot(), 1600, path.join(out, 'studio-sizes.png'));
  renderPng(galleryShot(), 1600, path.join(out, 'studio-gradients.png'));
  renderPng(transparentShot(), 1600, path.join(out, 'studio-transparent.png'));

  // The 0.1.0 shots are replaced by the new set.
  for (const stale of ['studio-editor.png', 'studio-aurora-macos.png', 'studio-sunset-windows.png']) {
    const file = path.join(out, stale);
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
}

main();
