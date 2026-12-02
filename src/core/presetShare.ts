/**
 * Shareable brand presets.
 *
 * A preset is a small JSON document a team can paste into Slack, a README or a
 * ticket so every developer's cards come out with the same look. Only the
 * *style* travels: font, padding and line numbers always follow each editor.
 *
 * Decoding is deliberately strict — a pasted or hand-edited document must never
 * be able to inject an unknown key into `RenderOptions`.
 */

import {
  findBackground,
  findFrame,
  findRatio,
  FRAMES,
  normalizeHexColor,
  RATIOS,
  RenderOptions,
  WATERMARK_POSITIONS,
  WatermarkPosition,
} from './model';

export const PRESET_DOCUMENT_TYPE = 'snapcode-studio.preset';
export const PRESET_DOCUMENT_VERSION = 1;

/** Style keys a shared preset may carry (same set as a saved preset). */
export const SHARED_PRESET_KEYS = [
  'backgroundId',
  'customBackground',
  'transparentBackground',
  'frame',
  'ratio',
  'showTitle',
  'watermark',
] as const;

export type SharedPresetStyle = Pick<RenderOptions, (typeof SHARED_PRESET_KEYS)[number]>;

export interface PresetDocument {
  type: typeof PRESET_DOCUMENT_TYPE;
  version: number;
  name: string;
  style: Partial<SharedPresetStyle>;
}

export type DecodeResult =
  | { ok: true; name: string; style: Partial<SharedPresetStyle> }
  | { ok: false; error: string };

function pickStyle(options: Partial<RenderOptions>): Partial<SharedPresetStyle> {
  const style: Record<string, unknown> = {};
  for (const key of SHARED_PRESET_KEYS) {
    const value = (options as Record<string, unknown>)[key];
    if (value !== undefined) style[key] = value;
  }
  return style as Partial<SharedPresetStyle>;
}

export function encodeSharedPreset(name: string, options: Partial<RenderOptions>): string {
  const label = name.trim().slice(0, 40) || 'Shared preset';
  const document: PresetDocument = {
    type: PRESET_DOCUMENT_TYPE,
    version: PRESET_DOCUMENT_VERSION,
    name: label,
    style: pickStyle(options),
  };
  return JSON.stringify(document, null, 2);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function decodeWatermark(value: unknown): SharedPresetStyle['watermark'] {
  const record = asRecord(value);
  if (!record) return null;
  const text = typeof record.text === 'string' ? record.text.trim().slice(0, 40) : '';
  if (!text) return null;
  const position = WATERMARK_POSITIONS.some((entry) => entry.id === record.position)
    ? (record.position as WatermarkPosition)
    : 'bottom-right';
  return {
    text,
    position,
    color: normalizeHexColor(typeof record.color === 'string' ? record.color : null) ?? '#ffffff',
    fontSize:
      typeof record.fontSize === 'number' && Number.isFinite(record.fontSize)
        ? clamp(record.fontSize, 8, 72)
        : 13,
    opacity:
      typeof record.opacity === 'number' && Number.isFinite(record.opacity)
        ? clamp(record.opacity, 0, 1)
        : 0.55,
  };
}

/**
 * Parse a pasted preset. Accepts the document this extension writes and a bare
 * `{ "style": {...} }` object, so a hand-written snippet also works.
 */
export function decodeSharedPreset(text: string): DecodeResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return { ok: false, error: 'The clipboard is empty. Copy a preset with “Copy” first.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      error: 'That is not a SnapCode preset — paste the JSON text from “Copy preset”.',
    };
  }
  const document = asRecord(parsed);
  if (!document) {
    return { ok: false, error: 'That is not a SnapCode preset.' };
  }
  if (document.type !== undefined && document.type !== PRESET_DOCUMENT_TYPE) {
    return { ok: false, error: 'That JSON belongs to something else.' };
  }
  const styleSource = asRecord(document.style) ?? document;
  const style: Partial<SharedPresetStyle> = {};

  if (typeof styleSource.backgroundId === 'string') {
    style.backgroundId = findBackground(styleSource.backgroundId).id;
  }
  if (styleSource.customBackground !== undefined) {
    const custom =
      styleSource.customBackground === null
        ? null
        : normalizeHexColor(
            typeof styleSource.customBackground === 'string' ? styleSource.customBackground : null,
          );
    if (custom) style.customBackground = custom;
  }
  if (typeof styleSource.transparentBackground === 'boolean') {
    style.transparentBackground = styleSource.transparentBackground;
  }
  if (typeof styleSource.frame === 'string') {
    const frame = FRAMES.find((entry) => entry.id === styleSource.frame);
    if (frame) style.frame = frame.id;
  }
  if (typeof styleSource.ratio === 'string') {
    const ratio = RATIOS.find((entry) => entry.id === styleSource.ratio);
    if (ratio) style.ratio = ratio.id;
  }
  if (typeof styleSource.showTitle === 'boolean') {
    style.showTitle = styleSource.showTitle;
  }
  if (styleSource.watermark !== undefined) {
    const watermark = decodeWatermark(styleSource.watermark);
    if (watermark) style.watermark = watermark;
  }

  if (Object.keys(style).length === 0) {
    return {
      ok: false,
      error: 'That preset has no style SnapCode can use (background, frame, size, watermark…).',
    };
  }
  const name = typeof document.name === 'string' ? document.name.trim().slice(0, 40) : '';
  return { ok: true, name: name || 'Shared preset', style };
}

/** True when a decoded preset asks for a Pro-only look. */
export function presetNeedsPro(style: Partial<SharedPresetStyle>): boolean {
  return Boolean(
    (style.backgroundId && findBackground(style.backgroundId).pro) ||
      (style.frame && findFrame(style.frame).pro) ||
      (style.ratio && findRatio(style.ratio).pro) ||
      style.transparentBackground === true ||
      (style.customBackground && normalizeHexColor(style.customBackground)) ||
      (style.watermark && style.watermark.text.trim().length > 0),
  );
}
