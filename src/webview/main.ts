import {
  BackgroundPreset,
  findFrame,
  FrameStyle,
  FREE_MAX_SCALE,
  normalizeHexColor,
  parseLineSelection,
  RatioId,
  RenderOptions,
  SnapDocument,
  usesProStyle,
  WatermarkPosition,
} from '../core/model';
import { presetNeedsPro, SharedPresetStyle } from '../core/presetShare';
import { SIZE_EXPORT_TARGETS, sizeExportFileName } from '../core/sizeSet';
import { layoutDocument, Layout, RenderTheme } from '../core/layout';
import { renderSvg } from '../core/svg';
import { formatFileName } from '../core/text';
import { loadJsPdf } from './pdf-loader';

const vscode = acquireVsCodeApi();

declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
};

interface PresetPayload {
  backgrounds: BackgroundPreset[];
  frames: { id: FrameStyle; name: string; pro: boolean }[];
  ratios: { id: RatioId; name: string; pro: boolean; width?: number; height?: number }[];
  watermarkPositions: { id: WatermarkPosition; name: string }[];
}

interface PlanPayload {
  pro: boolean;
  priceLabel: string;
  priceNote: string;
  checkoutAvailable: boolean;
  licensingConfigured: boolean;
}

interface ThemePayload extends RenderTheme {
  kind: 'dark' | 'light';
  name: string;
}

interface TemplateEntry {
  id: string;
  name: string;
  style: Partial<RenderOptions>;
  createdAt: number;
}

interface LoadPayload {
  capture: { document: SnapDocument; fileName: string; languageId: string };
  options: RenderOptions;
  theme: ThemePayload;
  presets: PresetPayload;
  plan: PlanPayload;
  meta: { appName: string; fileName: string; fileNamePattern?: string };
  templates?: TemplateEntry[];
  autoCopy: boolean;
}

interface AppState {
  document: SnapDocument;
  fileName: string;
  languageId: string;
  fileNamePattern: string;
  options: RenderOptions;
  theme: ThemePayload;
  presets: PresetPayload;
  plan: PlanPayload;
  templates: TemplateEntry[];
  zoom: number | 'fit';
  autoCopyPending: boolean;
  layout: Layout | null;
  svg: string;
  highlightDraft: string;
  bannerReason: string | undefined;
  bannerDismissed: boolean;
}

const state: AppState = {
  document: { languageId: 'plaintext', languageName: 'plaintext', lines: [] },
  fileName: 'snapshot',
  languageId: 'plaintext',
  fileNamePattern: 'snapcode-{yyyy}{MM}{dd}-{HH}{mm}{ss}',
  options: null as unknown as RenderOptions,
  theme: null as unknown as ThemePayload,
  presets: { backgrounds: [], frames: [], ratios: [], watermarkPositions: [] },
  plan: {
    pro: false,
    priceLabel: '$9',
    priceNote: 'one-time',
    checkoutAvailable: false,
    licensingConfigured: false,
  },
  templates: [],
  zoom: 'fit',
  autoCopyPending: false,
  layout: null,
  svg: '',
  highlightDraft: '',
  bannerReason: undefined,
  bannerDismissed: false,
};

function byId<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const el = {
  stage: byId<HTMLElement>('stage'),
  preview: byId<HTMLImageElement>('preview'),
  message: byId<HTMLElement>('stage-message'),
  backgroundList: byId<HTMLElement>('background-list'),
  customColor: byId<HTMLInputElement>('custom-color'),
  customHex: byId<HTMLInputElement>('custom-hex'),
  transparentToggle: byId<HTMLInputElement>('transparent-toggle'),
  frameSelect: byId<HTMLSelectElement>('frame-select'),
  ratioSelect: byId<HTMLSelectElement>('ratio-select'),
  scaleSelect: byId<HTMLSelectElement>('scale-select'),
  lineNumbers: byId<HTMLInputElement>('line-numbers'),
  titleText: byId<HTMLInputElement>('title-text'),
  titleToggle: byId<HTMLInputElement>('title-toggle'),
  highlightInput: byId<HTMLInputElement>('highlight-input'),
  highlightChips: byId<HTMLElement>('highlight-chips'),
  watermarkText: byId<HTMLInputElement>('watermark-text'),
  watermarkPosition: byId<HTMLSelectElement>('watermark-position'),
  templateName: byId<HTMLInputElement>('template-name'),
  templateSelect: byId<HTMLSelectElement>('template-select'),
  templateSave: byId<HTMLButtonElement>('template-save'),
  templateApply: byId<HTMLButtonElement>('template-apply'),
  templateDelete: byId<HTMLButtonElement>('template-delete'),
  templateCopy: byId<HTMLButtonElement>('template-copy'),
  templateImport: byId<HTMLButtonElement>('template-import'),
  copy: byId<HTMLButtonElement>('copy'),
  savePng: byId<HTMLButtonElement>('save-png'),
  saveSvg: byId<HTMLButtonElement>('save-svg'),
  savePdf: byId<HTMLButtonElement>('save-pdf'),
  saveSet: byId<HTMLButtonElement>('save-set'),
  exportHint: byId<HTMLElement>('export-hint'),
  upsell: byId<HTMLElement>('upsell'),
  toast: byId<HTMLElement>('toast'),
  planBadge: byId<HTMLElement>('plan-badge'),
  zoomLabel: byId<HTMLElement>('zoom-label'),
  zoomIn: byId<HTMLButtonElement>('zoom-in'),
  zoomOut: byId<HTMLButtonElement>('zoom-out'),
  zoomFit: byId<HTMLButtonElement>('zoom-fit'),
};

