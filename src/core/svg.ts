/**
 * SVG renderer. The same SVG is used for the live preview, for PNG
 * rasterisation inside the webview and for the vector (.svg) export, so what
 * the user sees is exactly what they get.
 *
 * `idPrefix` keeps the gradient/clip/shadow ids unique when several snapshots
 * are composed into one document (marketing assets, docs).
 */

import { gradientVector, Layout } from './layout';

const MAC_TRAFFIC_LIGHTS = ['#ff5f57', '#febc2e', '#28c840'];

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatNumber(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function textElement(
  x: number,
  y: number,
  content: string,
  options: {
    fill: string;
    fontSize: number;
    bold?: boolean;
    italic?: boolean;
    anchor?: 'start' | 'middle' | 'end';
    opacity?: number;
    letterSpacing?: number;
    /** Written on every <text> so nested/composed documents keep the code font. */
    family?: string;
  },
): string {
  const attributes = [
    `x="${formatNumber(x)}"`,
    `y="${formatNumber(y)}"`,
  ];
  if (options.family) attributes.push(`font-family="${escapeXml(options.family)}"`);
  attributes.push(
    `fill="${escapeXml(options.fill)}"`,
    `font-size="${formatNumber(options.fontSize)}"`,
  );
  if (options.bold) attributes.push('font-weight="700"');
  if (options.italic) attributes.push('font-style="italic"');
  if (options.anchor && options.anchor !== 'start') attributes.push(`text-anchor="${options.anchor}"`);
  if (options.opacity !== undefined) attributes.push(`opacity="${options.opacity}"`);
  if (options.letterSpacing) attributes.push(`letter-spacing="${options.letterSpacing}"`);
  return `<text ${attributes.join(' ')} xml:space="preserve">${escapeXml(content)}</text>`;
}

function renderChrome(layout: Layout): string {
  const { window } = layout;
  const top = window.y;
  const left = window.x;
  const width = window.width;
  const height = window.chromeHeight;
  if (height <= 0) {
    return '';
  }
  const parts: string[] = [];
  parts.push(
    `<rect x="${formatNumber(left)}" y="${formatNumber(top)}" width="${formatNumber(width)}" height="${formatNumber(height)}" fill="${escapeXml(layout.theme.titleBar)}"/>`,
  );
  if (layout.frame === 'macos') {
    const radius = 6;
    const centerY = top + height / 2;
    MAC_TRAFFIC_LIGHTS.forEach((color, index) => {
      const cx = left + 22 + index * 20;
      parts.push(
        `<circle cx="${formatNumber(cx)}" cy="${formatNumber(centerY)}" r="${radius}" fill="${color}"/>`,
      );
    });
    if (layout.title) {
      parts.push(
        textElement(left + width / 2, centerY + 4, layout.title, {
          fill: layout.theme.lineNumber,
          fontSize: 12.5,
          anchor: 'middle',
          family: layout.fontFamily,
        }),
      );
    }
  } else if (layout.frame === 'windows') {
    const centerY = top + height / 2;
    if (layout.title) {
      parts.push(
        textElement(left + 16, centerY + 4, layout.title, {
          fill: layout.theme.lineNumber,
          fontSize: 12.5,
          family: layout.fontFamily,
        }),
      );
    }
    const iconColor = layout.theme.lineNumber;
    const right = left + width - 18;
    // Minimise, maximise, close glyphs.
    parts.push(
      `<line x1="${formatNumber(right - 44)}" y1="${formatNumber(centerY + 1)}" x2="${formatNumber(right - 34)}" y2="${formatNumber(centerY + 1)}" stroke="${escapeXml(iconColor)}" stroke-width="1.2"/>`,
    );
    parts.push(
      `<rect x="${formatNumber(right - 23)}" y="${formatNumber(centerY - 5)}" width="10" height="10" fill="none" stroke="${escapeXml(iconColor)}" stroke-width="1.2"/>`,
    );
    parts.push(
      `<line x1="${formatNumber(right - 8)}" y1="${formatNumber(centerY - 5)}" x2="${formatNumber(right + 2)}" y2="${formatNumber(centerY + 5)}" stroke="${escapeXml(iconColor)}" stroke-width="1.2"/>`,
      `<line x1="${formatNumber(right + 2)}" y1="${formatNumber(centerY - 5)}" x2="${formatNumber(right - 8)}" y2="${formatNumber(centerY + 5)}" stroke="${escapeXml(iconColor)}" stroke-width="1.2"/>`,
    );
  }
  // Hairline under the title bar.
  parts.push(
    `<line x1="${formatNumber(left)}" y1="${formatNumber(top + height)}" x2="${formatNumber(left + width)}" y2="${formatNumber(top + height)}" stroke="${escapeXml(layout.theme.border)}" stroke-width="1"/>`,
  );
  return parts.join('');
}

export function renderSvg(layout: Layout, idPrefix = 'snap'): string {
  const { window } = layout;
  const id = (name: string): string => `${idPrefix}-${name}`;
  const vector = gradientVector(layout.background.angle);
  const stops = layout.background.stops
    .map(
      (stop) =>
        `<stop offset="${Math.round(stop.offset * 10000) / 100}%" stop-color="${escapeXml(stop.color)}"/>`,
    )
    .join('');
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${layout.canvasWidth}" height="${layout.canvasHeight}" viewBox="0 0 ${layout.canvasWidth} ${layout.canvasHeight}" role="img" font-family="${escapeXml(layout.fontFamily)}" style="font-variant-ligatures:none">`,
  );
  parts.push('<defs>');
  if (layout.background.kind === 'gradient') {
    parts.push(
      `<linearGradient id="${id('bg')}" x1="${vector.x1}" y1="${vector.y1}" x2="${vector.x2}" y2="${vector.y2}">${stops}</linearGradient>`,
    );
  }
  if (layout.shadow && layout.background.kind !== 'transparent') {
    parts.push(
      `<filter id="${id('shadow')}" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="16" stdDeviation="22" flood-color="#000000" flood-opacity="0.35"/></filter>`,
    );
  }
  parts.push(
    `<clipPath id="${id('clip')}"><rect x="${formatNumber(window.x)}" y="${formatNumber(window.y)}" width="${formatNumber(window.width)}" height="${formatNumber(window.height)}" rx="${formatNumber(window.radius)}"/></clipPath>`,
  );
  parts.push('</defs>');

  // Background: gradient, one solid colour, or nothing at all (transparent).
  if (layout.background.kind === 'gradient') {
    parts.push(
      `<rect x="0" y="0" width="${layout.canvasWidth}" height="${layout.canvasHeight}" fill="url(#${id('bg')})"/>`,
    );
  } else if (layout.background.kind === 'solid') {
    parts.push(
      `<rect x="0" y="0" width="${layout.canvasWidth}" height="${layout.canvasHeight}" fill="${escapeXml(layout.background.color ?? '#000000')}"/>`,
    );
  }

  // Window body (shadow + rounded rectangle).
  const filter =
    layout.shadow && layout.background.kind !== 'transparent'
      ? ` filter="url(#${id('shadow')})"`
      : '';
  parts.push(
    `<g${filter}><rect x="${formatNumber(window.x)}" y="${formatNumber(window.y)}" width="${formatNumber(window.width)}" height="${formatNumber(window.height)}" rx="${formatNumber(window.radius)}" fill="${escapeXml(layout.theme.background)}"/></g>`,
  );

  const clipped: string[] = [];
  clipped.push(renderChrome(layout));

  // Highlight bands sit behind the text, across the full window width.
  if (layout.highlight) {
    for (const line of layout.lines) {
      if (!line.highlighted) continue;
      clipped.push(
        `<rect x="${formatNumber(window.x)}" y="${formatNumber(line.top)}" width="${formatNumber(window.width)}" height="${formatNumber(layout.lineHeight)}" fill="${escapeXml(layout.highlight.color)}"/>`,
      );
    }
  }

  const dim = layout.highlight ? layout.highlight.dimOpacity : undefined;

  // Code.
  for (const line of layout.lines) {
    if (line.number !== null) {
      clipped.push(
        textElement(line.numberX, line.baseline, line.number, {
          fill: layout.theme.lineNumber,
          fontSize: layout.fontSize * 0.92,
          anchor: 'end',
          opacity: line.dimmed ? dim : undefined,
          family: layout.fontFamily,
        }),
      );
    }
    for (const run of line.runs) {
      if (!run.text) continue;
      clipped.push(
        textElement(run.x, line.baseline, run.text, {
          fill: run.color,
          fontSize: layout.fontSize,
          bold: run.bold,
          italic: run.italic,
          opacity: line.dimmed ? dim : undefined,
          family: layout.fontFamily,
        }),
      );
    }
  }

  parts.push(`<g clip-path="url(#${id('clip')})">${clipped.join('')}</g>`);

  // Border on top of the content.
  if (window.borderWidth > 0) {
    parts.push(
      `<rect x="${formatNumber(window.x)}" y="${formatNumber(window.y)}" width="${formatNumber(window.width)}" height="${formatNumber(window.height)}" rx="${formatNumber(window.radius)}" fill="none" stroke="${escapeXml(layout.theme.border)}" stroke-width="${window.borderWidth}"/>`,
    );
  }

  if (layout.watermark) {
    parts.push(
      textElement(layout.watermark.x, layout.watermark.y, layout.watermark.text, {
        fill: layout.watermark.color,
        fontSize: layout.watermark.fontSize,
        anchor: layout.watermark.anchor,
        opacity: layout.watermark.opacity,
        family: layout.fontFamily,
      }),
    );
  }

  parts.push('</svg>');
  return parts.join('');
}
