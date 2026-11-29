/**
 * Text normalisation for captured selections.
 *
 * The goal: what you see in the editor is what you get in the image.
 *  - Windows / old-Mac line endings become plain "\n" line boundaries.
 *  - Tabs are expanded to spaces on tab stops so indentation never collapses.
 *  - Trailing whitespace is removed (it would only widen the image).
 *  - The common leading indentation of the block is removed by default, which
 *    is what makes a nested snippet look right on its own.
 */

export function splitLines(text: string): string[] {
  return text.replace(/\r\n?/g, '\n').split('\n');
}

/** Expand tabs to spaces using the editor's tab size, keeping visual columns. */
export function expandTabs(line: string, tabSize: number): string {
  if (!line.includes('\t')) {
    return line;
  }
  const size = Math.max(1, Math.floor(tabSize) || 1);
  let out = '';
  let column = 0;
  for (const char of line) {
    if (char === '\t') {
      const spaces = size - (column % size);
      out += ' '.repeat(spaces);
      column += spaces;
    } else {
      out += char;
      column += 1;
    }
  }
  return out;
}

export function stripTrailingWhitespace(line: string): string {
  return line.replace(/[ \t\u00a0]+$/u, '');
}

export function countLeadingSpaces(line: string): number {
  const match = /^ */.exec(line);
  return match ? match[0].length : 0;
}

export function isBlank(line: string): boolean {
  return line.trim().length === 0;
}

/** Remove the smallest common leading indentation of all non-blank lines. */
export function dedentLines(lines: string[]): string[] {
  let common = Number.POSITIVE_INFINITY;
  for (const line of lines) {
    if (isBlank(line)) {
      continue;
    }
    common = Math.min(common, countLeadingSpaces(line));
  }
  if (!Number.isFinite(common) || common === 0) {
    return lines;
  }
  return lines.map((line) => (isBlank(line) ? '' : line.slice(common)));
}

/** Drop blank lines at the very beginning and end of the block. */
export function trimBlankEdges(lines: string[]): string[] {
  let start = 0;
  let end = lines.length;
  while (start < end && isBlank(lines[start])) {
    start += 1;
  }
  while (end > start && isBlank(lines[end - 1])) {
    end -= 1;
  }
  return lines.slice(start, end);
}

export interface NormalizeOptions {
  tabSize: number;
  dedent?: boolean;
  trimTrailingWhitespace?: boolean;
  trimBlankLines?: boolean;
}

export function normalizeLines(rawLines: string[], options: NormalizeOptions): string[] {
  const tabSize = Math.max(1, Math.floor(options.tabSize) || 1);
  let lines = rawLines.map((line) => expandTabs(line.replace(/\r$/, ''), tabSize));
  if (options.trimTrailingWhitespace !== false) {
    lines = lines.map(stripTrailingWhitespace);
  }
  if (options.dedent !== false) {
    lines = dedentLines(lines);
  }
  if (options.trimBlankLines !== false) {
    lines = trimBlankEdges(lines);
  }
  return lines;
}

/** Expand tabs for a text that may contain several lines. */
export function expandTabsInText(text: string, tabSize: number): string {
  return splitLines(text)
    .map((line) => expandTabs(line, tabSize))
    .join('\n');
}

/** Longest line length in characters, after tab expansion. */
export function widestLine(lines: string[]): number {
  let width = 0;
  for (const line of lines) {
    width = Math.max(width, line.length);
  }
  return width;
}

export function formatFileName(
  pattern: string,
  details: { date: Date; name: string; lang: string },
): string {
  const d = details.date;
  const pad = (n: number, width = 2) => String(n).padStart(width, '0');
  const replacements: Record<string, string> = {
    yyyy: String(d.getFullYear()),
    MM: pad(d.getMonth() + 1),
    dd: pad(d.getDate()),
    HH: pad(d.getHours()),
    mm: pad(d.getMinutes()),
    ss: pad(d.getSeconds()),
    name: details.name,
    lang: details.lang,
  };
  const safePattern = pattern && pattern.trim() ? pattern : 'snapcode-{yyyy}{MM}{dd}-{HH}{mm}{ss}';
  const expanded = safePattern.replace(/\{([^{}]+)\}/g, (match, inner: string) => {
    let replaced = inner;
    for (const [key, value] of Object.entries(replacements)) {
      replaced = replaced.split(key).join(value);
    }
    return replaced === inner ? match : replaced;
  });
  const cleaned = expanded
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || `snapcode-${d.getTime()}`;
}
