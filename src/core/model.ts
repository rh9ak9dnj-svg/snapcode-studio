/**
 * Shared data model for SnapCode Studio.
 *
 * Everything in `core/` is free of `vscode` imports so it can be unit tested in
 * plain Node and reused inside the webview.
 */

export type FrameStyle = 'basic' | 'macos' | 'windows' | 'minimal' | 'none';

export type WatermarkPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type RatioId =
  | 'auto'
  | '16:9'
  | '4:5'
  | '1:1'
  | '1080x1350'
  | '1080x1080'
  | '1200x630'
  | '1920x1080';

export interface SnapToken {
  /** Token text, already whitespace-expanded (tabs become spaces). */
  text: string;
  /** TextMate-like scope stack used to look up the theme colour. */
  scope: string[];
  /** Resolved foreground colour, when the theme defines one. */
  color?: string;
  bold?: boolean;
  italic?: boolean;
}

export interface SnapLine {
  /** 1-based line number in the original document. */
  number: number;
  tokens: SnapToken[];
}

export interface SnapDocument {
  languageId: string;
  languageName: string;
  lines: SnapLine[];
}

export interface WatermarkOptions {
  text: string;
  position: WatermarkPosition;
  color: string;
  fontSize: number;
  opacity: number;
}

export interface RenderOptions {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  padding: number;
  margin: number;
  showLineNumbers: boolean;
  backgroundId: string;
  /** Solid background colour (#rrggbb); wins over backgroundId when set. */
  customBackground: string | null;
  /** Export without a background (real alpha in PNG/SVG). */
  transparentBackground: boolean;
  frame: FrameStyle;
  ratio: RatioId;
  title: string;
  /** Hide the window title bar caption while keeping the frame. */
  showTitle: boolean;
  /** Document line numbers to spotlight; empty = no highlight. */
  highlightedLines: number[];
  shadow: boolean;
  watermark: WatermarkOptions | null;
}

export interface GradientStop {
  offset: number;
  color: string;
}

export interface BackgroundPreset {
  id: string;
  name: string;
  pro: boolean;
  /** CSS-like angle in degrees: 0 = to top, 90 = to right. */
  angle: number;
  /** Stops are resolved at render time for the "editor" preset. */
  stops: GradientStop[];
}

const editorBackground: BackgroundPreset = {
  id: 'editor',
  name: 'Editor',
  pro: false,
  angle: 135,
  stops: [],
};