const measureCanvas = document.createElement('canvas');
const measureContext = measureCanvas.getContext('2d');

let selectedScale = 1;

/** Above this many lines the chips become noise (and slow); the input still works. */
const MAX_LINE_CHIPS = 140;

function measure(text: string, style: { bold?: boolean; italic?: boolean }): number {
  if (!measureContext) return text.length * state.options.fontSize * 0.6;
  measureContext.font = `${style.italic ? 'italic ' : ''}${style.bold ? '700' : '400'} ${state.options.fontSize}px ${state.options.fontFamily}`;
  return measureContext.measureText(text).width;
}

function ascent(): number {
  if (!measureContext) return state.options.fontSize * 0.8;
  measureContext.font = `400 ${state.options.fontSize}px ${state.options.fontFamily}`;
  const metrics = measureContext.measureText('Hg');
  return (
    metrics.fontBoundingBoxAscent ||
    metrics.actualBoundingBoxAscent ||
    state.options.fontSize * 0.8
  );
}

function cssColor(name: string, fallback: string): string {
  const value = getComputedStyle(document.body).getPropertyValue(name).trim();
  return value || fallback;
}

function activeTheme(): RenderTheme {
  return {
    background: cssColor('--vscode-editor-background', state.theme.background),
    foreground: cssColor('--vscode-editor-foreground', state.theme.foreground),
    lineNumber: cssColor('--vscode-editorLineNumber-foreground', state.theme.lineNumber),
    border: cssColor('--vscode-editorGroup-border', state.theme.border),
    titleBar: cssColor('--vscode-titleBar-activeBackground', state.theme.background),
    shadow: state.theme.shadow,
    lineHighlight: cssColor('--vscode-editor-lineHighlightBackground', '') || undefined,
  };
}

function buildLayout(): Layout {
  return layoutDocument(state.document, state.options, activeTheme(), { measure, ascent: ascent() });
}

function render(): void {
  if (!state.options) return;
  const layout = buildLayout();
  const svg = renderSvg(layout);
  state.layout = layout;
  state.svg = svg;
  el.preview.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  el.message.hidden = true;
  applyZoom();
}

function applyZoom(): void {
  const layout = state.layout;
  if (!layout) return;
  const stageWidth = Math.max(200, el.stage.clientWidth - 48);
  const stageHeight = Math.max(200, el.stage.clientHeight - 48);
  let zoom: number;
  if (state.zoom === 'fit') {
    zoom = Math.min(1, stageWidth / layout.canvasWidth, stageHeight / layout.canvasHeight);
  } else {
    zoom = state.zoom;
  }
  el.preview.style.width = `${Math.round(layout.canvasWidth * zoom)}px`;
  el.preview.style.height = `${Math.round(layout.canvasHeight * zoom)}px`;
  el.zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
}

