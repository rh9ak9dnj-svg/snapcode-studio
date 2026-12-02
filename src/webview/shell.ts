/**
 * The studio's HTML shell. Kept apart from the panel so the exact markup can be
 * exercised in a DOM smoke test (webview/main.ts expects these element ids).
 */

export interface ShellOptions {
  cspSource: string;
  nonce: string;
  styleUri: string;
  scriptUri: string;
  /** Separate bundle that carries jsPDF; fetched only for PDF export. */
  pdfUri?: string;
}

export function webviewShell(options: ShellOptions): string {
  const { cspSource, nonce, styleUri, scriptUri } = options;
  const pdfUri = options.pdfUri ?? 'pdf.js';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob: ${cspSource}; style-src ${cspSource} 'unsafe-inline'; font-src ${cspSource} data:; script-src 'nonce-${nonce}';" />
<link rel="stylesheet" href="${styleUri}" />
<title>SnapCode Studio</title>
</head>
<body>
<div id="app" class="app" data-pdf-src="${pdfUri}">
  <header class="toolbar">
    <div class="brand"><span class="brand-mark"></span><span>SnapCode Studio</span><span id="plan-badge" class="badge">Free</span></div>
    <div class="toolbar-spacer"></div>
    <div class="zoom" role="group" aria-label="Zoom">
      <button id="zoom-out" class="icon-button" title="Zoom out">−</button>
      <span id="zoom-label">100%</span>
      <button id="zoom-in" class="icon-button" title="Zoom in">+</button>
      <button id="zoom-fit" class="ghost-button" title="Fit to window">Fit</button>
    </div>
  </header>
  <main class="workspace">
    <section class="stage" id="stage">
      <div class="checker" aria-hidden="true"></div>
      <div class="stage-inner">
        <img id="preview" alt="SnapCode preview" draggable="false" />
      </div>
      <div class="stage-message" id="stage-message">Rendering…</div>
    </section>
    <aside class="sidebar" aria-label="Studio controls">
      <div id="upsell" class="upsell" hidden></div>
      <section class="panel">
        <h2 class="panel-title">Background</h2>
        <div id="background-list" class="chip-list"></div>
        <div class="inline-row">
          <label class="color-pick" for="custom-color" title="Custom background colour (Pro)">
            <input id="custom-color" type="color" value="#1f6feb" aria-label="Custom background colour" />
            <span>Custom</span>
          </label>
          <input id="custom-hex" type="text" maxlength="7" placeholder="#1f6feb" aria-label="Custom background hex" />
          <label class="toggle-inline" title="Transparent background (Pro)">
            <input id="transparent-toggle" type="checkbox" />
            <span>Transparent</span>
          </label>
        </div>
      </section>
      <section class="panel">
        <h2 class="panel-title">Layout</h2>
        <div class="grid-2">
          <label class="field"><span>Frame</span><select id="frame-select"></select></label>
          <label class="field"><span>Size</span><select id="ratio-select"></select></label>
          <label class="field"><span>Export</span><select id="scale-select"></select></label>
          <label class="field field-switch"><span>Line numbers</span>
            <span class="switch"><input id="line-numbers" type="checkbox" /><span></span></span>
          </label>
        </div>
        <label class="field"><span>Window title</span>
          <span class="inline-row">
            <input id="title-text" type="text" maxlength="60" placeholder="file name" />
            <span class="toggle-inline" title="Show the title in the window bar">
              <input id="title-toggle" type="checkbox" checked />
              <span>Show</span>
            </span>
          </span>
        </label>
      </section>
      <section class="panel">
        <h2 class="panel-title">Highlight lines <span class="pro-tag">Pro</span></h2>
        <input id="highlight-input" type="text" placeholder="3, 5-8 · or click a line" aria-label="Highlight lines" />
        <div id="highlight-chips" class="chip-list line-chips"></div>
      </section>
      <section class="panel">
        <h2 class="panel-title">Watermark <span class="pro-tag">Pro</span></h2>
        <div class="inline-row">
          <input id="watermark-text" type="text" placeholder="your handle · Pro" maxlength="40" readonly />
          <select id="watermark-position" aria-label="Watermark position"></select>
        </div>
      </section>
      <section class="panel">
        <h2 class="panel-title">Brand presets <span class="pro-tag">Pro</span></h2>
        <div class="inline-row">
          <input id="template-name" type="text" maxlength="40" placeholder="Preset name" aria-label="Preset name" />
          <button id="template-save" class="ghost-button" title="Save the current style as a preset">Save</button>
        </div>
        <div class="inline-row">
          <select id="template-select" aria-label="Saved presets"></select>
          <button id="template-apply" class="ghost-button">Apply</button>
          <button id="template-delete" class="ghost-button icon-button" title="Delete preset">✕</button>
        </div>
        <div class="inline-row preset-share">
          <button id="template-copy" class="ghost-button" title="Copy this look as JSON — paste it to a teammate, a README or a ticket">Copy preset</button>
          <button id="template-import" class="ghost-button" title="Paste a preset JSON from a teammate and apply it">Import</button>
        </div>
      </section>
      <footer class="export">
        <button id="copy" class="primary" title="Copy PNG (Ctrl/Cmd+C)">Copy PNG</button>
        <button id="save-png" class="secondary" title="Save PNG (Ctrl/Cmd+S)">Save PNG</button>
        <button id="save-svg" class="secondary">SVG<span class="pro-tag">Pro</span></button>
        <button id="save-pdf" class="secondary">PDF<span class="pro-tag">Pro</span></button>
        <button id="save-set" class="secondary wide" title="Save every feed size at once — 1080×1350, 1080×1080, 1200×630 and 1920×1080">All sizes<span class="pro-tag">Pro</span></button>
        <div id="export-hint" class="export-hint" hidden></div>
      </footer>
    </aside>
  </main>
  <div id="toast" class="toast" hidden></div>
</div>
<script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
}
