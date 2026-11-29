/**
 * Generates the marketplace icon (128×128 PNG) and the README screenshots by
 * running the real render pipeline (tokenizer → theme → layout → SVG → PNG).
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
import { RenderOptions, WatermarkPosition } from '../src/core/model';

const root = path.resolve(__dirname, '..');
const fixtureTheme = path.join(root, 'test', 'fixtures', 'dark_modern.json');
const fontFamily = 'Liberation Mono';
const charWidthRatio = 0.6;

function renderPng(svg: string, width: number, outputPath: string): void {
  const renderer = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    font: {
      loadSystemFonts: false,
      defaultFontFamily: 'Liberation Mono',
      fontFiles: [
        '/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf',
        '/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf',
        '/usr/share/fonts/truetype/liberation/LiberationMono-Italic.ttf',
        '/usr/share/fonts/truetype/liberation/LiberationMono-BoldItalic.ttf',
      ],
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

function documentFrom(code: string, languageId: string, theme = themeData(), firstLine = 1) {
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

function renderSnippet(
  code: string,
  languageId: string,
  options: Partial<RenderOptions>,
  fileName: string,
  width: number,
): void {
  const theme = themeData();
  const doc = documentFrom(code, languageId, theme);
  const renderTheme: RenderTheme = {
    background: (theme.colors['editor.background'] as string) ?? '#1F1F1F',
    foreground: (theme.colors['editor.foreground'] as string) ?? '#CCCCCC',
    lineNumber: (theme.colors['editorLineNumber.foreground'] as string) ?? '#6E7681',
    border: 'rgba(255,255,255,0.10)',
    titleBar: (theme.colors['editorGroupHeader.tabsBackground'] as string) ?? '#181818',
    shadow: 'rgba(0,0,0,0.45)',
  };
  const fullOptions: RenderOptions = {
    fontFamily,
    fontSize: 14,
    lineHeight: 21,
    padding: 32,
    margin: 48,
    showLineNumbers: true,
    backgroundId: 'editor',
    frame: 'basic',
    ratio: 'auto',
    title: fileName,
    shadow: true,
    watermark: null,
    ...options,
  };
  const layout = layoutDocument(doc, fullOptions, renderTheme, metrics(fullOptions.fontSize));
  const svg = renderSvg(layout);
  renderPng(svg, width, path.join(root, 'media', 'screenshots', `${fileName}.png`));
}

const typescript = `
type Plan = 'free' | 'pro';

export interface SnapResult {
  width: number;
  height: number;
  bytes: Uint8Array;
}

/** Capture the current selection as a shareable image. */
export async function capture(plan: Plan, scale = 2): Promise<SnapResult> {
  const layout = layoutDocument(selection, { scale });
  const svg = renderSvg(layout);
  const bytes = await rasterize(svg, Math.min(scale, plan === 'pro' ? 4 : 1));

  return { width: layout.width, height: layout.height, bytes };
}
`;

const python = `
from dataclasses import dataclass

@dataclass
class Snapshot:
    width: int
    height: int


def render(rows: list[str], theme: dict[str, str]) -> Snapshot:
    """Turn a block of code into an image."""
    lines = [row.rstrip() for row in rows if row.strip()]
    height = len(lines) * theme["line_height"]
    return Snapshot(width=theme["width"], height=height)
`;

const react = `
export function PricingCard({ plan, price }: PricingCardProps) {
  const [busy, setBusy] = useState(false);

  return (
    <section className="card">
      <h2>{plan}</h2>
      <p className="price">${'${price}'}</p>
      <button disabled={busy} onClick={() => setBusy(true)}>
        Upgrade
      </button>
    </section>
  );
}
`;

function main(): void {
  fs.mkdirSync(path.join(root, 'media', 'screenshots'), { recursive: true });

  // Marketplace icon.
  const iconSvg = fs.readFileSync(path.join(root, 'media', 'icon.svg'), 'utf8');
  renderPng(iconSvg, 128, path.join(root, 'icon.png'));

  renderSnippet(
    typescript,
    'typescript',
    { backgroundId: 'editor', frame: 'basic', showLineNumbers: true },
    'studio-editor',
    1400,
  );

  renderSnippet(
    python,
    'python',
    {
      backgroundId: 'aurora',
      frame: 'macos',
      ratio: '16:9',
      title: 'snapshot.py',
      watermark: {
        text: '@pixelforge-studio',
        position: 'bottom-right' as WatermarkPosition,
        color: '#ffffff',
        fontSize: 13,
        opacity: 0.6,
      },
    },
    'studio-aurora-macos',
    1600,
  );

  renderSnippet(
    react,
    'typescriptreact',
    {
      backgroundId: 'sunset',
      frame: 'windows',
      ratio: '4:5',
      title: 'PricingCard.tsx',
      padding: 36,
      margin: 56,
      watermark: {
        text: '@pixelforge-studio',
        position: 'bottom-left' as WatermarkPosition,
        color: '#ffffff',
        fontSize: 13,
        opacity: 0.6,
      },
    },
    'studio-sunset-windows',
    1200,
  );
}

main();