function showToast(message: string, kind: 'info' | 'error' = 'info'): void {
  el.toast.textContent = message;
  el.toast.dataset.kind = kind;
  el.toast.hidden = false;
  window.clearTimeout((showToast as unknown as { timer?: number }).timer);
  (showToast as unknown as { timer?: number }).timer = window.setTimeout(() => {
    el.toast.hidden = true;
  }, 3200);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** A Pro look is being previewed on the free plan. */
function proPreview(): boolean {
  if (state.plan.pro || !state.options) return false;
  return usesProStyle(state.options) || selectedScale > FREE_MAX_SCALE;
}

function renderUpsell(mode: 'preview' | 'action', reason?: string): void {
  if (state.plan.pro) {
    el.upsell.hidden = true;
    return;
  }
  el.upsell.hidden = false;
  el.upsell.dataset.mode = mode;
  el.upsell.innerHTML = '';

  const text = document.createElement('div');
  text.className = 'upsell-text';
  const headline =
    mode === 'preview'
      ? `Pro preview — Unlock with Pro (${state.plan.priceLabel})`
      : `Unlock Pro — ${state.plan.priceLabel} ${state.plan.priceNote}`;
  const detail =
    mode === 'preview'
      ? `${reason ? `${escapeHtml(reason)} · ` : ''}You are seeing the real result. Exporting it needs Pro.`
      : `${reason ? `${escapeHtml(reason)} · ` : ''}Every feed size at once, exact SNS sizes, gradients, frames, line highlight, transparent background, shareable brand presets, watermark, SVG &amp; PDF and 3×–4× PNG.`;
  text.innerHTML = `<strong>${escapeHtml(headline)}</strong><span>${detail}</span>`;
  el.upsell.appendChild(text);

  const actions = document.createElement('div');
  actions.className = 'upsell-actions';

  const buy = document.createElement('button');
  buy.className = 'primary';
  buy.textContent = `Get Pro — ${state.plan.priceLabel}`;
  buy.disabled = !state.plan.checkoutAvailable;
  if (!state.plan.checkoutAvailable) buy.title = 'Checkout link is not configured in this build.';
  buy.addEventListener('click', () => vscode.postMessage({ type: 'buy' }));
  actions.appendChild(buy);

  const activate = document.createElement('button');
  activate.className = 'secondary';
  activate.textContent = 'Activate key';
  activate.disabled = !state.plan.licensingConfigured;
  if (!state.plan.licensingConfigured) activate.title = 'This build has no Polar organization id.';
  activate.addEventListener('click', () => vscode.postMessage({ type: 'activate-license' }));
  actions.appendChild(activate);

  if (mode === 'preview') {
    const close = document.createElement('button');
    close.className = 'ghost-button';
    close.textContent = 'Hide';
    close.title = 'Hide the banner; the export stays locked until you upgrade.';
    close.addEventListener('click', () => {
      state.bannerDismissed = true;
      el.upsell.hidden = true;
    });
    actions.appendChild(close);
  }

  el.upsell.appendChild(actions);
}

function showUpsell(reason?: string): void {
  if (state.plan.pro) return;
  state.bannerReason = reason;
  state.bannerDismissed = false;
  renderUpsell(proPreview() ? 'preview' : 'action', reason);
}

function refreshBanner(): void {
  if (state.plan.pro) {
    el.upsell.hidden = true;
    return;
  }
  if (proPreview() && !state.bannerDismissed) {
    renderUpsell('preview', state.bannerReason);
  } else if (!proPreview()) {
    state.bannerReason = undefined;
    el.upsell.hidden = true;
  }
}

function exportLocked(): boolean {
  return !state.plan.pro && proPreview();
}

function ensureExportAllowed(feature: string): boolean {
  if (state.plan.pro) return true;
  if (proPreview()) {
    showUpsell(feature);
    showToast(`Pro preview — unlock Pro (${state.plan.priceLabel}) to export`, 'error');
    return false;
  }
  return true;
}

function buildControls(): void {
  if (!state.options) return;
  const options = state.options;
  const pro = state.plan.pro;

  // Background chips (Pro presets stay clickable and preview live).
  el.backgroundList.innerHTML = '';
  for (const background of state.presets.backgrounds) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.dataset.id = background.id;
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    if (background.stops.length === 0) {
      swatch.style.background = activeTheme().background;
    } else {
      swatch.style.background = `linear-gradient(${background.angle}deg, ${background.stops
        .map((stop) => `${stop.color} ${Math.round(stop.offset * 100)}%`)
        .join(', ')})`;
    }
    const label = document.createElement('span');
    label.textContent = background.name;
    chip.append(swatch, label);
    if (background.pro) {
      const lock = document.createElement('span');
      lock.className = 'lock';
      lock.textContent = 'Pro';
      chip.appendChild(lock);
    }
    const selected =
      !options.transparentBackground &&
      !options.customBackground &&
      background.id === options.backgroundId;
    if (selected) chip.classList.add('selected');
    if (background.pro && !pro) chip.classList.add('pro-option');
    chip.addEventListener('click', () => {
      options.backgroundId = background.id;
      options.customBackground = null;
      options.transparentBackground = false;
      onChange();
    });
    el.backgroundList.appendChild(chip);
  }

  const customHex = normalizeHexColor(options.customBackground);
  // Only write the picker's value when it actually changed: rewriting it while
  // the native colour dialog is open would reset the user's drag.
  if (customHex && el.customColor.value.toLowerCase() !== customHex) {
    el.customColor.value = customHex;
  }
  if (document.activeElement !== el.customHex) el.customHex.value = customHex ?? '';
  el.customHex.classList.toggle('selected', Boolean(customHex) && !options.transparentBackground);
  el.transparentToggle.checked = options.transparentBackground;

  // Frame select.
  el.frameSelect.innerHTML = '';
  for (const frame of state.presets.frames) {
    const option = document.createElement('option');
    option.value = frame.id;
    option.textContent = frame.pro && !pro ? `${frame.name} (Pro)` : frame.name;
    el.frameSelect.appendChild(option);
  }
  el.frameSelect.value = options.frame;

  // Size / ratio select.
  el.ratioSelect.innerHTML = '';
  for (const ratio of state.presets.ratios) {
    const option = document.createElement('option');
    option.value = ratio.id;
    option.textContent = ratio.pro && !pro ? `${ratio.name} (Pro)` : ratio.name;
    el.ratioSelect.appendChild(option);
  }
  el.ratioSelect.value = options.ratio;

  // Window title.
  const chromeHeight = findFrame(options.frame).chromeHeight;
  const titleShown = chromeHeight > 0 && options.showTitle !== false;
  if (document.activeElement !== el.titleText) el.titleText.value = options.title ?? '';
  el.titleText.disabled = titleShown === false;
  el.titleText.placeholder = chromeHeight > 0 ? 'file name' : 'macOS / Windows frame';
  el.titleText.title =
    chromeHeight > 0
      ? 'Title shown in the window bar'
      : 'The window title only appears with the macOS or Windows frame';
  el.titleToggle.disabled = chromeHeight === 0;
  el.titleToggle.checked = options.showTitle !== false;
  el.titleToggle.title = el.titleToggle.disabled ? 'No title bar in this frame' : 'Show the title';

  // Line highlight.
  if (document.activeElement !== el.highlightInput) {
    el.highlightInput.value = state.highlightDraft;
  }
  el.highlightChips.innerHTML = '';
  const highlighted = new Set(options.highlightedLines);
  const chipLines = state.document.lines.slice(0, MAX_LINE_CHIPS);
  if (state.document.lines.length > MAX_LINE_CHIPS) {
    const note = document.createElement('span');
    note.className = 'chip-note';
    note.textContent = `${MAX_LINE_CHIPS}+ lines — use the field above`;
    el.highlightChips.appendChild(note);
  }
  for (const line of chipLines) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'line-chip';
    chip.dataset.line = String(line.number);
    chip.textContent = String(line.number);
    chip.title = `Toggle line ${line.number}`;
    if (highlighted.has(line.number)) chip.classList.add('selected');
    if (!pro) chip.classList.add('pro-option');
    chip.addEventListener('click', () => {
      const next = new Set(options.highlightedLines);
      if (next.has(line.number)) next.delete(line.number);
      else next.add(line.number);
      options.highlightedLines = [...next].sort((a, b) => a - b);
      state.highlightDraft = options.highlightedLines.join(', ');
      onChange();
    });
    el.highlightChips.appendChild(chip);
  }

  // Watermark (read-only for free: clicking explains Pro instead of blocking).
  if (document.activeElement !== el.watermarkText) {
    el.watermarkText.value = options.watermark?.text ?? '';
  }
  el.watermarkPosition.innerHTML = '';
  for (const position of state.presets.watermarkPositions) {
    const option = document.createElement('option');
    option.value = position.id;
    option.textContent = position.name;
    el.watermarkPosition.appendChild(option);
  }
  el.watermarkPosition.value = options.watermark?.position ?? 'bottom-right';

  // Export size: 1× and 2× are free, 3× and 4× need Pro.
  el.scaleSelect.innerHTML = '';
  for (const scale of [1, 2, 3, 4]) {
    const option = document.createElement('option');
    option.value = String(scale);
    option.textContent = `${scale}× PNG${scale > FREE_MAX_SCALE && !pro ? ' (Pro)' : ''}`;
    el.scaleSelect.appendChild(option);
  }
  el.scaleSelect.value = String(selectedScale);

  el.lineNumbers.checked = options.showLineNumbers;
  el.planBadge.textContent = pro ? 'Pro' : 'Free';
  el.planBadge.classList.toggle('pro', pro);

  // Brand presets.
  el.templateSelect.innerHTML = '';
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = state.templates.length > 0 ? 'Saved presets' : 'No presets yet';
  el.templateSelect.appendChild(placeholder);
  for (const template of state.templates) {
    const option = document.createElement('option');
    option.value = template.id;
    option.textContent = template.name;
    el.templateSelect.appendChild(option);
  }
  el.templateApply.disabled = state.templates.length === 0;
  el.templateDelete.disabled = state.templates.length === 0;

  // Export buttons.
  const locked = exportLocked();
  el.copy.classList.toggle('locked', locked);
  el.savePng.classList.toggle('locked', locked);
  el.saveSet.classList.toggle('locked', locked);
  el.saveSvg.classList.toggle('locked', !pro);
  el.savePdf.classList.toggle('locked', !pro);
  el.saveSvg.disabled = !pro;
  el.savePdf.disabled = !pro;
  // "All sizes" stays clickable on the free plan: the click is the clearest
  // moment to explain what Pro adds.
  el.saveSet.disabled = false;
  el.exportHint.hidden = !locked;
  el.exportHint.textContent = locked
    ? `Pro preview — Unlock with Pro (${state.plan.priceLabel}) to export`
    : '';

  refreshBanner();
}

