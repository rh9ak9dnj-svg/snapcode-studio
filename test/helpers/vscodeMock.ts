/**
 * A minimal `vscode` module mock used to exercise the real extension bundle in
 * Node: command registration, capture, theme resolution, panel messaging and
 * file saving. It intentionally implements only the API surface SnapCode uses.
 */
import * as path from 'node:path';

export interface SavedFile {
  path: string;
  bytes: Buffer;
}

export interface MockState {
  projectRoot: string;
  commands: Map<string, (...args: unknown[]) => unknown>;
  messages: { type: string; payload?: unknown }[];
  webviewHtml: string;
  webviewMessageHandler?: (message: unknown) => void;
  panelRevealed: number;
  savedFiles: SavedFile[];
  statusBarText: string | null;
  infoMessages: string[];
  errorMessages: string[];
  secrets: Map<string, string>;
  globalState: Map<string, unknown>;
  config: Record<string, unknown>;
  editor?: FakeEditor;
  saveDialogPath?: string;
  openDialogFolder?: string;
  clipboard: string;
  inputBoxResponse?: string;
  warningResponse?: string;
  statusItem?: { text: string };
}

export interface FakeEditor {
  document: {
    fileName: string;
    languageId: string;
    lineCount: number;
    lineAt: (line: number) => { text: string };
  };
  selection: {
    isEmpty: boolean;
    start: { line: number; character: number };
    end: { line: number; character: number };
  };
  visibleRanges: { start: { line: number; character: number }; end: { line: number; character: number } }[];
  options: { tabSize: number; insertSpaces: boolean };
}

export function createState(projectRoot: string): MockState {
  return {
    projectRoot,
    commands: new Map(),
    messages: [],
    webviewHtml: '',
    panelRevealed: 0,
    savedFiles: [],
    statusBarText: null,
    infoMessages: [],
    errorMessages: [],
    secrets: new Map(),
    globalState: new Map(),
    clipboard: '',
    config: {
      'workbench.colorTheme': 'Dark Modern',
      'editor.fontFamily': "'Liberation Mono', Menlo, monospace",
      'editor.fontSize': 14,
      'editor.lineHeight': 21,
      'editor.tabSize': 2,
    },
  };
}

export function fakeEditor(lines: string[], languageId = 'typescript'): FakeEditor {
  return {
    document: {
      fileName: '/work/demo.ts',
      languageId,
      lineCount: lines.length,
      lineAt: (line: number) => ({ text: lines[line] ?? '' }),
    },
    selection: {
      isEmpty: false,
      start: { line: 0, character: 0 },
      end: { line: lines.length - 1, character: (lines[lines.length - 1] ?? '').length },
    },
    visibleRanges: [
      {
        start: { line: 0, character: 0 },
        end: { line: lines.length, character: 0 },
      },
    ],
    options: { tabSize: 2, insertSpaces: true },
  };
}

function fileUri(fsPath: string) {
  return {
    fsPath,
    path: fsPath,
    scheme: 'file',
    toString: () => `file://${fsPath}`,
    with: () => fileUri(fsPath),
  };
}

