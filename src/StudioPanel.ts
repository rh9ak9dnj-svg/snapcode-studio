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
  RATIOS,
  RenderOptions,
  WATERMARK_POSITIONS,
} from './core/model';
import { LicenseManager, LicenseState } from './licensing/LicenseManager';
import { Capture } from './vscode/editorSnapshot';
import { webviewShell } from './webview/shell';

const LAST_OPTIONS_KEY = 'snapcode.studio.lastOptions';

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
      (message: WebviewMessage) => void this.onMessage(message),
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
    return webviewShell({
      cspSource: webview.cspSource,
      nonce,
      styleUri: styleUri.toString(),
      scriptUri: scriptUri.toString(),
    });
  }

  private async state(): Promise<LicenseState> {
    return this.licenses.peek();
  }

  private async payload(): Promise<Record<string, unknown>> {
    const stored = this.context.globalState.get<Partial<RenderOptions>>(LAST_OPTIONS_KEY);
    const pro = await this.licenses.isPro();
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
    const base: RenderOptions = {
      ...this.capture.options,
      ...(stored ?? {}),
      watermark: stored && 'watermark' in stored ? stored.watermark ?? null : this.capture.options.watermark,
      title: this.capture.options.title,
    };
    if (!pro) {
      base.backgroundId = 'editor';
      base.frame = findFrame('basic').id;
      base.ratio = findRatio('auto').id;
      base.watermark = null;
    } else {
      base.backgroundId = findBackground(base.backgroundId).id;
      base.frame = findFrame(base.frame).id;
      base.ratio = findRatio(base.ratio).id;
    }
    return base;
  }

  private showAutoCopy(autoCopy: boolean): void {
    this.showOptions.autoCopy = autoCopy;
  }

  private async sendCapture(autoCopy: boolean): Promise<void> {
    const payload = await this.payload();
    await this.panel.webview.postMessage({ type: 'load', payload: { ...payload, autoCopy } });
  }

  private async sendPlan(): Promise<void> {
    const state = await this.state();
    const pro = await this.licenses.isPro();
    await this.panel.webview.postMessage({
      type: 'plan',
      payload: {
        pro,
        priceLabel: PRODUCT.priceLabel,
        priceNote: PRODUCT.priceNote,
        checkoutAvailable: checkoutUrl().length > 0,
        licensingConfigured: isLicensingReady(),
        state,
      },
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
      case 'options-changed':
        await this.context.globalState.update(
          LAST_OPTIONS_KEY,
          message.payload as Partial<RenderOptions>,
        );
        break;
      case 'copied':
        if (this.showOptions.autoCopy) {
          this.showOptions.autoCopy = false;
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