function onChange(): void {
  // A fresh change re-opens the Pro banner even if it was hidden before.
  state.bannerDismissed = false;
  buildControls();
  render();
  vscode.postMessage({ type: 'options-changed', payload: state.options });
}

function currentScale(): number {
  const parsed = Number.parseInt(el.scaleSelect.value, 10);
  const requested = Number.isFinite(parsed) ? Math.min(4, Math.max(1, parsed)) : 1;
  return state.plan.pro ? requested : Math.min(requested, FREE_MAX_SCALE);
}

function suggestedName(): string {
  const date = new Date();
  const baseName = state.fileName.replace(/\.[^.]+$/, '');
  return formatFileName(state.fileNamePattern || 'snapcode-{yyyy}{MM}{dd}-{HH}{mm}{ss}', {
    date,
    name: baseName,
    lang: state.languageId,
  });
}

async function svgToImage(svg: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.decoding = 'sync';
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('could not render the snapshot'));
    image.src = url;
  });
  return image;
}

const MAX_CANVAS_DIMENSION = 16384;
const MAX_CANVAS_PIXELS = 50_000_000;

async function rasterize(scale: number): Promise<{ canvas: HTMLCanvasElement; blob: Blob }> {
  const layout = state.layout;
  if (!layout) throw new Error('nothing to render');
  return rasterizeLayout(layout, state.svg, scale);
}

