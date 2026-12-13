import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';

import { BACKGROUNDS, FRAMES, RATIOS, WatermarkPosition, WATERMARK_POSITIONS } from '../src/core/model';
import { webviewShell } from '../src/webview/shell';
import { buildBundles } from './helpers/build';

const bundles = buildBundles();

interface Posted {
  type: string;
  payload?: unknown;
}

function createStudio(plan: { pro: boolean; licensingConfigured?: boolean; checkoutAvailable?: boolean }) {
  const html = webviewShell({
    cspSource: 'vscode-webview://test',
    nonce: 'test-nonce',
    styleUri: 'studio.css',
    scriptUri: 'studio.js',
  }).replace(/<script[^>]*><\/script>/, '');

  const dom = new JSDOM(html, { url: 'https://localhost/', pretendToBeVisual: true, runScripts: 'outside-only' });
  const { window } = dom;
  const posted: Posted[] = [];

  // jsdom has no canvas implementation; SnapCode falls back to ratio metrics.
  Object.defineProperty(window.HTMLCanvasElement.prototype, 'getContext', {
    value: () => null,
    configurable: true,
  });
  (window as unknown as { acquireVsCodeApi: () => unknown }).acquireVsCodeApi = () => ({
    postMessage: (message: Posted) => posted.push(message),
    getState: () => ({}),
    setState: () => undefined,
  });

  window.eval(bundles.webviewCode);

  const load = (patch: Record<string, unknown> = {}) => {
    window.dispatchEvent(
      new window.MessageEvent('message', {
        data: {
          type: 'load',
          payload: {
            capture: {
              document: {
                languageId: 'typescript',
                languageName: 'typescript',
                lines: [
                  {
                    number: 1,
                    tokens: [{ text: '// hello', scope: ['comment.line'], color: '#6A9955' }],
                  },
                  {
                    number: 2,
                    tokens: [
                      { text: 'const', scope: ['storage.type'], color: '#569CD6' },
                      { text: ' x', scope: [], color: '#CCCCCC' },
                      { text: ' = ', scope: [], color: '#CCCCCC' },
                      { text: '1', scope: [], color: '#B5CEA8' },
                      { text: ';', scope: [], color: '#CCCCCC' },
                    ],
                  },
                ],
              },
              fileName: 'demo.ts',
              languageId: 'typescript',
            },
            options: {
              fontFamily: 'Liberation Mono',
              fontSize: 14,
              lineHeight: 21,
              padding: 20,
              margin: 24,
              showLineNumbers: true,
              backgroundId: 'editor',
              frame: 'basic',
              ratio: 'auto',
              title: 'demo.ts',
              shadow: true,
              watermark: null,
            },
            theme: {
              background: '#1F1F1F',
              foreground: '#CCCCCC',
              lineNumber: '#6E7681',
              border: 'rgba(255,255,255,0.1)',
              titleBar: '#181818',
              shadow: 'rgba(0,0,0,0.4)',
              kind: 'dark',
              name: 'Dark Modern',
            },
            presets: {
              backgrounds: BACKGROUNDS,
              frames: FRAMES,
              ratios: RATIOS,
              watermarkPositions: WATERMARK_POSITIONS,
            },
            plan: {
              pro: plan.pro,
              priceLabel: '$9',
              priceNote: 'one-time',
              checkoutAvailable: plan.checkoutAvailable !== false,
              licensingConfigured: plan.licensingConfigured !== false,
            },
            meta: { appName: 'Visual Studio Code', fileName: 'demo.ts' },
            autoCopy: false,
            ...patch,
          },
        },
      }),
    );
  };

  const document = window.document;
  return { window, document, posted, load };
}

test('the webview boots, signals ready and renders an SVG preview', async () => {
  const studio = createStudio({ pro: false });
  // Wait for the boot message instead of one macrotask: under load the module's init can
  // finish after a 0ms timer, which used to fail this test and cascade through the file (1 in 6 runs).
  const deadline = Date.now() + 5000;
  while (!studio.posted.some((message) => message.type === 'ready') && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.ok(studio.posted.some((message) => message.type === 'ready'));

  studio.load();
  const preview = studio.document.getElementById('preview') as HTMLImageElement;
  assert.match(preview.src, /^data:image\/svg\+xml/);
  const svg = decodeURIComponent(preview.src.split(',')[1]);
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, /fill="#6A9955"/);
  assert.match(svg, /fill="#569CD6"/);
  assert.ok(svg.includes('// hello'));
  assert.match(svg, /font-family="Liberation Mono"/);
});

