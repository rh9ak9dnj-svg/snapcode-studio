/**
 * Theme resolution: turns a VS Code colour theme (JSONC, with `include` chains)
 * into a lookup table from TextMate-like scope stacks to colours.
 *
 * The editor colours (background, foreground, line numbers) are also read from
 * the theme, but the webview prefers VS Code's own `--vscode-*` CSS variables
 * when they exist, so the image always matches exactly what is on screen.
 */

import { SnapLine, SnapToken } from './model';
import { RawToken } from './tokenizer';

export interface ThemeRule {
  /** Every selector in a comma separated list, split into scope parts. */
  selectors: string[][];
  foreground?: string;
  fontStyle?: string;
  order: number;
}

export interface TokenTheme {
  name: string;
  colors: Record<string, string>;
  rules: ThemeRule[];
  /** The kind of editor theme this came from, used for fallbacks. */
  kind: 'dark' | 'light';
}

export interface TokenStyle {
  color?: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
}

export interface EditorColors {
  background: string;
  foreground: string;
  lineNumber: string;
  lineNumberActive: string;
  border: string;
  titleBar: string;
  shadow: string;
}

export interface RawThemeFile {
  name?: string;
  type?: string;
  include?: string;
  colors?: Record<string, string>;
  tokenColors?: unknown;
  semanticHighlighting?: boolean;
}

/** Remove `//` and block comments plus trailing commas from JSONC. */
export function stripJsonComments(input: string): string {
  let out = '';
  let i = 0;
  let inString = false;
  let quote = '';
  while (i < input.length) {
    const ch = input[i];
    if (inString) {
      out += ch;
      if (ch === '\\') {
        out += input[i + 1] ?? '';
        i += 2;
        continue;
      }
      if (ch === quote) {
        inString = false;
      }
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = true;
      quote = ch;
      out += ch;
      i += 1;
      continue;
    }
    if (input.startsWith('//', i)) {
      while (i < input.length && input[i] !== '\n') i += 1;
      continue;
    }
    if (input.startsWith('/*', i)) {
      const close = input.indexOf('*/', i + 2);
      i = close === -1 ? input.length : close + 2;
      continue;
    }
    out += ch;
    i += 1;
  }
  return removeTrailingCommas(out);
}

function removeTrailingCommas(input: string): string {
  let out = '';
  let inString = false;
  let quote = '';
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (inString) {
      out += ch;
      if (ch === '\\') {
        out += input[i + 1] ?? '';
        i += 1;
        continue;
      }
      if (ch === quote) inString = false;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = true;
      quote = ch;
      out += ch;
      continue;
    }
    if (ch === ',') {
      let j = i + 1;
      while (j < input.length && /\s/.test(input[j])) j += 1;
      if (input[j] === '}' || input[j] === ']') {
        continue;
      }
    }
    out += ch;
  }
  return out;
}

export function parseRawTheme(text: string): RawThemeFile {
  return JSON.parse(stripJsonComments(text)) as RawThemeFile;
}

/** Recursively resolve a theme file and its `include` chain. */
export function loadThemeFile(
  path: string,
  readFile: (path: string) => string,
  depth = 0,
): { theme: RawThemeFile; tokenColorEntries: unknown[]; path: string } {
  if (depth > 12) {
    throw new Error('theme include chain is too deep');
  }
  const raw = parseRawTheme(readFile(path));
  let merged: RawThemeFile = { ...raw };
  let tokenColorEntries: unknown[] = [];

  if (raw.include) {
    const parentPath = resolveRelativePath(path, raw.include);
    const parent = loadThemeFile(parentPath, readFile, depth + 1);
    merged = {
      ...parent.theme,
      ...raw,
      colors: { ...(parent.theme.colors ?? {}), ...(raw.colors ?? {}) },
    };
    tokenColorEntries = [...parent.tokenColorEntries];
  }

  const tokenColors = raw.tokenColors;
  if (Array.isArray(tokenColors)) {
    tokenColorEntries = [...tokenColorEntries, ...tokenColors];
  } else if (typeof tokenColors === 'string') {
    const colorsPath = resolveRelativePath(path, tokenColors);
    const parsed = JSON.parse(stripJsonComments(readFile(colorsPath))) as unknown;
    if (Array.isArray(parsed)) {
      tokenColorEntries = [...tokenColorEntries, ...parsed];
    }
  }

  return { theme: merged, tokenColorEntries, path };
}