async function rasterizeLayout(
  layout: Layout,
  svg: string,
  scale: number,
): Promise<{ canvas: HTMLCanvasElement; blob: Blob }> {
  // Chromium refuses gigantic canvases; clamp the requested scale instead of
  // failing the export on an unusually long snippet.
  const safeScale = Math.min(
    scale,
    MAX_CANVAS_DIMENSION / layout.canvasWidth,
    MAX_CANVAS_DIMENSION / layout.canvasHeight,
    Math.sqrt(MAX_CANVAS_PIXELS / (layout.canvasWidth * layout.canvasHeight)),
  );
  if (safeScale < scale) {
    showToast(`Export capped at ${safeScale.toFixed(1)}× — this snippet is very large`);
  }
  const image = await svgToImage(svg);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(layout.canvasWidth * safeScale));
  canvas.height = Math.max(1, Math.round(layout.canvasHeight * safeScale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('canvas is unavailable');
  context.scale(safeScale, safeScale);
  context.drawImage(image, 0, 0, layout.canvasWidth, layout.canvasHeight);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => (value ? resolve(value) : reject(new Error('encoding failed'))), 'image/png');
  });
  return { canvas, blob };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * Chromium only allows an image clipboard write while the document has focus,
 * and the panel can still be grabbing it right after it opens. Retry for ~2 s
 * before falling back to the execCommand path.
 */
async function writeClipboardSafely(blob: Blob): Promise<void> {
  if (!navigator.clipboard?.write) {
    throw new Error('the async clipboard API is unavailable');
  }
  const attempts = 15;
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (attempt > 0) {
      await delay(150);
      window.focus();
    }
    if (!document.hasFocus()) {
      lastError = new Error('the webview does not have focus');
      continue;
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('clipboard write failed');
}

async function copyPng(): Promise<boolean> {
  if (!state.options) return false;
  if (!ensureExportAllowed('Copy PNG')) return false;
  const scale = currentScale();
  const suffix = scale > 1 ? ` at ${scale}×` : '';
  try {
    const { blob } = await rasterize(scale);
    await writeClipboardSafely(blob);
    showToast(`Copied PNG to clipboard${suffix}`);
    return true;
  } catch (asyncError) {
    try {
      await legacyCopy();
      showToast(`Copied PNG to clipboard${suffix}`);
      return true;
    } catch (fallbackError) {
      showToast('Clipboard blocked — click Copy PNG or press Ctrl+C', 'error');
      el.copy.focus();
      console.warn('SnapCode: clipboard copy failed', asyncError, fallbackError);
      return false;
    }
  }
}

/**
 * Fallback for when the async clipboard API is refused: a Data URL is used
 * instead of a blob: URL so apps that copy the HTML (Slack, Notion, Docs,
 * Figma…) can still fetch the pixels from the clipboard.
 */
async function legacyCopy(): Promise<void> {
  const { blob } = await rasterize(currentScale());
  const dataUrl = `data:image/png;base64,${await blobToBase64(blob)}`;
  const handler = (event: ClipboardEvent) => {
    event.clipboardData?.setData('text/html', `<img src="${dataUrl}" alt="code screenshot" />`);
    event.clipboardData?.setData('text/plain', 'SnapCode Studio screenshot');
    event.preventDefault();
  };
  document.addEventListener('copy', handler, { once: true });
  const element = document.createElement('div');
  element.contentEditable = 'true';
  element.style.position = 'fixed';
  element.style.left = '-9999px';
  element.style.opacity = '0';
  element.innerHTML = `<img src="${dataUrl}" alt="" />`;
  document.body.appendChild(element);
  const range = document.createRange();
  range.selectNodeContents(element);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } finally {
    selection?.removeAllRanges();
    element.remove();
  }
  if (!ok) throw new Error('clipboard is unavailable');
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  return btoa(binary);
}

