import * as crypto from 'node:crypto';
import * as os from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';

import { checkoutUrl, isLicensingReady, PRODUCT } from './config';
import {
  BACKGROUNDS,
  FRAMES,
  findBackground,
  findFrame,
  findRatio,
  normalizeHexColor,
  RATIOS,
  RenderOptions,
  WATERMARK_POSITIONS,
  WatermarkPosition,
} from './core/model';
import { decodeSharedPreset, encodeSharedPreset } from './core/presetShare';
import { LicenseManager, LicenseState } from './licensing/LicenseManager';
import { noteSuccessfulExport } from './review';
import { Capture } from './vscode/editorSnapshot';
import { webviewShell } from './webview/shell';

const LAST_OPTIONS_KEY = 'snapcode.studio.lastOptions';
const TEMPLATES_KEY = 'snapcode.studio.templates';
const MAX_TEMPLATES = 20;

/** Monotonic suffix so two presets saved in the same millisecond never share an id. */
let templateSeq = 0;

/**
 * Settings a visitor's previous session may restore. Typography and spacing
 * (font, size, line height, padding, margin, line numbers) are deliberately
 * absent: they always follow the editor the snippet was captured from.
 */
const STYLE_KEYS = [
  'backgroundId',
  'customBackground',
  'transparentBackground',
  'frame',
  'ratio',
  'title',
  'showTitle',
  'highlightedLines',
  'watermark',
] as const;

const TEMPLATE_KEYS = [
  'backgroundId',
  'customBackground',
  'transparentBackground',
  'frame',
  'ratio',
  'showTitle',
  'watermark',
] as const;

export interface TemplateEntry {
  id: string;
  name: string;
  style: Partial<RenderOptions>;
  createdAt: number;
}

interface WebviewMessage {
  type: string;
  payload?: unknown;
}

interface SavePayload {
  data: string;
  encoding: 'base64' | 'utf8';
  format: 'png' | 'svg' | 'pdf';
  suggestedName: string;
}

interface SizeSetPayload {
  files: { data: string; name: string }[];
}

export interface ShowOptions {
  autoCopy?: boolean;
}

export class StudioPanel {
  private static current: StudioPanel | undefined;

  private readonly panel: vscode.WebviewPanel;
  private capture: Capture;
  private readonly disposables: vscode.Disposable[] = [];
  private disposed = false;