export const BACKGROUNDS: BackgroundPreset[] = [
  editorBackground,
  {
    id: 'aurora',
    name: 'Aurora',
    pro: true,
    angle: 135,
    stops: [
      { offset: 0, color: '#0f2027' },
      { offset: 0.5, color: '#203a43' },
      { offset: 1, color: '#2c5364' },
    ],
  },
  {
    id: 'sunset',
    name: 'Sunset',
    pro: true,
    angle: 120,
    stops: [
      { offset: 0, color: '#ff512f' },
      { offset: 1, color: '#dd2476' },
    ],
  },
  {
    id: 'ocean',
    name: 'Ocean',
    pro: true,
    angle: 160,
    stops: [
      { offset: 0, color: '#2193b0' },
      { offset: 1, color: '#6dd5ed' },
    ],
  },
  {
    id: 'grape',
    name: 'Grape',
    pro: true,
    angle: 140,
    stops: [
      { offset: 0, color: '#654ea3' },
      { offset: 1, color: '#eaafc8' },
    ],
  },
  {
    id: 'forest',
    name: 'Forest',
    pro: true,
    angle: 130,
    stops: [
      { offset: 0, color: '#134e5e' },
      { offset: 1, color: '#71b280' },
    ],
  },
  {
    id: 'ember',
    name: 'Ember',
    pro: true,
    angle: 115,
    stops: [
      { offset: 0, color: '#f12711' },
      { offset: 1, color: '#f5af19' },
    ],
  },
  {
    id: 'ice',
    name: 'Ice',
    pro: true,
    angle: 150,
    stops: [
      { offset: 0, color: '#83a4d4' },
      { offset: 1, color: '#b6fbff' },
    ],
  },
  {
    id: 'coffee',
    name: 'Coffee',
    pro: true,
    angle: 135,
    stops: [
      { offset: 0, color: '#3e5151' },
      { offset: 1, color: '#decba4' },
    ],
  },
  {
    id: 'cherry',
    name: 'Cherry',
    pro: true,
    angle: 125,
    stops: [
      { offset: 0, color: '#eb3349' },
      { offset: 1, color: '#f45c43' },
    ],
  },
  {
    id: 'sky',
    name: 'Sky',
    pro: true,
    angle: 155,
    stops: [
      { offset: 0, color: '#56ccf2' },
      { offset: 1, color: '#2f80ed' },
    ],
  },
  {
    id: 'mint',
    name: 'Mint',
    pro: true,
    angle: 140,
    stops: [
      { offset: 0, color: '#00b09b' },
      { offset: 1, color: '#96c93d' },
    ],
  },
  {
    id: 'lavender',
    name: 'Lavender',
    pro: true,
    angle: 120,
    stops: [
      { offset: 0, color: '#c471f5' },
      { offset: 1, color: '#fa71cd' },
    ],
  },
  {
    id: 'slate',
    name: 'Slate',
    pro: true,
    angle: 135,
    stops: [
      { offset: 0, color: '#232526' },
      { offset: 1, color: '#414345' },
    ],
  },
  {
    id: 'candy',
    name: 'Candy',
    pro: true,
    angle: 130,
    stops: [
      { offset: 0, color: '#f093fb' },
      { offset: 1, color: '#f5576c' },
    ],
  },
  {
    id: 'deep-space',
    name: 'Deep Space',
    pro: true,
    angle: 160,
    stops: [
      { offset: 0, color: '#000428' },
      { offset: 1, color: '#004e92' },
    ],
  },
  {
    id: 'mango',
    name: 'Mango',
    pro: true,
    angle: 110,
    stops: [
      { offset: 0, color: '#f7971e' },
      { offset: 1, color: '#ffd200' },
    ],
  },
];

export function findBackground(id: string): BackgroundPreset {
  return BACKGROUNDS.find((b) => b.id === id) ?? editorBackground;
}

export function resolveBackgroundStops(
  preset: BackgroundPreset,
  editorBackgroundColor: string,
): GradientStop[] {
  if (preset.stops.length === 0) {
    return [
      { offset: 0, color: editorBackgroundColor },
      { offset: 1, color: editorBackgroundColor },
    ];
  }
  return preset.stops;
}

export interface FramePreset {
  id: FrameStyle;
  name: string;
  pro: boolean;
  /** Title bar height in CSS px (0 = no title bar). */
  chromeHeight: number;
  radius: number;
  borderWidth: number;
}

export const FRAMES: FramePreset[] = [
  { id: 'basic', name: 'Basic', pro: false, chromeHeight: 0, radius: 10, borderWidth: 1 },
  { id: 'macos', name: 'macOS', pro: true, chromeHeight: 38, radius: 12, borderWidth: 1 },
  { id: 'windows', name: 'Windows', pro: true, chromeHeight: 34, radius: 8, borderWidth: 1 },
  { id: 'minimal', name: 'Minimal', pro: true, chromeHeight: 0, radius: 8, borderWidth: 1 },
  { id: 'none', name: 'No frame', pro: true, chromeHeight: 0, radius: 0, borderWidth: 0 },
];

export function findFrame(style: FrameStyle): FramePreset {
  return FRAMES.find((f) => f.id === style) ?? FRAMES[0];
}

export interface RatioPreset {
  id: RatioId;
  name: string;
  pro: boolean;
  /** width / height, null for "fit the content". */
  value: number | null;
  /** Exact export pixel size. When set, the card is scaled to sit balanced. */
  width?: number;
  height?: number;
}