async function savePng(): Promise<void> {
  if (!state.options) return;
  if (!ensureExportAllowed('Save PNG')) return;
  try {
    const scale = currentScale();
    const { blob } = await rasterize(scale);
    vscode.postMessage({
      type: 'save',
      payload: {
        data: await blobToBase64(blob),
        encoding: 'base64',
        format: 'png',
        suggestedName: suggestedName(),
      },
    });
  } catch (error) {
    showToast(`Could not export PNG: ${String(error)}`, 'error');
  }
}

function saveSvg(): void {
  if (!state.plan.pro) {
    showUpsell('SVG export');
    return;
  }
  vscode.postMessage({
    type: 'save',
    payload: {
      data: state.svg,
      encoding: 'utf8',
      format: 'svg',
      suggestedName: suggestedName(),
    },
  });
}

async function savePdf(): Promise<void> {  if (!state.plan.pro) {
    showUpsell('PDF export');
    return;
  }
  try {
    const scale = Math.min(3, Math.max(2, currentScale()));
    const { canvas } = await rasterize(scale);
    const layout = state.layout!;
    const JsPDF = await loadJsPdf();
    const dataUrl = canvas.toDataURL('image/png');
    const orientation = layout.canvasWidth >= layout.canvasHeight ? 'landscape' : 'portrait';
    const pdf = new JsPDF({
      orientation,
      unit: 'px',
      format: [layout.canvasWidth, layout.canvasHeight],
      hotfixes: ['px_scaling'],
      compress: true,
    });
    pdf.addImage(
      dataUrl,
      'PNG',
      0,
      0,
      layout.canvasWidth,
      layout.canvasHeight,
      undefined,
      'FAST',
    );
    const buffer = pdf.output('arraybuffer');
    const blob = new Blob([buffer], { type: 'application/pdf' });
    vscode.postMessage({
      type: 'save',
      payload: {
        data: await blobToBase64(blob),
        encoding: 'base64',
        format: 'pdf',
        suggestedName: suggestedName(),
      },
    });
  } catch (error) {
    showToast(`Could not export PDF: ${String(error)}`, 'error');
  }
}

/**
 * One click, every feed size: renders the current look at each exact canvas and
 * hands the four PNGs to the host, which writes them into one chosen folder.
 */
async function saveSizeSet(): Promise<void> {
  if (!state.options) return;
  if (!state.plan.pro) {
    showUpsell('Every size at once');
    return;
  }
  const originalRatio = state.options.ratio;
  const baseName = suggestedName();
  const files: { data: string; name: string }[] = [];
  showToast(`Rendering ${SIZE_EXPORT_TARGETS.length} sizes…`);
  try {
    for (const target of SIZE_EXPORT_TARGETS) {
      state.options.ratio = target.ratio;
      const layout = buildLayout();
      const svg = renderSvg(layout);
      const { blob } = await rasterizeLayout(layout, svg, 1);
      files.push({
        data: await blobToBase64(blob),
        name: sizeExportFileName(baseName, target),
      });
    }
  } catch (error) {
    showToast(`Could not render every size: ${String(error)}`, 'error');
    return;
  } finally {
    state.options.ratio = originalRatio;
    render();
  }
  vscode.postMessage({ type: 'save-set', payload: { files } });
}

function copyPreset(): void {
  if (!state.options) return;
  const selected = el.templateSelect.selectedOptions[0]?.textContent ?? '';
  const name = el.templateName.value.trim() || selected || 'My look';
  vscode.postMessage({ type: 'copy-preset', payload: { name, options: state.options } });
}

function importPreset(): void {
  vscode.postMessage({ type: 'import-preset' });
}

function normalizeOptions(options: RenderOptions): RenderOptions {
  return {
    ...options,
    customBackground: normalizeHexColor(options.customBackground ?? null),
    transparentBackground: options.transparentBackground === true,
    showTitle: options.showTitle !== false,
    highlightedLines: Array.isArray(options.highlightedLines) ? options.highlightedLines : [],
  };
}

function load(payload: LoadPayload): void {
  state.document = payload.capture.document;
  state.fileName = payload.capture.fileName;
  state.languageId = payload.capture.languageId;
  state.fileNamePattern =
    payload.meta?.fileNamePattern || 'snapcode-{yyyy}{MM}{dd}-{HH}{mm}{ss}';
  state.options = normalizeOptions(payload.options);
  state.theme = payload.theme;
  state.presets = payload.presets;
  state.plan = payload.plan;
  state.templates = payload.templates ?? [];
  state.autoCopyPending = payload.autoCopy === true;
  state.zoom = 'fit';
  state.highlightDraft = state.options.highlightedLines.join(', ');
  state.bannerReason = undefined;
  state.bannerDismissed = false;
  selectedScale = 1;
  buildControls();
  render();
  if (state.autoCopyPending) {
    state.autoCopyPending = false;
    // Give the panel a tick to take focus: Chromium only allows clipboard writes
    // from a focused document. copyPng retries on its own as well.
    window.setTimeout(() => {
      void copyPng().then((ok) => vscode.postMessage({ type: 'copied', payload: { ok } }));
    }, 220);
  }
}

