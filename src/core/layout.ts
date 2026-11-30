/**
 * Geometry for a captured snippet.
 *
 * Layout is intentionally pure: it takes a measure function (real text metrics
 * come from the webview's canvas) so the exact same code can be unit tested in
 * Node with a fixed-width measure.
 */

import {
  FrameStyle,
  findBackground,
  findFrame,
  findRatio,
  GradientStop,
  normalizeHexColor,
  RenderOptions,
  resolveBackgroundStops,
  SnapDocument,
  WatermarkOptions,
} from './model';

export interface RenderTheme {
  background: string;
  foreground: string;
  lineNumber: string;
  border: string;
  titleBar: string;
  shadow: string;
  /** Editor line highlight colour; derived from the background when absent. */
  lineHighlight?: string;
}

export interface MeasureContext {
  /** Width of `text` in CSS pixels for the given style. */
  measure: (text: string, style: { bold?: boolean; italic?: boolean }) => number;
  /** Distance from the top of the em box to the baseline. */
  ascent: number;
}

export interface LayoutRun {
  text: string;
  x: number;
  width: number;
  color: string;
  bold: boolean;
  italic: boolean;
}

export interface LayoutLine {
  top: number;
  baseline: number;
  number: string | null;
  numberX: number;
  runs: LayoutRun[];
  /** This line is in the highlighted set. */
  highlighted: boolean;
  /** Another line is highlighted and this one is pushed back. */
  dimmed: boolean;
}

export interface LayoutWindow {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  borderWidth: number;
  chromeHeight: number;
}

export interface LayoutWatermark {
  text: string;
  x: number;
  y: number;
  anchor: 'start' | 'middle' | 'end';
  fontSize: number;
  color: string;
  opacity: number;
}

export interface LayoutBackground {
  kind: 'gradient' | 'solid' | 'transparent';
  angle: number;
  stops: GradientStop[];
  /** Present for solid backgrounds. */
  color?: string;
}

export interface LayoutHighlight {
  /** Band colour drawn behind highlighted lines. */
  color: string;
  /** Opacity applied to the lines that are not highlighted. */
  dimOpacity: number;
}

export interface Layout {
  canvasWidth: number;
  canvasHeight: number;
  window: LayoutWindow;
  codeX: number;
  codeTop: number;
  codeWidth: number;
  codeHeight: number;
  gutterWidth: number;
  padding: number;
  margin: number;
  fontSize: number;
  lineHeight: number;
  fontFamily: string;
  lines: LayoutLine[];
  background: LayoutBackground;
  theme: RenderTheme;
  frame: FrameStyle;
  title: string;
  shadow: boolean;
  watermark: LayoutWatermark | null;
  highlight: LayoutHighlight | null;
}

const WATERMARK_OFFSET = 24;
const GUTTER_GAP = 16;
const HIGHLIGHT_DIM_OPACITY = 0.32;

export function watermarkGeometry(
  watermark: WatermarkOptions | null,
  canvasWidth: number,
  canvasHeight: number,
): LayoutWatermark | null {
  if (!watermark || watermark.text.trim().length === 0) {
    return null;
  }
  const [vertical, horizontal] = watermark.position.split('-') as [string, string];
  const y =
    vertical === 'top'
      ? WATERMARK_OFFSET + watermark.fontSize * 0.8
      : canvasHeight - WATERMARK_OFFSET - watermark.fontSize * 0.2;
  const x =
    horizontal === 'left'
      ? WATERMARK_OFFSET
      : horizontal === 'center'
        ? canvasWidth / 2
        : canvasWidth - WATERMARK_OFFSET;
  return {
    text: watermark.text,
    x,
    y,
    anchor: horizontal === 'left' ? 'start' : horizontal === 'center' ? 'middle' : 'end',
    fontSize: watermark.fontSize,
    color: watermark.color,
    opacity: watermark.opacity,
  };
}

/** Parse #rgb / #rrggbb into [r, g, b] or null. */
function rgbOf(color: string): [number, number, number] | null {
  const hex = normalizeHexColor(color);
  if (!hex) return null;
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

/** Perceived brightness of a theme background, 0 (black) to 1 (white). */
function brightnessOf(color: string): number {
  const rgb = rgbOf(color);
  if (!rgb) return 0;
  const [r, g, b] = rgb;
  return (r * 299 + g * 587 + b * 114) / 255000;
}

/** Highlight band colour that stays visible on dark and light themes. */
export function highlightBandColor(theme: RenderTheme): string {
  if (theme.lineHighlight && theme.lineHighlight.trim().length > 0) {
    return theme.lineHighlight;
  }
  return brightnessOf(theme.background) > 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.09)';
}

