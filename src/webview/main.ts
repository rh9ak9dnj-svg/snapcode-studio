import { jsPDF } from 'jspdf';

import {
  BackgroundPreset,
  FrameStyle,
  RatioId,
  RenderOptions,
  SnapDocument,
  WatermarkPosition,
} from '../core/model';
import { layoutDocument, Layout, RenderTheme } from '../core/layout';
import { renderSvg } from '../core/svg';
import { formatFileName } from '../core/text';

const vscode = acquireVsCodeApi();

declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
};

interface PresetPayload {
  backgrounds: BackgroundPreset[];
  frames: { id: FrameStyle; name: string; pro: boolean }[];
  ratios: { id: RatioId; name: string; pro: boolean }[];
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

interface LoadPayload {
  capture: { document: SnapDocument; fileName: string; languageId: string };
  options: RenderOptions;
  theme: ThemePayload;
  presets: PresetPayload;
  plan: PlanPayload;
  meta: { appName: string; fileName: string; fileNamePattern?: string };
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
  zoom: number | 'fit';
  autoCopyPending: boolean;
  layout: Layout | null;
  svg: string;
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
  zoom: 'fit',
  autoCopyPending: false,
  layout: null,
  svg: '',
};

const el = {
  stage: document.getElementById('stage') as HTMLElement,
  preview: document.getElementById('preview') as HTMLImageElement,
  message: document.getElementById('stage-message') as HTMLElement,
  backgroundList: document.getElementById('background-list') as HTMLElement,
  frameSelect: document.getElementById('frame-select') as HTMLSelectElement,
  ratioSelect: document.getElementById('ratio-select') as HTMLSelectElement,
  lineNumbers: document.getElementById('line-numbers') as HTMLInputElement,
  watermarkText: document.getElementById('watermark-text') as HTMLInputElement,
  watermarkPosition: document.getElementById('watermark-position') as HTMLSelectElement,
  scaleSelect: document.getElementById('scale-select') as HTMLSelectElement,
  copy: document.getElementById('copy') as HTMLButtonElement,
  savePng: document.getElementById('save-png') as HTMLButtonElement,
  saveSvg: document.getElementById('save-svg') as HTMLButtonElement,
  savePdf: document.getElementById('save-pdf') as HTMLButtonElement,
  upsell: document.getElementById('upsell') as HTMLElement,
  toast: document.getElementById('toast') as HTMLElement,
  planBadge: document.getElementById('plan-badge') as HTMLElement,
  zoomLabel: document.getElementById('zoom-label') as HTMLElement,
  zoomIn: document.getElementById('zoom-in') as HTMLButtonElement,
  zoomOut: document.getElementById('zoom-out') as HTMLButtonElement,
  zoomFit: document.getElementById('zoom-fit') as HTMLButtonElement,
};

const measureCanvas = document.createElement('canvas');
const measureContext = measureCanvas.getContext('2d');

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

function showUpsell(reason?: string): void {
  if (state.plan.pro) return;
  el.upsell.hidden = false;
  el.upsell.innerHTML = '';
  const text = document.createElement('div');
  text.className = 'upsell-text';
  const configured = state.plan.licensingConfigured;
  text.innerHTML = `<strong>Unlock Pro — ${state.plan.priceLabel} ${state.plan.priceNote}</strong>
    <span>${reason ? `${escapeHtml(reason)} · ` : ''}Gradients, window frames, aspect ratios, watermark, SVG &amp; PDF export and 2×–4× PNG.</span>`;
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
  activate.textContent = 'Enter license key';
  activate.disabled = !configured;
  if (!configured) activate.title = 'This build has no Polar organization id.';
  activate.addEventListener('click', () => vscode.postMessage({ type: 'activate-license' }));
  actions.appendChild(activate);

  const close = document.createElement('button');
  close.className = 'ghost-button';
  close.textContent = 'Not now';
  close.addEventListener('click', () => {
    el.upsell.hidden = true;
  });
  actions.appendChild(close);

  el.upsell.appendChild(actions);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isProOnlyOption(options: RenderOptions): boolean {
  const background = state.presets.backgrounds.find((b) => b.id === options.backgroundId);
  const frame = state.presets.frames.find((f) => f.id === options.frame);
  const ratio = state.presets.ratios.find((r) => r.id === options.ratio);
  return Boolean(
    background?.pro ||
      frame?.pro ||
      ratio?.pro ||
      (options.watermark && options.watermark.text.trim().length > 0),
  );
}

function buildControls(): void {
  // Background chips.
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
    if (background.id === state.options.backgroundId) chip.classList.add('selected');
    if (background.pro && !state.plan.pro) chip.classList.add('locked');
    chip.addEventListener('click', () => {
      if (background.pro && !state.plan.pro) {
        showUpsell(`${background.name} background`);
        return;
      }
      state.options.backgroundId = background.id;
      onChange();
    });
    el.backgroundList.appendChild(chip);
  }

  // Frame select.
  el.frameSelect.innerHTML = '';
  for (const frame of state.presets.frames) {
    const option = document.createElement('option');
    option.value = frame.id;
    option.textContent = frame.pro && !state.plan.pro ? `${frame.name} (Pro)` : frame.name;
    option.disabled = frame.pro && !state.plan.pro && frame.id !== state.options.frame;
    el.frameSelect.appendChild(option);
  }
  el.frameSelect.value = state.options.frame;

  // Ratio select.
  el.ratioSelect.innerHTML = '';
  for (const ratio of state.presets.ratios) {
    const option = document.createElement('option');
    option.value = ratio.id;
    option.textContent = ratio.pro && !state.plan.pro ? `${ratio.name} (Pro)` : ratio.name;
    option.disabled = ratio.pro && !state.plan.pro;
    el.ratioSelect.appendChild(option);
  }
  el.ratioSelect.value = state.options.ratio;

  // Watermark.
  el.watermarkText.value = state.options.watermark?.text ?? '';
  el.watermarkText.disabled = !state.plan.pro;
  el.watermarkPosition.innerHTML = '';
  for (const position of state.presets.watermarkPositions) {
    const option = document.createElement('option');
    option.value = position.id;
    option.textContent = position.name;
    el.watermarkPosition.appendChild(option);
  }
  el.watermarkPosition.value = state.options.watermark?.position ?? 'bottom-right';
  el.watermarkPosition.disabled = !state.plan.pro;

  // Scale.
  el.scaleSelect.innerHTML = '';
  for (const scale of [1, 2, 3, 4]) {
    const option = document.createElement('option');
    option.value = String(scale);
    option.textContent = scale === 1 ? '1× (PNG)' : `${scale}× PNG${scale > 1 && !state.plan.pro ? ' (Pro)' : ''}`;
    option.disabled = scale > 1 && !state.plan.pro;
    el.scaleSelect.appendChild(option);
  }
  el.scaleSelect.value = String(selectedScale);

  el.lineNumbers.checked = state.options.showLineNumbers;
  el.planBadge.textContent = state.plan.pro ? 'Pro' : 'Free';
  el.planBadge.classList.toggle('pro', state.plan.pro);

  el.saveSvg.classList.toggle('locked', !state.plan.pro);
  el.savePdf.classList.toggle('locked', !state.plan.pro);
  el.saveSvg.disabled = !state.plan.pro;
  el.savePdf.disabled = !state.plan.pro;
}

let selectedScale = 1;

function onChange(): void {
  if (isProOnlyOption(state.options) && !state.plan.pro) {
    showUpsell();
  }
  buildControls();
  render();
  vscode.postMessage({ type: 'options-changed', payload: state.options });
}

function currentScale(): number {
  const parsed = Number.parseInt(el.scaleSelect.value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  if (!state.plan.pro) return 1;
  return Math.min(4, parsed);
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
  const image = await svgToImage(state.svg);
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

async function copyPng(): Promise<boolean> {
  const scale = currentScale();
  try {
    window.focus();
    const { blob } = await rasterize(scale);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    showToast(`Copied PNG to clipboard${scale > 1 ? ` at ${scale}×` : ''}`);
    return true;
  } catch {
    try {
      await legacyCopy();
      showToast('Copied PNG to clipboard');
      return true;
    } catch (error) {
      showToast(`Press “Copy PNG” (or Enter) to copy — ${String(error)}`, 'error');
      el.copy.focus();
      return false;
    }
  }
}

async function legacyCopy(): Promise<void> {
  const { blob } = await rasterize(currentScale());
  const url = URL.createObjectURL(blob);
  const handler = (event: ClipboardEvent) => {
    event.clipboardData?.setData('text/html', `<img src="${url}" />`);
    event.preventDefault();
  };
  document.addEventListener('copy', handler, { once: true });
  const element = document.createElement('div');
  element.contentEditable = 'true';
  element.style.position = 'fixed';
  element.style.opacity = '0';
  element.innerHTML = `<img src="${url}" />`;
  document.body.appendChild(element);
  const range = document.createRange();
  range.selectNodeContents(element);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  const ok = document.execCommand('copy');
  element.remove();
  URL.revokeObjectURL(url);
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

async function savePdf(): Promise<void> {
  if (!state.plan.pro) {
    showUpsell('PDF export');
    return;
  }
  try {
    const scale = Math.min(3, Math.max(2, currentScale()));
    const { canvas } = await rasterize(scale);
    const layout = state.layout!;
    const dataUrl = canvas.toDataURL('image/png');
    const orientation = layout.canvasWidth >= layout.canvasHeight ? 'landscape' : 'portrait';
    const pdf = new jsPDF({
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
    const buffer = pdf.output('arraybuffer') as ArrayBuffer;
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

function load(payload: LoadPayload): void {
  state.document = payload.capture.document;
  state.fileName = payload.capture.fileName;
  state.languageId = payload.capture.languageId;
  state.fileNamePattern =
    payload.meta?.fileNamePattern || 'snapcode-{yyyy}{MM}{dd}-{HH}{mm}{ss}';
  state.options = payload.options;
  state.theme = payload.theme;
  state.presets = payload.presets;
  state.plan = payload.plan;
  state.autoCopyPending = payload.autoCopy === true;
  state.zoom = 'fit';
  buildControls();
  render();
  if (state.autoCopyPending) {
    state.autoCopyPending = false;
    // Give the panel a tick to take focus: Chromium only allows clipboard writes
    // from a focused document.
    window.setTimeout(() => {
      void copyPng().then((ok) => vscode.postMessage({ type: 'copied', payload: { ok } }));
    }, 220);
  }
}

function updatePlan(plan: PlanPayload): void {
  state.plan = plan;
  if (!plan.pro) {
    state.options.backgroundId = 'editor';
    state.options.frame = 'basic';
    state.options.ratio = 'auto';
    state.options.watermark = null;
    el.upsell.hidden = true;
  }
  buildControls();
  render();
}

function wire(): void {
  el.frameSelect.addEventListener('change', () => {
    const frame = state.presets.frames.find((f) => f.id === el.frameSelect.value);
    if (frame?.pro && !state.plan.pro) {
      showUpsell(`${frame.name} frame`);
      buildControls();
      return;
    }
    state.options.frame = el.frameSelect.value as FrameStyle;
    onChange();
  });
  el.ratioSelect.addEventListener('change', () => {
    const ratio = state.presets.ratios.find((r) => r.id === el.ratioSelect.value);
    if (ratio?.pro && !state.plan.pro) {
      showUpsell(`${ratio.name} aspect ratio`);
      buildControls();
      return;
    }
    state.options.ratio = el.ratioSelect.value as RatioId;
    onChange();
  });
  el.lineNumbers.addEventListener('change', () => {
    state.options.showLineNumbers = el.lineNumbers.checked;
    onChange();
  });
  el.watermarkText.addEventListener('input', () => {
    if (!state.plan.pro) {
      showUpsell('Watermark');
      el.watermarkText.value = '';
      return;
    }
    const text = el.watermarkText.value.trim();
    state.options.watermark = text
      ? {
          text,
          position: (el.watermarkPosition.value as WatermarkPosition) ?? 'bottom-right',
          color: state.theme.kind === 'dark' ? '#ffffff' : '#000000',
          fontSize: Math.max(12, Math.round(state.options.fontSize * 0.9)),
          opacity: 0.55,
        }
      : null;
    onChange();
  });
  el.watermarkPosition.addEventListener('change', () => {
    if (!state.options.watermark) return;
    state.options.watermark.position = el.watermarkPosition.value as WatermarkPosition;
    onChange();
  });
  el.scaleSelect.addEventListener('change', () => {
    if (currentScale() > 1 && !state.plan.pro) {
      showUpsell('High-resolution export');
      selectedScale = 1;
    } else {
      selectedScale = currentScale();
    }
    buildControls();
  });
  el.copy.addEventListener('click', () => void copyPng());
  el.savePng.addEventListener('click', () => void savePng());
  el.saveSvg.addEventListener('click', () => saveSvg());
  el.savePdf.addEventListener('click', () => void savePdf());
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
  window.addEventListener('message', (event: MessageEvent) => {
    const message = event.data as { type: string; payload?: unknown };
    if (message.type === 'load') {
      load(message.payload as LoadPayload);
    } else if (message.type === 'plan') {
      updatePlan(message.payload as PlanPayload);
    } else if (message.type === 'saved') {
      const path = (message.payload as { path?: string })?.path ?? 'file';
      showToast(`Saved ${path.split(/[\\/]/).pop()}`);
    }
  });
}

async function boot(): Promise<void> {
  wire();
  if (document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }
  vscode.postMessage({ type: 'ready' });
}

void boot();
