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
  background: { angle: number; stops: GradientStop[] };
  theme: RenderTheme;
  frame: FrameStyle;
  title: string;
  shadow: boolean;
  watermark: LayoutWatermark | null;
}

const WATERMARK_OFFSET = 24;
const GUTTER_GAP = 16;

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

export function layoutDocument(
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
  if (ratio.value) {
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
    return {
      top: round2(top),
      baseline: round2(top + (lineHeight - fontSize) / 2 + metrics.ascent),
      number: options.showLineNumbers ? String(line.number) : null,
      numberX: round2(codeX - GUTTER_GAP),
      runs,
    };
  });

  const background = findBackground(options.backgroundId);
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
    background: {
      angle: background.angle,
      stops: resolveBackgroundStops(background, theme.background),
    },
    theme,
    frame: options.frame,
    title: options.title,
    shadow: options.shadow,
    watermark,
  };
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