export function createVscodeMock(state: MockState): Record<string, unknown> {
  const disposable = { dispose: () => undefined };

  const Uri = {
    file: (fsPath: string) => fileUri(fsPath),
    parse: (value: string) => ({ toString: () => value }),
    joinPath: (base: { fsPath: string }, ...segments: string[]) =>
      fileUri(path.join(base.fsPath, ...segments)),
  };

  const configuration = (section: string) => ({
    get: <T>(key: string, fallback?: T): T => {
      const value = state.config[`${section}.${key}`];
      return (value === undefined ? fallback : value) as T;
    },
    update: async () => undefined,
    has: (key: string) => `${section}.${key}` in state.config,
    inspect: () => undefined,
  });

  const window = {
    activeTextEditor: undefined as unknown,
    activeColorTheme: { kind: 2 },
    showInformationMessage: async (text: string) => {
      state.infoMessages.push(text);
      return undefined;
    },
    showWarningMessage: async (text: string) => {
      state.infoMessages.push(text);
      return state.warningResponse;
    },
    showErrorMessage: async (text: string) => {
      state.errorMessages.push(text);
      return undefined;
    },
    showInputBox: async () => state.inputBoxResponse,
    showSaveDialog: async () =>
      state.saveDialogPath ? fileUri(state.saveDialogPath) : undefined,
    showOpenDialog: async () =>
      state.openDialogFolder ? [fileUri(state.openDialogFolder)] : undefined,
    setStatusBarMessage: (text: string) => {
      state.statusBarText = text;
      return disposable;
    },
    withProgress: async (_options: unknown, task: (progress: unknown) => Promise<unknown>) =>
      task({ report: () => undefined }),
    createStatusBarItem: () => {
      const item = {
        text: '',
        tooltip: '',
        command: '',
        show: () => {
          state.statusBarText = item.text;
        },
        hide: () => {
          if (state.statusBarText === item.text) state.statusBarText = null;
        },
        dispose: () => undefined,
      };
      state.statusItem = item;
      return item;
    },
    createWebviewPanel: () => {
      const panel = {
        webview: {
          cspSource: 'vscode-webview://test',
          asWebviewUri: (uri: { toString(): string }) => uri,
          postMessage: async (message: { type: string; payload?: unknown }) => {
            state.messages.push(message);
            return true;
          },
          onDidReceiveMessage: (handler: (message: unknown) => void) => {
            state.webviewMessageHandler = handler;
            return disposable;
          },
        },
        iconPath: undefined as unknown,
        onDidDispose: () => disposable,
        reveal: () => {
          state.panelRevealed += 1;
        },
        dispose: () => undefined,
      };
      let html = '';
      Object.defineProperty(panel.webview, 'html', {
        get: () => html,
        set: (value: string) => {
          html = value;
          state.webviewHtml = value;
        },
        configurable: true,
      });
      return panel;
    },
  };

  Object.defineProperty(window, 'activeTextEditor', {
    get: () => state.editor,
    configurable: true,
  });

  return {
    Disposable: class {
      constructor(private readonly fn?: () => void) {}
      dispose(): void {
        this.fn?.();
      }
      static from(): { dispose: () => void } {
        return disposable;
      }
    },
    Uri,
    ViewColumn: { Active: -1, Beside: -2, One: 1 },
    StatusBarAlignment: { Left: 1, Right: 2 },
    ProgressLocation: { Notification: 15, Window: 10, SourceControl: 1 },
    ColorThemeKind: { Light: 1, Dark: 2, HighContrast: 3, HighContrastLight: 4 },
    env: {
      appName: 'Visual Studio Code',
      openExternal: async () => true,
      clipboard: {
        writeText: async (text: string) => {
          state.clipboard = text;
        },
        readText: async () => state.clipboard,
      },
    },
    commands: {
      registerCommand: (id: string, handler: (...args: unknown[]) => unknown) => {
        state.commands.set(id, handler);
        return disposable;
      },
      executeCommand: async (id: string, ...args: unknown[]) => {
        const handler = state.commands.get(id);
        return handler ? handler(...args) : undefined;
      },
    },
    window,
    workspace: {
      getConfiguration: (section: string) => configuration(section),
      workspaceFolders: [{ uri: fileUri(state.projectRoot), name: 'snapcode', index: 0 }],
      onDidChangeConfiguration: () => disposable,
      fs: {
        writeFile: async (uri: { fsPath: string }, bytes: Uint8Array) => {
          state.savedFiles.push({ path: uri.fsPath, bytes: Buffer.from(bytes) });
        },
      },
    },
    extensions: {
      all: [
        {
          extensionPath: state.projectRoot,
          packageJSON: {
            contributes: {
              themes: [
                {
                  id: 'Default Dark Modern',
                  label: 'Dark Modern',
                  uiTheme: 'vs-dark',
                  path: './test/fixtures/dark_modern.json',
                },
              ],
            },
          },
        },
      ],
    },
  };
}

export function createContext(state: MockState, projectRoot: string) {
  return {
    subscriptions: [] as { dispose: () => void }[],
    extensionUri: fileUri(projectRoot),
    secrets: {
      get: async (key: string) => state.secrets.get(key),
      store: async (key: string, value: string) => {
        state.secrets.set(key, value);
      },
      delete: async (key: string) => {
        state.secrets.delete(key);
      },
      onDidChange: () => ({ dispose: () => undefined }),
    },
    globalState: {
      get: <T>(key: string, fallback?: T): T =>
        (state.globalState.has(key) ? state.globalState.get(key) : fallback) as T,
      update: async (key: string, value: unknown) => {
        if (value === undefined) state.globalState.delete(key);
        else state.globalState.set(key, value);
      },
      keys: () => [...state.globalState.keys()],
      setKeysForSync: () => undefined,
    },
    extensionMode: 3,
  };
}
