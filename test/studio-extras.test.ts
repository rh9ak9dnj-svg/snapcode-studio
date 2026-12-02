import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';

import { BACKGROUNDS, FRAMES, RATIOS, WATERMARK_POSITIONS } from '../src/core/model';
import { webviewShell } from '../src/webview/shell';
import { buildBundles } from './helpers/build';

const bundles = buildBundles();

interface Posted {
  type: string;
  payload?: unknown;
}

function createStudio(plan: { pro: boolean }) {
  const html = webviewShell({
    cspSource: 'vscode-webview://test',
    nonce: 'test-nonce',
    styleUri: 'studio.css',
    scriptUri: 'studio.js',
  }).replace(/<script[^>]*><\/script>/, '');
  const dom = new JSDOM(html, {
    url: 'https://localhost/',
    pretendToBeVisual: true,
    runScripts: 'outside-only',
  });
  const { window } = dom;
  const posted: Posted[] = [];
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
                { number: 1, tokens: [{ text: 'const x = 1;', scope: [], color: '#CCCCCC' }] },
                { number: 2, tokens: [{ text: 'export {};', scope: [], color: '#CCCCCC' }] },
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
            checkoutAvailable: true,
            licensingConfigured: true,
          },
          templates: [],
          meta: { appName: 'Visual Studio Code', fileName: 'demo.ts' },
          autoCopy: false,
        },
      },
    }),
  );
  const previewSvg = (): string =>
    decodeURIComponent((window.document.getElementById('preview') as HTMLImageElement).src.split(',')[1]);
  return { window, document: window.document, posted, previewSvg };
}

test('"All sizes" explains Pro on the free plan instead of exporting', () => {
  const view = createStudio({ pro: false });
  const saveSet = view.document.getElementById('save-set') as HTMLButtonElement;
  assert.equal(saveSet.disabled, false, 'the button stays clickable so the upsell can explain itself');
  view.posted.length = 0;
  saveSet.click();
  assert.equal(view.posted.filter((message) => message.type === 'save-set').length, 0);
  const upsell = view.document.getElementById('upsell') as HTMLElement;
  assert.equal(upsell.hidden, false);
  assert.match(upsell.textContent ?? '', /Every size at once/);
  assert.match(upsell.textContent ?? '', /Get Pro/);
});

test('the window title field is only live when the frame has a title bar', () => {
  const view = createStudio({ pro: true });
  const title = view.document.getElementById('title-text') as HTMLInputElement;
  const toggle = view.document.getElementById('title-toggle') as HTMLInputElement;
  assert.equal(title.disabled, true, 'the basic frame has no title bar');
  assert.equal(toggle.disabled, true);
  assert.match(title.title, /macOS or Windows/);

  const frameSelect = view.document.getElementById('frame-select') as HTMLSelectElement;
  frameSelect.value = 'macos';
  frameSelect.dispatchEvent(new view.window.Event('change'));
  assert.equal(title.disabled, false);
  assert.equal(toggle.disabled, false);

  view.posted.length = 0;
  title.value = 'billing.ts';
  title.dispatchEvent(new view.window.Event('input'));
  const change = view.posted.find((message) => message.type === 'options-changed');
  assert.ok(change);
  assert.equal((change!.payload as { title: string }).title, 'billing.ts');
});

test('a Pro studio can copy the current look as a shareable preset', () => {
  const view = createStudio({ pro: true });
  view.posted.length = 0;
  (view.document.getElementById('template-copy') as HTMLButtonElement).click();
  const message = view.posted.find((entry) => entry.type === 'copy-preset');
  assert.ok(message);
  const payload = message!.payload as { name: string; options: { ratio: string } };
  assert.ok(payload.name.length > 0);
  assert.equal(payload.options.ratio, 'auto');
});

test('an imported preset is applied to the preview', () => {
  const view = createStudio({ pro: true });
  view.window.dispatchEvent(
    new view.window.MessageEvent('message', {
      data: {
        type: 'preset-imported',
        payload: {
          name: 'Team look',
          style: {
            backgroundId: 'forest',
            frame: 'macos',
            ratio: '1200x630',
            showTitle: false,
            watermark: {
              text: '@team',
              position: 'bottom-right',
              color: '#ffffff',
              fontSize: 13,
              opacity: 0.6,
            },
          },
        },
      },
    }),
  );
  assert.match(view.previewSvg(), /stop-color="#134e5e"/);
  const toast = view.document.getElementById('toast') as HTMLElement;
  assert.match(toast.textContent ?? '', /Team look/);
});

test('a preset that needs Pro locks the export but still previews', () => {
  const view = createStudio({ pro: false });
  view.window.dispatchEvent(
    new view.window.MessageEvent('message', {
      data: {
        type: 'preset-imported',
        payload: { name: 'Team look', style: { backgroundId: 'forest', ratio: '1200x630' } },
      },
    }),
  );
  assert.match(view.previewSvg(), /stop-color="#134e5e"/);
  const upsell = view.document.getElementById('upsell') as HTMLElement;
  assert.equal(upsell.hidden, false);
  assert.match(upsell.textContent ?? '', /Shared preset/);
});
