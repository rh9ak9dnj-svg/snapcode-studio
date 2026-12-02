/**
 * The exact-size set used for one-click batch export.
 *
 * Kept in `core/` so the targets, file names and ordering are unit tested and
 * identical in the studio, the host and the docs.
 */

import { RATIOS, RatioId } from './model';

export interface SizeExportTarget {
  /** Ratio preset the card is rendered with. */
  ratio: RatioId;
  label: string;
  width: number;
  height: number;
  /** File-name suffix, e.g. `og-1200x630`. */
  suffix: string;
}

const SUFFIXES: Record<string, string> = {
  '1200x630': 'og-1200x630',
  '1080x1350': 'feed-1080x1350',
  '1080x1080': 'square-1080x1080',
  '1920x1080': 'wide-1920x1080',
};

/** Order the batch is written in: the two social feeds first, then OG, then slides. */
const ORDER: string[] = ['1080x1350', '1080x1080', '1200x630', '1920x1080'];

export const SIZE_EXPORT_TARGETS: SizeExportTarget[] = RATIOS.filter(
  (preset) => preset.width !== undefined && preset.height !== undefined,
)
  .slice()
  .sort((a, b) => {
    const ai = ORDER.indexOf(a.id);
    const bi = ORDER.indexOf(b.id);
    return (ai === -1 ? ORDER.length : ai) - (bi === -1 ? ORDER.length : bi);
  })
  .map((preset) => ({
    ratio: preset.id,
    label: preset.name,
    width: preset.width as number,
    height: preset.height as number,
    suffix: SUFFIXES[preset.id] ?? `${preset.width}x${preset.height}`,
  }));

/** `launch-post` → `launch-post-og-1200x630.png` */
export function sizeExportFileName(base: string, target: SizeExportTarget): string {
  const clean = base.replace(/\.(png|svg|pdf)$/i, '').replace(/[\\/:*?"<>|]+/g, '-');
  const stem = clean.length > 0 ? clean : 'snapcode';
  return `${stem}-${target.suffix}.png`;
}