function resolveRelativePath(base: string, relative: string): string {
  if (/^([a-zA-Z]:)?[\\/]/.test(relative)) {
    return relative;
  }
  const separator = base.includes('\\') && !base.includes('/') ? '\\' : '/';
  const parts = base.split(/[\\/]/);
  parts.pop();
  for (const segment of relative.split(/[\\/]/)) {
    if (segment === '..') {
      parts.pop();
    } else if (segment !== '.' && segment !== '') {
      parts.push(segment);
    }
  }
  return parts.join(separator);
}

export function parseTokenColors(entries: unknown[], startOrder = 0): ThemeRule[] {
  const rules: ThemeRule[] = [];
  let order = startOrder;
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const settings = (record.settings ?? {}) as Record<string, unknown>;
    const foreground = typeof settings.foreground === 'string' ? settings.foreground : undefined;
    const fontStyle = typeof settings.fontStyle === 'string' ? settings.fontStyle : undefined;
    if (!foreground && !fontStyle) continue;
    const scopeField = record.scope;
    const scopes: string[] = Array.isArray(scopeField)
      ? scopeField.filter((s): s is string => typeof s === 'string')
      : typeof scopeField === 'string'
        ? [scopeField]
        : [''];
    const selectors = scopes
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
      .map((s) => s.split(/\s+/));
    rules.push({ selectors: selectors.length ? selectors : [[]], foreground, fontStyle, order });
    order += 1;
  }
  return rules;
}

function scopeSpecificity(selector: string): number {
  return selector.split('.').length;
}

function scopeNameMatches(selector: string, scopeName: string): boolean {
  return scopeName === selector || scopeName.startsWith(`${selector}.`);
}

/** 0..n score for a single selector against a scope stack, or null. */
export function matchSelector(selector: string[], scope: string[]): number | null {
  if (scope.length === 0) {
    return selector.length === 0 ? 0 : null;
  }
  if (selector.length === 0) {
    return 0;
  }
  const lastSelector = selector[selector.length - 1];
  const lastScope = scope[scope.length - 1];
  if (!scopeNameMatches(lastSelector, lastScope)) {
    return null;
  }
  let score = scopeSpecificity(lastSelector);
  let index = scope.length - 1;
  for (let p = selector.length - 2; p >= 0; p -= 1) {
    let found = -1;
    for (let s = index - 1; s >= 0; s -= 1) {
      if (scopeNameMatches(selector[p], scope[s])) {
        found = s;
        break;
      }
    }
    if (found === -1) {
      return null;
    }
    score += scopeSpecificity(selector[p]) * 100;
    index = found;
  }
  return score;
}

export function resolveScopeStyle(rules: ThemeRule[], scope: string[]): TokenStyle {
  let best: ThemeRule | null = null;
  let bestScore = -1;
  for (const rule of rules) {
    for (const selector of rule.selectors) {
      const score = matchSelector(selector, scope);
      if (score === null) continue;
      if (score > bestScore || (score === bestScore && best && rule.order >= best.order)) {
        best = rule;
        bestScore = score;
      }
    }
  }
  const fontStyle = best?.fontStyle ?? '';
  return {
    color: best?.foreground,
    bold: /\bbold\b/.test(fontStyle),
    italic: /\bitalic\b/.test(fontStyle),
    underline: /\bunderline\b/.test(fontStyle),
  };
}

export function pickEditorColors(colors: Record<string, string>): EditorColors {
  const get = (key: string, fallback: string) => colors[key] ?? fallback;
  const background = get('editor.background', '#1e1e1e');
  const foreground = get('editor.foreground', '#d4d4d4');
  return {
    background,
    foreground,
    lineNumber: get('editorLineNumber.foreground', withAlpha(foreground, 0.45)),
    lineNumberActive: get('editorLineNumber.activeForeground', foreground),
    border: get('window.activeBorder', get('editorGroup.border', withAlpha('#ffffff', 0.12))),
    titleBar: get('titleBar.activeBackground', background),
    shadow: withAlpha('#000000', 0.45),
  };
}