function updatePlan(plan: PlanPayload): void {
  const wasPro = state.plan.pro;
  state.plan = plan;
  if (!plan.pro && wasPro && state.options) {
    // Losing Pro: fall back to the free-safe look so the studio never shows a
    // locked preview it cannot export.
    state.options.backgroundId = 'editor';
    state.options.customBackground = null;
    state.options.transparentBackground = false;
    state.options.frame = 'basic';
    state.options.ratio = 'auto';
    state.options.watermark = null;
    state.options.highlightedLines = [];
    state.options.showTitle = true;
    state.highlightDraft = '';
    el.upsell.hidden = true;
  }
  buildControls();
  render();
}

function updateTemplates(payload: { templates: TemplateEntry[]; saved?: string }): void {
  state.templates = payload.templates ?? [];
  buildControls();
  if (payload.saved) {
    state.bannerDismissed = false;
    showToast(`Saved preset “${payload.saved}”`);
  }
}

const TEMPLATE_STYLE_KEYS = [
  'backgroundId',
  'customBackground',
  'transparentBackground',
  'frame',
  'ratio',
  'showTitle',
  'watermark',
] as const;

function applyStyle(style: Partial<SharedPresetStyle>, label: string): void {
  if (!state.options) return;
  const options = state.options;
  for (const key of TEMPLATE_STYLE_KEYS) {
    const value = style[key];
    if (value === undefined) continue;
    (options as unknown as Record<string, unknown>)[key] = value;
  }
  options.customBackground = normalizeHexColor(options.customBackground ?? null);
  options.transparentBackground = options.transparentBackground === true;
  options.showTitle = options.showTitle !== false;
  options.watermark = options.watermark ?? null;
  state.bannerDismissed = false;
  if (presetNeedsPro(style) && !state.plan.pro) {
    showUpsell('Shared preset');
  }
  onChange();
  showToast(label);
}

function applyTemplate(id: string): void {
  const template = state.templates.find((entry) => entry.id === id);
  if (!template || !state.options) return;
  applyStyle(template.style as Partial<SharedPresetStyle>, `Applied preset “${template.name}”`);
}

function saveTemplate(): void {
  const name = el.templateName.value.trim();
  if (!name) {
    showToast('Name the preset first', 'error');
    el.templateName.focus();
    return;
  }
  state.bannerDismissed = false;
  vscode.postMessage({ type: 'save-template', payload: { name, options: state.options } });
}