test('the webview builds every preset control', () => {
  const studio = createStudio({ pro: false });
  studio.load();
  const chips = studio.document.querySelectorAll('#background-list .chip');
  assert.equal(chips.length, BACKGROUNDS.length);
  assert.ok(chips.length >= 13);
  const frames = studio.document.querySelectorAll('#frame-select option');
  assert.equal(frames.length, FRAMES.length);
  const ratios = studio.document.querySelectorAll('#ratio-select option');
  assert.equal(ratios.length, RATIOS.length);
  const scales = studio.document.querySelectorAll('#scale-select option');
  assert.deepEqual(
    Array.from(scales).map((option) => (option as HTMLOptionElement).value),
    ['1', '2', '3', '4'],
  );
  const badge = studio.document.getElementById('plan-badge');
  assert.equal(badge?.textContent, 'Free');
});

function previewSvg(studio: { document: Document }): string {
  const image = studio.document.getElementById('preview') as HTMLImageElement;
  return decodeURIComponent(image.src.split(',')[1]);
}

test('a Pro background previews live on the free plan and locks the export', () => {
  const studio = createStudio({ pro: false });
  studio.load();
  const auroraChip = studio.document.querySelector('#background-list .chip[data-id="aurora"]') as HTMLButtonElement;
  assert.ok(auroraChip.classList.contains('pro-option'));
  auroraChip.click();

  const upsell = studio.document.getElementById('upsell') as HTMLElement;
  assert.equal(upsell.hidden, false);
  assert.match(upsell.textContent ?? '', /Pro preview — Unlock with Pro \(\$9\)/);
  assert.match(upsell.textContent ?? '', /Get Pro/);
  assert.match(upsell.textContent ?? '', /Activate key/);

  // The canvas really shows the gradient now (controls are rebuilt, so the
  // selected state is read from the fresh DOM).
  assert.match(previewSvg(studio), /stop-color="#0f2027"/);
  const selected = studio.document.querySelectorAll('#background-list .chip.selected');
  assert.equal(selected.length, 1);
  assert.equal((selected[0] as HTMLElement).dataset.id, 'aurora');

  // Export is locked while the preview needs Pro.
  const copy = studio.document.getElementById('copy') as HTMLButtonElement;
  const savePng = studio.document.getElementById('save-png') as HTMLButtonElement;
  assert.ok(copy.classList.contains('locked'));
  assert.ok(savePng.classList.contains('locked'));
  const hint = studio.document.getElementById('export-hint') as HTMLElement;
  assert.equal(hint.hidden, false);
  assert.match(hint.textContent ?? '', /Unlock with Pro/);
  studio.posted.length = 0;
  copy.click();
  assert.equal(studio.posted.filter((message) => message.type === 'save').length, 0);
});

test('2x export is free and 3x/4x are Pro previews', () => {
  const studio = createStudio({ pro: false });
  studio.load();
  const scale = studio.document.getElementById('scale-select') as HTMLSelectElement;
  const labels = Array.from(scale.options).map((option) => option.textContent);
  assert.deepEqual(labels, ['1× PNG', '2× PNG', '3× PNG (Pro)', '4× PNG (Pro)']);

  scale.value = '2';
  scale.dispatchEvent(new studio.window.Event('change'));
  let copy = studio.document.getElementById('copy') as HTMLButtonElement;
  assert.equal(copy.classList.contains('locked'), false);
  assert.equal((studio.document.getElementById('upsell') as HTMLElement).hidden, true);

  scale.value = '4';
  scale.dispatchEvent(new studio.window.Event('change'));
  copy = studio.document.getElementById('copy') as HTMLButtonElement;
  assert.equal(copy.classList.contains('locked'), true);
  assert.equal((studio.document.getElementById('upsell') as HTMLElement).hidden, false);
});

test('clicking a line chip highlights it and dims the rest', () => {
  const studio = createStudio({ pro: false });
  studio.load();
  const chips = studio.document.querySelectorAll('#highlight-chips .line-chip');
  assert.equal(chips.length, 2);
  (chips[1] as HTMLButtonElement).click();
  const svg = previewSvg(studio);
  assert.match(svg, /fill="rgba\(255,255,255,0\.09\)"/);
  assert.match(svg, /opacity="0\.32"/);
  assert.ok(svg.includes('const'));
  const selected = studio.document.querySelectorAll('#highlight-chips .line-chip.selected');
  assert.equal(selected.length, 1);
  assert.equal((selected[0] as HTMLElement).dataset.line, '2');
  const change = studio.posted.filter((message) => message.type === 'options-changed').at(-1);
  assert.deepEqual(
    Array.from((change!.payload as { highlightedLines: number[] }).highlightedLines),
    [2],
  );
});

