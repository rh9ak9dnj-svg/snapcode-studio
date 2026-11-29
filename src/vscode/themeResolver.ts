import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';

import {
  buildTokenTheme,
  EditorColors,
  fallbackTokenTheme,
  loadThemeFile,
  pickEditorColors,
  TokenTheme,
} from '../core/theme';

export interface ActiveTheme {
  tokenTheme: TokenTheme;
  editor: EditorColors;
  kind: 'dark' | 'light';
  /** Where the colours came from, shown in the status output. */
  source: string;
  themeName: string;
}

interface ThemeContribution {
  id?: string;
  label?: string;
  uiTheme?: string;
  path?: string;
}

interface ThemeCandidate {
  extensionPath: string;
  entry: ThemeContribution;
}

let cache: { name: string; kind: string; theme: ActiveTheme } | undefined;

export function activeThemeName(): string {
  return vscode.workspace.getConfiguration('workbench').get<string>('colorTheme') ?? '';
}

function activeKind(): 'dark' | 'light' {
  return vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.Light ? 'light' : 'dark';
}

function themeCandidates(): ThemeCandidate[] {
  const candidates: ThemeCandidate[] = [];
  for (const extension of vscode.extensions.all) {
    const contributes = (extension.packageJSON as { contributes?: { themes?: unknown } } | undefined)
      ?.contributes;
    const themes = contributes?.themes;
    if (!Array.isArray(themes)) continue;
    for (const entry of themes as ThemeContribution[]) {
      if (entry && typeof entry.path === 'string') {
        candidates.push({ extensionPath: extension.extensionPath, entry });
      }
    }
  }
  return candidates;
}

function themeFile(candidate: ThemeCandidate): string {
  const themePath = candidate.entry.path ?? '';
  return path.isAbsolute(themePath) ? themePath : path.join(candidate.extensionPath, themePath);
}

function fallback(kind: 'dark' | 'light', reason: string): ActiveTheme {
  return {
    tokenTheme: fallbackTokenTheme(kind),
    editor: pickEditorColors({}),
    kind,
    source: reason,
    themeName: activeThemeName() || 'default',
  };
}

export function loadActiveTheme(force = false): ActiveTheme {
  const name = activeThemeName();
  const kind = activeKind();
  if (!force && cache && cache.name === name && cache.kind === kind) {
    return cache.theme;
  }

  let theme: ActiveTheme;
  try {
    const candidates = themeCandidates();
    const lower = name.toLowerCase();
    let match = candidates.find((c) => (c.entry.id ?? '').toLowerCase() === lower);
    if (!match) {
      match = candidates.find((c) => (c.entry.label ?? '').toLowerCase() === lower);
    }
    if (!match) {
      // VS Code's built-in themes are labelled "Dark Modern" while the setting
      // can read "Default Dark Modern".
      match = candidates.find(
        (c) =>
          (c.entry.label ?? '').length > 3 &&
          (lower === `default ${(c.entry.label ?? '').toLowerCase()}` ||
            lower === `${(c.entry.label ?? '').toLowerCase()} default`),
      );
    }
    if (!match) {
      theme = fallback(kind, 'no matching theme file');
    } else {
      const file = themeFile(match);
      const { theme: raw, tokenColorEntries } = loadThemeFile(file, (p) => fs.readFileSync(p, 'utf8'));
      const themeKind: 'dark' | 'light' =
        raw.type === 'light' || match.entry.uiTheme === 'vs'
          ? 'light'
          : raw.type === 'dark' || match.entry.uiTheme === 'vs-dark' || match.entry.uiTheme === 'hc-black'
            ? 'dark'
            : kind;
      const colors = raw.colors ?? {};
      const editor = pickEditorColors(colors);
      theme = {
        tokenTheme: buildTokenTheme(
          tokenColorEntries,
          colors,
          raw.name ?? match.entry.label ?? name,
          themeKind,
        ),
        editor,
        kind: themeKind,
        source: file,
        themeName: match.entry.label ?? name,
      };
    }
  } catch (error) {
    console.warn('[snapcode] could not read the active theme, using fallback colours', error);
    theme = fallback(kind, `theme read failed: ${String(error)}`);
  }

  cache = { name, kind, theme };
  return theme;
}

export function invalidateThemeCache(): void {
  cache = undefined;
}