function wire(): void {
  const applyFrame = (): void => {
    if (!state.options) return;
    state.options.frame = el.frameSelect.value as FrameStyle;
    onChange();
  };
  el.frameSelect.addEventListener('change', applyFrame);

  el.ratioSelect.addEventListener('change', () => {
    if (!state.options) return;
    state.options.ratio = el.ratioSelect.value as RatioId;
    onChange();
  });

  el.scaleSelect.addEventListener('change', () => {
    const parsed = Number.parseInt(el.scaleSelect.value, 10);
    selectedScale = Number.isFinite(parsed) ? Math.min(4, Math.max(1, parsed)) : 1;
    if (selectedScale > FREE_MAX_SCALE && !state.plan.pro) {
      showUpsell(`${selectedScale}× export`);
    }
    buildControls();
  });

  el.lineNumbers.addEventListener('change', () => {
    if (!state.options) return;
    state.options.showLineNumbers = el.lineNumbers.checked;
    onChange();
  });

  el.customColor.addEventListener('input', () => {
    if (!state.options) return;
    state.options.customBackground = normalizeHexColor(el.customColor.value);
    state.options.transparentBackground = false;
    onChange();
  });

  el.customHex.addEventListener('change', () => {
    if (!state.options) return;
    const value = normalizeHexColor(el.customHex.value);
    if (value) {
      state.options.customBackground = value;
      state.options.transparentBackground = false;
    } else if (el.customHex.value.trim().length > 0) {
      showToast('Use a hex colour like #1f6feb', 'error');
    }
    onChange();
  });

  el.transparentToggle.addEventListener('change', () => {
    if (!state.options) return;
    state.options.transparentBackground = el.transparentToggle.checked;
    onChange();
  });

  el.titleText.addEventListener('input', () => {
    if (!state.options || el.titleText.disabled) return;
    state.options.title = el.titleText.value;
    onChange();
  });

  el.titleToggle.addEventListener('change', () => {
    if (!state.options || el.titleToggle.disabled) return;
    state.options.showTitle = el.titleToggle.checked;
    onChange();
  });

  el.highlightInput.addEventListener('input', () => {
    state.highlightDraft = el.highlightInput.value;
  });

  el.highlightInput.addEventListener('change', () => {
    if (!state.options) return;
    const numbers = state.document.lines.map((line) => line.number);
    const min = numbers.length > 0 ? Math.min(...numbers) : 1;
    const max = numbers.length > 0 ? Math.max(...numbers) : 999_999;
    state.options.highlightedLines = parseLineSelection(el.highlightInput.value, min, max);
    state.highlightDraft = state.options.highlightedLines.join(', ');
    onChange();
  });

  el.watermarkText.addEventListener('click', () => showUpsell('Watermark'));
  el.watermarkText.addEventListener('focus', () => showUpsell('Watermark'));
  el.watermarkPosition.addEventListener('change', () => {
    if (!state.options?.watermark) {
      showUpsell('Watermark');
      return;
    }
    state.options.watermark.position = el.watermarkPosition.value as WatermarkPosition;
    onChange();
  });

  el.templateSave.addEventListener('click', saveTemplate);
  el.templateApply.addEventListener('click', () => {
    if (el.templateSelect.value) applyTemplate(el.templateSelect.value);
  });
  el.templateCopy.addEventListener('click', copyPreset);
  el.templateImport.addEventListener('click', importPreset);
  el.templateDelete.addEventListener('click', () => {
    const id = el.templateSelect.value;
    if (!id) return;
    vscode.postMessage({ type: 'delete-template', payload: { id } });
    showToast('Preset deleted');
  });

  el.copy.addEventListener('click', () => void copyPng());
  el.savePng.addEventListener('click', () => void savePng());
  el.saveSvg.addEventListener('click', () => saveSvg());
  el.savePdf.addEventListener('click', () => void savePdf());
  el.saveSet.addEventListener('click', () => void saveSizeSet());
  el.zoomIn.addEventListener('click', () => {
    const current = state.layout ? el.preview.clientWidth / state.layout.canvasWidth : 1;
    state.zoom = Math.min(3, current + 0.1);
    applyZoom();
  });
  el.zoomOut.addEventListener('click', () => {
    const current = state.layout ? el.preview.clientWidth / state.layout.canvasWidth : 1;
    state.zoom = Math.max(0.1, current - 0.1);
    applyZoom();
  });
  el.zoomFit.addEventListener('click', () => {
    state.zoom = 'fit';
    applyZoom();
  });
  window.addEventListener('resize', () => applyZoom());
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('message', (event: MessageEvent) => {
    const message = event.data as { type: string; payload?: unknown };
    if (message.type === 'load') {
      load(message.payload as LoadPayload);
    } else if (message.type === 'plan') {
      updatePlan(message.payload as PlanPayload);
    } else if (message.type === 'templates') {
      updateTemplates(
        message.payload as { templates: TemplateEntry[]; saved?: string },
      );
    } else if (message.type === 'saved') {
      const path = (message.payload as { path?: string })?.path ?? 'file';
      showToast(`Saved ${path.split(/[\\/]/).pop()}`);
    } else if (message.type === 'saved-set') {
      const payload = message.payload as { count?: number; folder?: string };
      const folder = (payload.folder ?? '').split(/[\\/]/).filter(Boolean).pop() ?? 'folder';
      showToast(`Saved ${payload.count ?? 0} sizes to ${folder}`);
    } else if (message.type === 'preset-copied') {
      showToast('Preset copied — paste it to your team');
    } else if (message.type === 'preset-imported') {
      const payload = message.payload as { name?: string; style?: Partial<SharedPresetStyle> };
      applyStyle(payload.style ?? {}, `Applied shared preset “${payload.name ?? 'Preset'}”`);
    } else if (message.type === 'preset-error') {
      showToast((message.payload as { message?: string })?.message ?? 'Could not read that preset', 'error');
    }
  });
}

/**
 * Studio shortcuts: Ctrl/Cmd+C copies the PNG and Ctrl/Cmd+S saves it, even
 * though the preview is an image rather than VS Code's editor. Text fields keep
 * their normal behaviour so the user can copy a hex colour out of them.
 */
function onKeyDown(event: KeyboardEvent): void {
  const modifier = event.ctrlKey || event.metaKey;
  if (!modifier || event.altKey) return;
  const key = event.key.toLowerCase();
  if (key !== 'c' && key !== 's') return;
  const target = event.target as HTMLElement | null;
  const typing = Boolean(target?.closest('input, textarea, select, [contenteditable="true"]'));
  if (key === 'c') {
    if (typing) return;
    if (window.getSelection()?.toString()) return;
    event.preventDefault();
    void copyPng();
    return;
  }
  event.preventDefault();
  if (typing && target instanceof HTMLElement) target.blur();
  void savePng();
}

async function boot(): Promise<void> {
  wire();
  if (document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }
  vscode.postMessage({ type: 'ready' });
}

void boot();