test('the highlight input accepts ranges', () => {
  const studio = createStudio({ pro: true });
  studio.load({
    plan: { pro: true, priceLabel: '$9', priceNote: 'one-time', checkoutAvailable: true, licensingConfigured: true },
  });
  const input = studio.document.getElementById('highlight-input') as HTMLInputElement;
  input.value = '1-2';
  input.dispatchEvent(new studio.window.Event('change'));
  const change = studio.posted.filter((message) => message.type === 'options-changed').at(-1);
  assert.deepEqual(
    Array.from((change!.payload as { highlightedLines: number[] }).highlightedLines),
    [1, 2],
  );
});

test('transparent and custom backgrounds reach the preview', () => {
  const studio = createStudio({ pro: true });
  studio.load({
    plan: { pro: true, priceLabel: '$9', priceNote: 'one-time', checkoutAvailable: true, licensingConfigured: true },
  });
  const transparent = studio.document.getElementById('transparent-toggle') as HTMLInputElement;
  transparent.checked = true;
  transparent.dispatchEvent(new studio.window.Event('change'));
  const transparentSvg = previewSvg(studio);
  assert.ok(!transparentSvg.includes('url(#snap-bg)'));
  assert.ok(!transparentSvg.includes('filter="url(#snap-shadow)"'));

  const hex = studio.document.getElementById('custom-hex') as HTMLInputElement;
  hex.value = '#112233';
  hex.dispatchEvent(new studio.window.Event('change'));
  const svg = previewSvg(studio);
  assert.match(svg, /fill="#112233"/);
  assert.equal(transparent.checked, false);
});

test('a custom window title can be typed and hidden', () => {
  const studio = createStudio({ pro: true });
  studio.load({
    plan: { pro: true, priceLabel: '$9', priceNote: 'one-time', checkoutAvailable: true, licensingConfigured: true },
    options: {
      fontFamily: 'Liberation Mono',
      fontSize: 14,
      lineHeight: 21,
      padding: 20,
      margin: 24,
      showLineNumbers: true,
      backgroundId: 'editor',
      customBackground: null,
      transparentBackground: false,
      frame: 'macos',
      ratio: 'auto',
      title: 'demo.ts',
      showTitle: true,
      highlightedLines: [],
      shadow: true,
      watermark: null,
    },
  });
  assert.ok(previewSvg(studio).includes('demo.ts'));
  const titleInput = studio.document.getElementById('title-text') as HTMLInputElement;
  titleInput.value = 'billing.ts';
  titleInput.dispatchEvent(new studio.window.Event('input'));
  assert.ok(previewSvg(studio).includes('billing.ts'));

  const toggle = studio.document.getElementById('title-toggle') as HTMLInputElement;
  toggle.checked = false;
  toggle.dispatchEvent(new studio.window.Event('change'));
  assert.ok(!previewSvg(studio).includes('billing.ts'));
});

