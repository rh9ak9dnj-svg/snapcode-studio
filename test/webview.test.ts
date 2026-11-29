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
  await new Promise((resolve) => setTimeout(resolve, 0));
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

test('a locked Pro background opens the upsell instead of applying', () => {
  const studio = createStudio({ pro: false });
  studio.load();
  const auroraChip = studio.document.querySelector('#background-list .chip[data-id="aurora"]') as HTMLButtonElement;
  assert.ok(auroraChip.classList.contains('locked'));
  auroraChip.click();
  const upsell = studio.document.getElementById('upsell') as HTMLElement;
  assert.equal(upsell.hidden, false);
  assert.match(upsell.textContent ?? '', /Unlock Pro/);
  assert.match(upsell.textContent ?? '', /\$9/);
  // The selection did not change.
  assert.equal(studio.document.querySelectorAll('#background-list .chip.selected').length, 1);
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