export function withAlpha(hex: string, alpha: number): string {
  const normalized = hex.trim();
  if (/^#([0-9a-fA-F]{3})$/.test(normalized)) {
    const r = parseInt(normalized[1] + normalized[1], 16);
    const g = parseInt(normalized[2] + normalized[2], 16);
    const b = parseInt(normalized[3] + normalized[3], 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (/^#([0-9a-fA-F]{6})$/.test(normalized)) {
    const r = parseInt(normalized.slice(1, 3), 16);
    const g = parseInt(normalized.slice(3, 5), 16);
    const b = parseInt(normalized.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return normalized;
}

export function buildTokenTheme(
  entries: unknown[],
  colors: Record<string, string>,
  name: string,
  kind: 'dark' | 'light',
): TokenTheme {
  return { name, colors, rules: parseTokenColors(entries), kind };
}

/** Fallback palette used when the active theme file cannot be located. */
export function fallbackTokenTheme(kind: 'dark' | 'light'): TokenTheme {
  const dark: [string, string][] = [
    ['comment', '#6a9955'],
    ['string', '#ce9178'],
    ['constant.numeric', '#b5cea8'],
    ['constant.language', '#569cd6'],
    ['keyword', '#569cd6'],
    ['storage.type', '#569cd6'],
    ['keyword.operator', '#d4d4d4'],
    ['entity.name.function', '#dcdcaa'],
    ['support.function', '#dcdcaa'],
    ['entity.name.type', '#4ec9b0'],
    ['entity.name.tag', '#569cd6'],
    ['entity.other.attribute-name', '#9cdcfe'],
    ['support.type.property-name', '#9cdcfe'],
    ['variable.other.property', '#9cdcfe'],
    ['variable', '#9cdcfe'],
    ['markup.heading', '#569cd6'],
    ['markup.bold', '#d4d4d4'],
    ['markup.italic', '#d4d4d4'],
    ['markup.inline.raw', '#ce9178'],
    ['markup.underline.link', '#3794ff'],
    ['string.regexp', '#d16969'],
    ['meta.decorator', '#dcdcaa'],
  ];
  const light: [string, string][] = [
    ['comment', '#008000'],
    ['string', '#a31515'],
    ['constant.numeric', '#098658'],
    ['constant.language', '#0000ff'],
    ['keyword', '#0000ff'],
    ['storage.type', '#0000ff'],
    ['entity.name.function', '#795e26'],
    ['entity.name.type', '#267f99'],
    ['entity.name.tag', '#800000'],
    ['entity.other.attribute-name', '#e50000'],
    ['support.type.property-name', '#0451a5'],
    ['variable.other.property', '#0451a5'],
    ['markup.heading', '#800000'],
    ['markup.underline.link', '#0451a5'],
    ['string.regexp', '#811f3f'],
  ];
  const table = kind === 'dark' ? dark : light;
  const entries = table.map(([scope, foreground]) => ({ scope, settings: { foreground } }));
  const colors: Record<string, string> =
    kind === 'dark'
      ? { 'editor.background': '#1e1e1e', 'editor.foreground': '#d4d4d4' }
      : { 'editor.background': '#ffffff', 'editor.foreground': '#000000' };
  return buildTokenTheme(entries, colors, 'SnapCode default', kind);
}

/** Attach resolved colours to raw tokens and pair them with line numbers. */
export function colorizeLines(
  tokenLines: RawToken[][],
  theme: TokenTheme,
  firstLineNumber: number,
  defaultForeground?: string,
): SnapLine[] {
  return tokenLines.map((tokens, index) => {
    const snapTokens: SnapToken[] = tokens.map((token) => {
      const style = resolveScopeStyle(theme.rules, token.scope);
      const resolved: SnapToken = { text: token.text, scope: token.scope };
      const color = style.color ?? defaultForeground;
      if (color) resolved.color = color;
      if (style.bold) resolved.bold = true;
      if (style.italic) resolved.italic = true;
      return resolved;
    });
    return { number: firstLineNumber + index, tokens: snapTokens };
  });
}