test('saved brand presets apply in one click', () => {
  const studio = createStudio({ pro: true });
  studio.load({
    plan: { pro: true, priceLabel: '$9', priceNote: 'one-time', checkoutAvailable: true, licensingConfigured: true },
    templates: [
      {
        id: 'tpl_1',
        name: 'Launch post',
        createdAt: 1,
        style: { backgroundId: 'aurora', frame: 'macos', ratio: '1080x1350', showTitle: false },
      },
    ],
  });
  const select = studio.document.getElementById('template-select') as HTMLSelectElement;
  assert.equal(select.options.length, 2);
  select.value = 'tpl_1';
  (studio.document.getElementById('template-apply') as HTMLButtonElement).click();
  const svg = previewSvg(studio);
  assert.match(svg, /stop-color="#0f2027"/);
  assert.match(svg, /width="1080"/);
  assert.match(svg, /#ff5f57/);
  const change = studio.posted.filter((message) => message.type === 'options-changed').at(-1);
  const options = change!.payload as { ratio: string; frame: string; showTitle: boolean };
  assert.equal(options.ratio, '1080x1350');
  assert.equal(options.frame, 'macos');
  assert.equal(options.showTitle, false);
});

test('saving a preset posts the style and picking one to delete posts its id', () => {
  const studio = createStudio({ pro: true });
  studio.load({
    plan: { pro: true, priceLabel: '$9', priceNote: 'one-time', checkoutAvailable: true, licensingConfigured: true },
    templates: [{ id: 'tpl_1', name: 'Old', createdAt: 1, style: { frame: 'windows' } }],
  });
  studio.posted.length = 0;
  const name = studio.document.getElementById('template-name') as HTMLInputElement;
  name.value = 'My brand';
  (studio.document.getElementById('template-save') as HTMLButtonElement).click();
  const save = studio.posted.find((message) => message.type === 'save-template');
  assert.ok(save);
  assert.equal((save!.payload as { name: string }).name, 'My brand');
  assert.equal((save!.payload as { options: { backgroundId: string } }).options.backgroundId, 'editor');

  const select = studio.document.getElementById('template-select') as HTMLSelectElement;
  select.value = 'tpl_1';
  (studio.document.getElementById('template-delete') as HTMLButtonElement).click();
  const remove = studio.posted.find((message) => message.type === 'delete-template');
  assert.equal((remove!.payload as { id: string }).id, 'tpl_1');
});

test('studio keyboard shortcuts copy and save, but leave text fields alone', () => {
  const studio = createStudio({ pro: false });
  studio.load();
  const press = (target: EventTarget, key: string) => {
    const event = new studio.window.KeyboardEvent('keydown', {
      key,
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    target.dispatchEvent(event);
    return event;
  };
  assert.equal(press(studio.document.body, 'c').defaultPrevented, true);
  assert.equal(press(studio.document.body, 's').defaultPrevented, true);

  const input = studio.document.getElementById('watermark-text') as HTMLInputElement;
  assert.equal(press(input, 'c').defaultPrevented, false);
  assert.equal(press(input, 's').defaultPrevented, true);
});

test('with Pro the gradient applies, watermark renders and SVG export posts a save', () => {
  const studio = createStudio({ pro: true });
  studio.load({
    plan: {
      pro: true,
      priceLabel: '$9',
      priceNote: 'one-time',
      checkoutAvailable: true,
      licensingConfigured: true,
    },
    options: {
      fontFamily: 'Liberation Mono',
      fontSize: 14,
      lineHeight: 21,
      padding: 20,
      margin: 24,
      showLineNumbers: true,
      backgroundId: 'aurora',
      frame: 'macos',
      ratio: '16:9',
      title: 'demo.ts',
      shadow: true,
      watermark: {
        text: '@doking',
        position: 'bottom-right' as WatermarkPosition,
        color: '#ffffff',
        fontSize: 13,
        opacity: 0.6,
      },
    },
  });
  const preview = studio.document.getElementById('preview') as HTMLImageElement;
  const svg = decodeURIComponent(preview.src.split(',')[1]);
  assert.match(svg, /stop-color="#0f2027"/);
  assert.match(svg, /@doking/);
  assert.match(svg, /#ff5f57/);
  assert.equal((studio.document.getElementById('plan-badge') as HTMLElement).textContent, 'Pro');

  const saveSvg = studio.document.getElementById('save-svg') as HTMLButtonElement;
  assert.equal(saveSvg.disabled, false);
  studio.posted.length = 0;
  saveSvg.click();
  const save = studio.posted.find((message) => message.type === 'save');
  assert.ok(save, 'save message posted');
  const payload = save!.payload as { format: string; encoding: string; data: string };
  assert.equal(payload.format, 'svg');
  assert.equal(payload.encoding, 'utf8');
  assert.match(payload.data, /^<svg /);
});

test('toggling line numbers re-renders and persists the option', () => {
  const studio = createStudio({ pro: false });
  studio.load();
  studio.posted.length = 0;
  const toggle = studio.document.getElementById('line-numbers') as HTMLInputElement;
  toggle.checked = false;
  toggle.dispatchEvent(new studio.window.Event('change'));
  const change = studio.posted.find((message) => message.type === 'options-changed');
  assert.ok(change);
  assert.equal((change!.payload as { showLineNumbers: boolean }).showLineNumbers, false);
  const svg = decodeURIComponent(
    (studio.document.getElementById('preview') as HTMLImageElement).src.split(',')[1],
  );
  assert.ok(!svg.includes('text-anchor="end"'));
});

test('a free plan cannot export SVG', () => {
  const studio = createStudio({ pro: false, checkoutAvailable: false });
  studio.load();
  const saveSvg = studio.document.getElementById('save-svg') as HTMLButtonElement;
  assert.equal(saveSvg.disabled, true);
  studio.posted.length = 0;
  saveSvg.disabled = false; // even if the DOM were forced, the handler must check the plan
  saveSvg.click();
  assert.equal(studio.posted.filter((message) => message.type === 'save').length, 0);
});