function resolveLayoutBackground(options: RenderOptions, theme: RenderTheme): LayoutBackground {
  if (options.transparentBackground) {
    return { kind: 'transparent', angle: 0, stops: [] };
  }
  const custom = normalizeHexColor(options.customBackground);
  if (custom) {
    return {
      kind: 'solid',
      angle: 0,
      color: custom,
      stops: [
        { offset: 0, color: custom },
        { offset: 1, color: custom },
      ],
    };
  }
  const preset = findBackground(options.backgroundId);
  return {
    kind: 'gradient',
    angle: preset.angle,
    stops: resolveBackgroundStops(preset, theme.background),
  };
}

/** Lay out at the natural content size (optionally forced to an aspect ratio). */
function layoutBase(
  doc: SnapDocument,
  options: RenderOptions,
  theme: RenderTheme,
  metrics: MeasureContext,
): Layout {
  const lines = doc.lines.length > 0 ? doc.lines : [{ number: 1, tokens: [] }];
  const framePreset = findFrame(options.frame);
  const fontSize = options.fontSize;
  const lineHeight = options.lineHeight;
  const padding = options.padding;

  const highlightSet = new Set(
    (options.highlightedLines ?? []).filter((line) => Number.isFinite(line)),
  );
  const hasHighlight = highlightSet.size > 0;

  const numberLabels = options.showLineNumbers ? lines.map((line) => String(line.number)) : [];
  const numberWidth = numberLabels.reduce(
    (max, label) => Math.max(max, metrics.measure(label, {})),
    0,
  );
  const gutterWidth = options.showLineNumbers ? numberWidth + GUTTER_GAP : 0;

  // Measure every run and find the widest line.
  const measured: { width: number; runs: { text: string; width: number; color: string; bold: boolean; italic: boolean }[] }[] =
    lines.map((line) => {
      let width = 0;
      const runs = line.tokens.map((token) => {
        const tokenWidth = metrics.measure(token.text, { bold: token.bold, italic: token.italic });
        width += tokenWidth;
        return {
          text: token.text,
          width: tokenWidth,
          color: token.color ?? theme.foreground,
          bold: token.bold === true,
          italic: token.italic === true,
        };
      });
      return { width, runs };
    });

  const codeWidth = measured.reduce((max, line) => Math.max(max, line.width), 0);
  const contentWidth = padding * 2 + gutterWidth + codeWidth;
  const contentHeight = padding * 2 + lineHeight * lines.length;

  const windowWidth = contentWidth + framePreset.borderWidth * 2;
  const windowHeight = contentHeight + framePreset.chromeHeight + framePreset.borderWidth * 2;

  const margin = Math.max(0, options.margin);
  let canvasWidth = windowWidth + margin * 2;
  let canvasHeight = windowHeight + margin * 2;

  const ratio = findRatio(options.ratio);
  if (ratio.value && !ratio.width) {
    if (canvasWidth / canvasHeight < ratio.value) {
      canvasWidth = canvasHeight * ratio.value;
    } else {
      canvasHeight = canvasWidth / ratio.value;
    }
  }
  canvasWidth = Math.ceil(canvasWidth);
  canvasHeight = Math.ceil(canvasHeight);

  const windowX = (canvasWidth - windowWidth) / 2;
  const windowY = (canvasHeight - windowHeight) / 2;

  const codeX = windowX + framePreset.borderWidth + padding + gutterWidth;
  const codeTop = windowY + framePreset.chromeHeight + framePreset.borderWidth + padding;

  const layoutLines: LayoutLine[] = lines.map((line, index) => {
    const top = codeTop + index * lineHeight;
    let x = codeX;
    const runs: LayoutRun[] = measured[index].runs.map((run) => {
      const placed: LayoutRun = {
        text: run.text,
        x: round2(x),
        width: round2(run.width),
        color: run.color,
        bold: run.bold,
        italic: run.italic,
      };
      x += run.width;
      return placed;
    });
    const highlighted = highlightSet.has(line.number);
    return {
      top: round2(top),
      baseline: round2(top + (lineHeight - fontSize) / 2 + metrics.ascent),
      number: options.showLineNumbers ? String(line.number) : null,
      numberX: round2(codeX - GUTTER_GAP),
      runs,
      highlighted,
      dimmed: hasHighlight && !highlighted,
    };
  });

  const background = resolveLayoutBackground(options, theme);
  const watermark = watermarkGeometry(options.watermark, canvasWidth, canvasHeight);

  return {
    canvasWidth,
    canvasHeight,
    window: {
      x: round2(windowX),
      y: round2(windowY),
      width: round2(windowWidth),
      height: round2(windowHeight),
      radius: framePreset.radius,
      borderWidth: framePreset.borderWidth,
      chromeHeight: framePreset.chromeHeight,
    },
    codeX: round2(codeX),
    codeTop: round2(codeTop),
    codeWidth: round2(codeWidth),
    codeHeight: round2(codeHeightOrZero(contentHeight, padding)),
    gutterWidth: round2(gutterWidth),
    padding,
    margin,
    fontSize,
    lineHeight,
    fontFamily: options.fontFamily,
    lines: layoutLines,
    background,
    theme,
    frame: options.frame,
    title: options.showTitle === false ? '' : options.title,
    shadow: options.shadow,
    watermark,
    highlight: hasHighlight
      ? { color: highlightBandColor(theme), dimOpacity: HIGHLIGHT_DIM_OPACITY }
      : null,
  };
}

