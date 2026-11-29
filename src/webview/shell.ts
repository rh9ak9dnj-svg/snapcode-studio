/**
 * The studio's HTML shell. Kept apart from the panel so the exact markup can be
 * exercised in a DOM smoke test (webview/main.ts expects these element ids).
 */

export interface ShellOptions {
  cspSource: string;
  nonce: string;
  styleUri: string;
  scriptUri: string;
}

export function webviewShell(options: ShellOptions): string {
  const { cspSource, nonce, styleUri, scriptUri } = options;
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
<div id="app" class="app">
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
  <main class="stage" id="stage">
    <div class="checker"></div>
    <img id="preview" alt="SnapCode preview" draggable="false" />
    <div class="stage-message" id="stage-message">Rendering…</div>
  </main>
  <footer class="controls">
    <div class="control-row">
      <div class="field">
        <label>Background</label>
        <div id="background-list" class="chip-list"></div>
      </div>
      <div class="field field-compact">
        <label>Frame</label>
        <select id="frame-select"></select>
      </div>
      <div class="field field-compact">
        <label>Ratio</label>
        <select id="ratio-select"></select>
      </div>
      <div class="field field-compact">
        <label>Line numbers</label>
        <label class="switch"><input id="line-numbers" type="checkbox" /><span></span></label>
      </div>
    </div>
    <div class="control-row">
      <div class="field watermark-field">
        <label>Watermark <span class="pro-tag">Pro</span></label>
        <div class="watermark-controls">
          <input id="watermark-text" type="text" placeholder="your handle" maxlength="40" />
          <select id="watermark-position" aria-label="Watermark position"></select>
        </div>
      </div>
      <div class="field field-compact">
        <label>Export size</label>
        <select id="scale-select"></select>
      </div>
      <div class="actions">
        <button id="copy" class="primary">Copy PNG</button>
        <button id="save-png" class="secondary">Save PNG</button>
        <button id="save-svg" class="secondary">Save SVG<span class="pro-tag">Pro</span></button>
        <button id="save-pdf" class="secondary">Save PDF<span class="pro-tag">Pro</span></button>
      </div>
    </div>
    <div id="upsell" class="upsell" hidden></div>
  </footer>
  <div id="toast" class="toast" hidden></div>
</div>
<script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
}