  private constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly licenses: LicenseManager,
    capture: Capture,
    private showOptions: ShowOptions,
  ) {
    this.capture = capture;
    this.panel = vscode.window.createWebviewPanel(
      'snapcode.studio',
      'SnapCode Studio',
      { viewColumn: vscode.ViewColumn.Active, preserveFocus: false },
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'media')],
      },
    );
    this.panel.iconPath = vscode.Uri.joinPath(context.extensionUri, 'icon.png');
    this.panel.webview.html = this.html();
    this.panel.webview.onDidReceiveMessage(
      (message: WebviewMessage) => this.onMessage(message),
      undefined,
      this.disposables,
    );
    this.panel.onDidDispose(() => this.dispose(), undefined, this.disposables);
  }

  static async show(
    context: vscode.ExtensionContext,
    licenses: LicenseManager,
    capture: Capture,
    options: ShowOptions = {},
  ): Promise<StudioPanel> {
    if (StudioPanel.current) {
      StudioPanel.current.capture = capture;
      StudioPanel.current.showAutoCopy(options.autoCopy === true);
      StudioPanel.current.panel.reveal(vscode.ViewColumn.Active, false);
      await StudioPanel.current.sendCapture(options.autoCopy === true);
      return StudioPanel.current;
    }
    const panel = new StudioPanel(context, licenses, capture, options);
    StudioPanel.current = panel;
    await panel.sendCapture(options.autoCopy === true);
    return panel;
  }

  static async refreshPlan(): Promise<void> {
    const current = StudioPanel.current;
    if (current) {
      await current.sendPlan();
    }
  }

  private html(): string {
    const webview = this.panel.webview;
    const nonce = crypto.randomBytes(16).toString('base64');
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'media', 'studio.css'),
    );
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'media', 'studio.js'),
    );
    // jsPDF is bundled separately and only fetched when PDF export is used.
    const pdfUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'media', 'pdf.js'),
    );
    return webviewShell({
      cspSource: webview.cspSource,
      nonce,
      styleUri: styleUri.toString(),
      scriptUri: scriptUri.toString(),
      pdfUri: pdfUri.toString(),
    });
  }

  private async payload(): Promise<Record<string, unknown>> {
    const stored = this.context.globalState.get<Partial<RenderOptions>>(LAST_OPTIONS_KEY);
    // Peek is network-free: the studio paints immediately and the licence is
    // revalidated in the background (see revalidateInBackground).
    const pro = (await this.licenses.peek()).pro;
    const options = this.mergeOptions(stored, pro);
    return {
      capture: {
        document: this.capture.document,
        fileName: this.capture.fileName,
        languageId: this.capture.languageId,
      },
      options,
      theme: {
        background: this.capture.theme.editor.background,
        foreground: this.capture.theme.editor.foreground,
        lineNumber: this.capture.theme.editor.lineNumber,
        border: this.capture.theme.editor.border,
        titleBar: this.capture.theme.editor.titleBar,
        shadow: this.capture.theme.editor.shadow,
        kind: this.capture.theme.kind,
        name: this.capture.theme.tokenTheme.name,
      },
      presets: {
        backgrounds: BACKGROUNDS,
        frames: FRAMES,
        ratios: RATIOS,
        watermarkPositions: WATERMARK_POSITIONS,
      },
      templates: this.templates(),
      plan: {
        pro,
        priceLabel: PRODUCT.priceLabel,
        priceNote: PRODUCT.priceNote,
        checkoutAvailable: checkoutUrl().length > 0,
        licensingConfigured: isLicensingReady(),
      },
      meta: {
        appName: vscode.env.appName,
        fileName: this.capture.fileName,
        fileNamePattern: vscode.workspace
          .getConfiguration('snapcodeStudio')
          .get<string>('fileNamePattern', 'snapcode-{yyyy}{MM}{dd}-{HH}{mm}{ss}'),
      },
    };
  }

  private mergeOptions(stored: Partial<RenderOptions> | undefined, pro: boolean): RenderOptions {
    const base: RenderOptions = { ...this.capture.options };
    if (stored) {
      for (const key of STYLE_KEYS) {
        const value = (stored as Record<string, unknown>)[key];
        if (value === undefined) continue;
        (base as unknown as Record<string, unknown>)[key] = value;
      }
    }

    // Typography and spacing always follow the current editor capture: a stale
    // stored font size must never shrink the code in the screenshot.
    const captureOptions = this.capture.options;
    base.fontFamily = captureOptions.fontFamily;
    base.fontSize = captureOptions.fontSize;
    base.lineHeight = captureOptions.lineHeight;
    base.padding = captureOptions.padding;
    base.margin = captureOptions.margin;
    base.showLineNumbers = captureOptions.showLineNumbers;

    base.backgroundId = findBackground(base.backgroundId).id;
    base.frame = findFrame(base.frame).id;
    base.ratio = findRatio(base.ratio).id;
    base.customBackground = normalizeHexColor(base.customBackground ?? null);
    base.transparentBackground = base.transparentBackground === true;
    base.showTitle = base.showTitle !== false;
    base.highlightedLines = sanitizeLines(base.highlightedLines);
    base.watermark = normalizeWatermark(base.watermark);
    base.title = typeof base.title === 'string' ? base.title : captureOptions.title;

    if (!pro) {
      base.backgroundId = 'editor';
      base.customBackground = null;
      base.transparentBackground = false;
      base.frame = 'basic';
      base.ratio = 'auto';
      base.watermark = null;
      base.highlightedLines = [];
      base.showTitle = true;
      base.title = captureOptions.title;
    }
    return base;
  }

  private showAutoCopy(autoCopy: boolean): void {
    this.showOptions.autoCopy = autoCopy;
  }

  private async sendCapture(autoCopy: boolean): Promise<void> {
    const payload = await this.payload();
    await this.panel.webview.postMessage({ type: 'load', payload: { ...payload, autoCopy } });
    void this.revalidateInBackground();
  }

  /**
   * Refresh the licence after the studio has painted. Only a change in plan is
   * pushed back to the webview, and a slow network never delays the preview.
   */
  private async revalidateInBackground(): Promise<void> {
    const before = await this.licenses.peek();
    if (!before.keyMasked) return;
    try {
      const after = await this.licenses.refresh(false);
      if (this.disposed) return;
      if (after.pro !== before.pro) {
        await this.sendPlan();
      }
    } catch {
      // A licence check must never break the studio.
    }
  }

  private async sendPlan(): Promise<void> {
    if (this.disposed) return;
    const state: LicenseState = await this.licenses.peek();
    await this.panel.webview.postMessage({
      type: 'plan',
      payload: {
        pro: state.pro,
        priceLabel: PRODUCT.priceLabel,
        priceNote: PRODUCT.priceNote,
        checkoutAvailable: checkoutUrl().length > 0,
        licensingConfigured: isLicensingReady(),
        state,
      },
    });
  }

  private templates(): TemplateEntry[] {
    const stored = this.context.globalState.get<TemplateEntry[]>(TEMPLATES_KEY) ?? [];
    return Array.isArray(stored) ? stored : [];
  }

  private styleOf(
    options: RenderOptions | Partial<RenderOptions>,
    keys: readonly (keyof RenderOptions)[] = TEMPLATE_KEYS,
  ): Partial<RenderOptions> {
    const style: Record<string, unknown> = {};
    for (const key of keys) {
      const value = (options as Record<string, unknown>)[key];
      if (value !== undefined) style[key] = value;
    }
    return style as Partial<RenderOptions>;
  }

  private async saveTemplate(name: unknown, options: unknown): Promise<string | undefined> {
    const label = typeof name === 'string' ? name.trim().slice(0, 40) : '';
    if (!label) return undefined;
    const style = this.styleOf((options ?? {}) as Partial<RenderOptions>);
    const current = this.templates();
    const same = current.find((template) => template.name.toLowerCase() === label.toLowerCase());
    const existing = current.filter(
      (template) => template.name.toLowerCase() !== label.toLowerCase(),
    );
    const entry: TemplateEntry = {
      // 2026-12-13: Date.now() is millisecond-granular, so two presets saved inside the same
      // millisecond collided on id — deleting one then removed the other, or nothing. The counter
      // keeps ids unique; reusing the id of the preset being replaced keeps its identity stable,
      // so a delete issued for that preset (before the update) still finds it.
      id: same?.id ?? `tpl_${Date.now().toString(36)}_${(templateSeq++).toString(36)}`,
      name: label,
      style,
      createdAt: same?.createdAt ?? Date.now(),
    };
    const next = [entry, ...existing].slice(0, MAX_TEMPLATES);
    await this.context.globalState.update(TEMPLATES_KEY, next);
    await this.sendTemplates(label);
    return label;
  }

  private async deleteTemplate(id: unknown): Promise<void> {
    if (typeof id !== 'string') return;
    const next = this.templates().filter((template) => template.id !== id);
    await this.context.globalState.update(TEMPLATES_KEY, next);
    await this.sendTemplates();
  }

  private async sendTemplates(saved?: string): Promise<void> {
    if (this.disposed) return;
    await this.panel.webview.postMessage({
      type: 'templates',
      payload: { templates: this.templates(), saved },
    });
  }

  private async onMessage(message: WebviewMessage): Promise<void> {
    switch (message.type) {
      case 'ready':
        await this.sendCapture(this.showOptions.autoCopy === true);
        break;
      case 'save':
        await this.save(message.payload as SavePayload);
        break;
      case 'save-set':
        await this.saveSizeSet(message.payload as SizeSetPayload);
        break;
      case 'copy-preset': {
        const payload = (message.payload ?? {}) as { name?: unknown; options?: unknown };
        await this.copyPreset(payload.name, payload.options);
        break;
      }
      case 'import-preset':
        await this.importPreset();
        break;
      case 'options-changed':
        await this.context.globalState.update(
          LAST_OPTIONS_KEY,
          this.styleOf((message.payload ?? {}) as Partial<RenderOptions>, STYLE_KEYS),
        );
        break;
      case 'save-template': {
        const payload = (message.payload ?? {}) as { name?: unknown; options?: unknown };
        await this.saveTemplate(payload.name, payload.options);
        break;
      }
      case 'delete-template':
        await this.deleteTemplate((message.payload as { id?: unknown } | undefined)?.id);
        break;
      case 'copied':
        if (this.showOptions.autoCopy) {
          this.showOptions.autoCopy = false;
        }
        if ((message.payload as { ok?: boolean } | undefined)?.ok !== false) {
          void noteSuccessfulExport(this.context);
        }
        break;
      case 'activate-license':
        await vscode.commands.executeCommand('snapcode.activateLicense');
        break;
      case 'buy':
        if (checkoutUrl()) {
          await vscode.env.openExternal(vscode.Uri.parse(checkoutUrl()));
        } else {
          void vscode.window.showInformationMessage(
            'The checkout link for SnapCode Studio Pro has not been configured in this build yet.',
          );
        }
        break;
      default:
        break;
    }
  }

  /**
   * Writes the pre-rendered size set into one folder the user picks.
   * One folder instead of four save dialogs is the whole point of the feature.
   */
  private async saveSizeSet(payload: SizeSetPayload): Promise<void> {
    try {
      const files = Array.isArray(payload?.files)
        ? payload.files.filter(
            (file) => file && typeof file.data === 'string' && typeof file.name === 'string',
          )
        : [];
      if (files.length === 0) {
        void vscode.window.showErrorMessage('SnapCode: there was nothing to save.');
        return;
      }
      const config = vscode.workspace.getConfiguration('snapcodeStudio');
      const configuredDir = config.get<string>('saveDirectory', '').trim();
      const workspaceDir = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
      const startDir = configuredDir || workspaceDir || os.homedir();
      const picked = await vscode.window.showOpenDialog({
        title: `Save ${files.length} sizes — choose a folder`,
        defaultUri: vscode.Uri.file(startDir),
        canSelectFiles: false,
        canSelectFolders: true,
        canSelectMany: false,
        openLabel: `Save ${files.length} images here`,
      });
      const folder = picked?.[0];
      if (!folder) return;
      for (const file of files) {
        // Keep the write inside the chosen folder even if a renderer sends a
        // crafted name: strip separators, then any leading dots (`.` / `..`).
        const safeName =
          path
            .basename(file.name.replace(/[\\/:*?"<>|]+/g, '-'))
            .replace(/^\.+/, '')
            .trim() || 'snapcode.png';
        await vscode.workspace.fs.writeFile(
          vscode.Uri.joinPath(folder, safeName),
          Buffer.from(file.data, 'base64'),
        );
      }
      await this.panel.webview.postMessage({
        type: 'saved-set',
        payload: { count: files.length, folder: folder.fsPath },
      });
      const choice = await vscode.window.showInformationMessage(
        `SnapCode: saved ${files.length} sizes (${files
          .map((file) => file.name)
          .join(', ')})`,
        'Show folder',
      );
      if (choice === 'Show folder') {
        await vscode.env.openExternal(folder);
      }
      void noteSuccessfulExport(this.context);
    } catch (error) {
      void vscode.window.showErrorMessage(`SnapCode: could not save the size set — ${String(error)}`);
    }
  }

  /** Puts the current look on the clipboard as a JSON preset a teammate can import. */
  private async copyPreset(name: unknown, options: unknown): Promise<void> {
    try {
      const text = encodeSharedPreset(
        typeof name === 'string' ? name : '',
        (options ?? {}) as Partial<RenderOptions>,
      );
      await vscode.env.clipboard.writeText(text);
      await this.panel.webview.postMessage({ type: 'preset-copied' });
    } catch (error) {
      await this.panel.webview.postMessage({
        type: 'preset-error',
        payload: { message: `Could not copy the preset — ${String(error)}` },
      });
    }
  }

  /** Reads a preset JSON from the clipboard and applies it to the studio. */
  private async importPreset(): Promise<void> {
    try {
      const text = await vscode.env.clipboard.readText();
      const decoded = decodeSharedPreset(text);
      if (!decoded.ok) {
        await this.panel.webview.postMessage({
          type: 'preset-error',
          payload: { message: decoded.error },
        });
        return;
      }
      await this.panel.webview.postMessage({
        type: 'preset-imported',
        payload: { name: decoded.name, style: decoded.style },
      });
    } catch (error) {
      await this.panel.webview.postMessage({
        type: 'preset-error',
        payload: { message: `Could not read the clipboard — ${String(error)}` },
      });
    }
  }

  private async save(payload: SavePayload): Promise<void> {
    try {
      const config = vscode.workspace.getConfiguration('snapcodeStudio');
      const configuredDir = config.get<string>('saveDirectory', '').trim();
      const workspaceDir = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
      const directory = configuredDir || workspaceDir || os.homedir();
      const safeName = payload.suggestedName.replace(/[\\/:*?"<>|]+/g, '-') || 'snapcode';
      const filters: Record<string, string[]> =
        payload.format === 'png'
          ? { PNG: ['png'] }
          : payload.format === 'svg'
            ? { SVG: ['svg'] }
            : { PDF: ['pdf'] };
      const target = await vscode.window.showSaveDialog({
        title: 'Save SnapCode image',
        defaultUri: vscode.Uri.file(path.join(directory, `${safeName}.${payload.format}`)),
        filters,
        saveLabel: 'Save',
      });
      if (!target) {
        return;
      }
      const data =
        payload.encoding === 'base64'
          ? Buffer.from(payload.data, 'base64')
          : Buffer.from(payload.data, 'utf8');
      await vscode.workspace.fs.writeFile(target, data);
      void vscode.window.setStatusBarMessage(
        `SnapCode: saved ${path.basename(target.fsPath)}`,
        5000,
      );
      void noteSuccessfulExport(this.context);
      await this.panel.webview.postMessage({
        type: 'saved',
        payload: { path: target.fsPath },
      });
    } catch (error) {
      void vscode.window.showErrorMessage(`SnapCode: could not save the image — ${String(error)}`);
    }
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    if (StudioPanel.current === this) {
      StudioPanel.current = undefined;
    }
    while (this.disposables.length) {
      this.disposables.pop()?.dispose();
    }
    this.panel.dispose();
  }
}

function sanitizeLines(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const lines = new Set<number>();
  for (const entry of value) {
    const parsed = typeof entry === 'number' ? entry : Number.parseInt(String(entry), 10);
    if (Number.isFinite(parsed) && parsed > 0 && parsed < 1_000_000) {
      lines.add(Math.floor(parsed));
    }
  }
  return [...lines].sort((a, b) => a - b).slice(0, 400);
}

function normalizeWatermark(value: unknown): RenderOptions['watermark'] {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const text = typeof record.text === 'string' ? record.text.trim() : '';
  if (!text) return null;
  const position = WATERMARK_POSITIONS.some((entry) => entry.id === record.position)
    ? (record.position as WatermarkPosition)
    : 'bottom-right';
  return {
    text,
    position,
    color: typeof record.color === 'string' ? record.color : '#ffffff',
    fontSize:
      typeof record.fontSize === 'number' && Number.isFinite(record.fontSize)
        ? record.fontSize
        : 13,
    opacity:
      typeof record.opacity === 'number' && Number.isFinite(record.opacity)
        ? Math.min(1, Math.max(0, record.opacity))
        : 0.55,
  };
}
