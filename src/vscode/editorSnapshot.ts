import * as path from 'node:path';
import * as vscode from 'vscode';

import {
  DEFAULT_OPTIONS,
  findBackground,
  findFrame,
  findRatio,
  FrameStyle,
  RatioId,
  RenderOptions,
  SnapDocument,
  WatermarkPosition,
  WATERMARK_POSITIONS,
} from '../core/model';
import { colorizeLines } from '../core/theme';
import { normalizeLines } from '../core/text';
import { tokenize } from '../core/tokenizer';
import { ActiveTheme, loadActiveTheme } from './themeResolver';

export interface Capture {
  document: SnapDocument;
  options: RenderOptions;
  theme: ActiveTheme;
  fileName: string;
  languageId: string;
  startLine: number;
  endLine: number;
}

function numberOf(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function currentTabSize(editor: vscode.TextEditor, override: number): number {
  if (override > 0) return Math.floor(override);
  const option = editor.options.tabSize;
  if (typeof option === 'number' && option > 0) return Math.floor(option);
  if (typeof option === 'string') {
    const parsed = Number.parseInt(option, 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return vscode.workspace.getConfiguration('editor', editor.document).get<number>('tabSize', 4);
}

function selectedLineRange(editor: vscode.TextEditor): { start: number; end: number } {
  const selection = editor.selection;
  if (!selection.isEmpty) {
    let end = selection.end.line;
    if (selection.end.character === 0 && end > selection.start.line) {
      end -= 1;
    }
    return { start: selection.start.line, end };
  }
  const visible = editor.visibleRanges[0];
  if (visible) {
    let end = visible.end.line;
    if (visible.end.character === 0 && end > visible.start.line) {
      end -= 1;
    }
    return { start: visible.start.line, end };
  }
  return { start: 0, end: Math.max(0, editor.document.lineCount - 1) };
}

/** Read the selection (or visible area) and build everything the studio needs. */
export function captureFromEditor(editor: vscode.TextEditor | undefined = vscode.window.activeTextEditor): Capture | undefined {
  if (!editor) {
    void vscode.window.showWarningMessage('SnapCode: open a file and select the code you want to capture.');
    return undefined;
  }
  const document = editor.document;
  const { start, end } = selectedLineRange(editor);
  const rawLines: string[] = [];
  for (let line = start; line <= end && line < document.lineCount; line += 1) {
    rawLines.push(document.lineAt(line).text);
  }

  const config = vscode.workspace.getConfiguration('snapcodeStudio', document);
  const tabSize = currentTabSize(editor, numberOf(config.get('tabSize'), 0));
  const lines = normalizeLines(rawLines, {
    tabSize,
    dedent: config.get<boolean>('trimSelection', true) !== false,
    trimTrailingWhitespace: true,
    trimBlankLines: true,
  });

  const theme = loadActiveTheme();
  const tokenLines = tokenize(lines.join('\n'), document.languageId);
  const snapLines = colorizeLines(tokenLines, theme.tokenTheme, start + 1);

  const editorConfig = vscode.workspace.getConfiguration('editor', document);
  const fontSize =
    numberOf(config.get('fontSize'), 0) ||
    numberOf(editorConfig.get('fontSize'), DEFAULT_OPTIONS.fontSize);
  const lineHeightOption = editorConfig.get<number>('lineHeight', 0);
  const lineHeight =
    typeof lineHeightOption === 'number' && lineHeightOption > 0
      ? lineHeightOption
      : Math.round(fontSize * 1.5);
  const fontFamily =
    config.get<string>('fontFamily', '') ||
    editorConfig.get<string>('fontFamily', '') ||
    DEFAULT_OPTIONS.fontFamily;

  const watermarkText = config.get<string>('watermark', '').trim();
  const watermarkPositionRaw = config.get<string>('watermarkPosition', 'bottom-right');
  const watermarkPosition: WatermarkPosition = WATERMARK_POSITIONS.some(
    (position) => position.id === watermarkPositionRaw,
  )
    ? (watermarkPositionRaw as WatermarkPosition)
    : 'bottom-right';

  const backgroundId = findBackground(config.get<string>('defaultBackground', 'editor')).id;
  const frame = findFrame(config.get<string>('defaultFrame', 'basic') as FrameStyle).id;
  const ratio = findRatio(config.get<string>('defaultRatio', 'auto') as RatioId).id;

  const options: RenderOptions = {
    ...DEFAULT_OPTIONS,
    fontFamily,
    fontSize,
    lineHeight,
    padding: Math.max(0, numberOf(config.get('padding'), DEFAULT_OPTIONS.padding)),
    margin: Math.max(0, numberOf(config.get('margin'), DEFAULT_OPTIONS.margin)),
    showLineNumbers: config.get<boolean>('showLineNumbers', true) !== false,
    backgroundId,
    frame,
    ratio,
    title: path.basename(document.fileName) || 'untitled',
    shadow: true,
    watermark: watermarkText
      ? {
          text: watermarkText,
          position: watermarkPosition,
          color: theme.kind === 'dark' ? '#ffffff' : '#000000',
          fontSize: Math.max(12, Math.round(fontSize * 0.9)),
          opacity: 0.55,
        }
      : null,
  };

  return {
    document: {
      languageId: document.languageId,
      languageName: document.languageId,
      lines: snapLines,
    },
    options,
    theme,
    fileName: path.basename(document.fileName) || 'snapshot',
    languageId: document.languageId,
    startLine: start,
    endLine: Math.min(end, document.lineCount - 1),
  };
}