export const RATIOS: RatioPreset[] = [
  { id: 'auto', name: 'Auto (fit content)', pro: false, value: null },
  { id: '16:9', name: '16:9 (auto size)', pro: true, value: 16 / 9 },
  { id: '4:5', name: '4:5 (auto size)', pro: true, value: 4 / 5 },
  { id: '1:1', name: '1:1 (auto size)', pro: true, value: 1 },
  {
    id: '1080x1350',
    name: '1080×1350 · IG / LinkedIn 4:5',
    pro: true,
    value: 1080 / 1350,
    width: 1080,
    height: 1350,
  },
  {
    id: '1080x1080',
    name: '1080×1080 · IG square',
    pro: true,
    value: 1,
    width: 1080,
    height: 1080,
  },
  {
    id: '1200x630',
    name: '1200×630 · X / Open Graph',
    pro: true,
    value: 1200 / 630,
    width: 1200,
    height: 630,
  },
  {
    id: '1920x1080',
    name: '1920×1080 · Slides 16:9',
    pro: true,
    value: 1920 / 1080,
    width: 1920,
    height: 1080,
  },
];

export function findRatio(id: string): RatioPreset {
  return RATIOS.find((r) => r.id === id) ?? RATIOS[0];
}

export const WATERMARK_POSITIONS: { id: WatermarkPosition; name: string }[] = [
  { id: 'top-left', name: 'Top left' },
  { id: 'top-center', name: 'Top center' },
  { id: 'top-right', name: 'Top right' },
  { id: 'bottom-left', name: 'Bottom left' },
  { id: 'bottom-center', name: 'Bottom center' },
  { id: 'bottom-right', name: 'Bottom right' },
];

/** Export scales offered in the studio, per plan. */
export const FREE_SCALES = [1, 2];
export const FREE_MAX_SCALE = 2;
export const PRO_SCALES = [1, 2, 3, 4];

export interface Plan {
  pro: boolean;
}

export function isProBackground(id: string): boolean {
  return findBackground(id).pro;
}

export function isProFrame(style: FrameStyle): boolean {
  return findFrame(style).pro;
}

export function isProRatio(id: string): boolean {
  return findRatio(id).pro;
}

/** Normalise user input such as "f93" or "#FF9933" to "#rrggbb". */
export function normalizeHexColor(input: string | null | undefined): string | null {
  if (!input) return null;
  const value = input.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(value)) {
    return `#${value
      .split('')
      .map((char) => char + char)
      .join('')}`.toLowerCase();
  }
  if (/^[0-9a-f]{6}$/i.test(value)) {
    return `#${value}`.toLowerCase();
  }
  return null;
}

/**
 * True when the current look needs Pro. Used by the studio to show the live
 * preview with the export locked instead of blocking the control outright.
 */
export function usesProStyle(options: RenderOptions): boolean {
  return Boolean(
    isProBackground(options.backgroundId) ||
      isProFrame(options.frame) ||
      isProRatio(options.ratio) ||
      options.transparentBackground ||
      normalizeHexColor(options.customBackground) ||
      options.highlightedLines.length > 0 ||
      (options.watermark && options.watermark.text.trim().length > 0),
  );
}

/** Parse "1, 3-5, 9" into sorted, unique line numbers. */
export function parseLineSelection(input: string, min = 1, max = Number.MAX_SAFE_INTEGER): number[] {
  const found = new Set<number>();
  for (const piece of input.split(/[,\s]+/)) {
    if (!piece) continue;
    const range = /^(\d+)\s*[-–:]\s*(\d+)$/.exec(piece);
    if (range) {
      const start = Number.parseInt(range[1], 10);
      const end = Number.parseInt(range[2], 10);
      for (let line = Math.min(start, end); line <= Math.max(start, end); line += 1) {
        if (line >= min && line <= max) found.add(line);
      }
      continue;
    }
    const value = Number.parseInt(piece, 10);
    if (Number.isFinite(value) && value >= min && value <= max) found.add(value);
  }
  return [...found].sort((a, b) => a - b);
}

export const DEFAULT_OPTIONS: RenderOptions = {
  fontFamily: "'JetBrains Mono', 'Fira Code', Menlo, Monaco, 'Courier New', monospace",
  fontSize: 14,
  lineHeight: 21,
  padding: 40,
  margin: 48,
  showLineNumbers: true,
  backgroundId: 'editor',
  customBackground: null,
  transparentBackground: false,
  frame: 'basic',
  ratio: 'auto',
  title: 'snapcode.ts',
  showTitle: true,
  highlightedLines: [],
  shadow: true,
  watermark: null,
};