/**
 * Scale a natural-size layout so it sits balanced inside an exact canvas.
 * Everything (font, padding, chrome, watermark) grows or shrinks together, so
 * a 1080×1350 post does not end up with a tiny card floating in empty space.
 */
function fitToCanvas(base: Layout, options: RenderOptions, width: number, height: number): Layout {
  const scale = clamp(Math.min(width / base.canvasWidth, height / base.canvasHeight), 0.15, 3);
  const scaled = (value: number): number => round2(value * scale);
  const offsetX = (width - base.canvasWidth * scale) / 2;
  const offsetY = (height - base.canvasHeight * scale) / 2;

  const watermarkOptions = options.watermark
    ? { ...options.watermark, fontSize: round2(options.watermark.fontSize * scale) }
    : null;

  return {
    ...base,
    canvasWidth: width,
    canvasHeight: height,
    window: {
      ...base.window,
      x: round2(base.window.x * scale + offsetX),
      y: round2(base.window.y * scale + offsetY),
      width: scaled(base.window.width),
      height: scaled(base.window.height),
      radius: scaled(base.window.radius),
      chromeHeight: scaled(base.window.chromeHeight),
    },
    codeX: round2(base.codeX * scale + offsetX),
    codeTop: round2(base.codeTop * scale + offsetY),
    codeWidth: scaled(base.codeWidth),
    codeHeight: scaled(base.codeHeight),
    gutterWidth: scaled(base.gutterWidth),
    padding: scaled(base.padding),
    margin: scaled(base.margin),
    fontSize: scaled(base.fontSize),
    lineHeight: scaled(base.lineHeight),
    lines: base.lines.map((line) => ({
      ...line,
      top: round2(line.top * scale + offsetY),
      baseline: round2(line.baseline * scale + offsetY),
      numberX: round2(line.numberX * scale + offsetX),
      runs: line.runs.map((run) => ({
        ...run,
        x: round2(run.x * scale + offsetX),
        width: scaled(run.width),
      })),
    })),
    watermark: watermarkGeometry(watermarkOptions, width, height),
  };
}

export function layoutDocument(
  doc: SnapDocument,
  options: RenderOptions,
  theme: RenderTheme,
  metrics: MeasureContext,
): Layout {
  const base = layoutBase(doc, options, theme, metrics);
  const preset = findRatio(options.ratio);
  if (preset.width && preset.height) {
    return fitToCanvas(base, options, preset.width, preset.height);
  }
  return base;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function codeHeightOrZero(contentHeight: number, padding: number): number {
  return Math.max(0, contentHeight - padding * 2);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Gradient vector for an SVG linearGradient, from a CSS-like angle. */
export function gradientVector(angleDegrees: number): { x1: number; y1: number; x2: number; y2: number } {
  const radians = ((angleDegrees - 90) * Math.PI) / 180;
  const dx = Math.cos(radians);
  const dy = Math.sin(radians);
  return {
    x1: round4(0.5 - dx / 2),
    y1: round4(0.5 - dy / 2),
    x2: round4(0.5 + dx / 2),
    y2: round4(0.5 + dy / 2),
  };
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/** Convert a CSS colour to something SVG-friendly, keeping rgba() as is. */
export function svgColor(color: string): string {
  return color.trim();
}
