import assert from 'node:assert/strict';
import Module from 'node:module';
import * as path from 'node:path';
import test from 'node:test';

import { buildBundles } from './helpers/build';
import { createContext, createState, createVscodeMock, fakeEditor } from './helpers/vscodeMock';

const projectRoot = process.cwd();
const bundles = buildBundles();

const state = createState(projectRoot);
const vscodeMock = createVscodeMock(state);

type Loader = (request: string, parent: unknown, isMain: boolean) => unknown;
const moduleWithLoader = Module as unknown as { _load: Loader };
const originalLoad = moduleWithLoader._load;
moduleWithLoader._load = function (request: string, parent: unknown, isMain: boolean): unknown {
  if (request === 'vscode') return vscodeMock;
  return originalLoad.call(this, request, parent, isMain);
};

// eslint-disable-next-line @typescript-eslint/no-var-requires
const extension = require(path.resolve(bundles.extension)) as {
  activate: (context: unknown) => void;
  deactivate: () => void;
};

test('activate registers every command, including the free capture commands', async () => {
  extension.activate(createContext(state, projectRoot));
  assert.ok(state.commands.has('snapcode.openStudio'));
  assert.ok(state.commands.has('snapcode.quickCopy'));
  assert.ok(state.commands.has('snapcode.activateLicense'));
  assert.ok(state.commands.has('snapcode.deactivateLicense'));
  assert.ok(state.commands.has('snapcode.licenseStatus'));
  assert.ok(state.commands.has('snapcode.buyPro'));
  assert.equal(state.commands.size, 6);
});

test('open studio captures the selection, resolves the theme and sends a render payload', async () => {
  state.editor = fakeEditor([
    '// total',
    'export function add(a, b) {',
    '  return a + b;',
    '}',
  ]);
  state.messages.length = 0;
  await state.commands.get('snapcode.openStudio')!();

  const html = state.webviewHtml;
  assert.ok(html.includes('id="preview"'), 'panel received the studio shell');
  assert.ok(html.includes('Content-Security-Policy'));
  assert.ok(html.includes('nonce-'));

  const load = state.messages.find((message) => message.type === 'load');
  assert.ok(load, 'load message was posted');
  const payload = load!.payload as {
    capture: { document: { lines: { number: number; tokens: { text: string; color?: string }[] }[] }; fileName: string; languageId: string };
    options: { frame: string; backgroundId: string; fontSize: number; fontFamily: string; lineHeight: number };
    plan: { pro: boolean };
    presets: { backgrounds: unknown[]; frames: unknown[]; ratios: unknown[] };
  };
  assert.equal(payload.capture.fileName, 'demo.ts');
  assert.equal(payload.capture.languageId, 'typescript');
  assert.equal(payload.capture.document.lines.length, 4);
  assert.equal(payload.capture.document.lines[0].number, 1);

  const tokens = payload.capture.document.lines.flatMap((line) => line.tokens);
  const comment = tokens.find((token) => token.text === '// total');
  assert.equal(comment?.color, '#6A9955', 'Dark Modern comment colour from the real theme file');
  const keyword = tokens.find((token) => token.text === 'return');
  assert.equal(keyword?.color, '#C586C0');

  assert.equal(payload.options.frame, 'basic');
  assert.equal(payload.options.backgroundId, 'editor');
  assert.equal(payload.options.fontSize, 14);
  assert.equal(payload.options.lineHeight, 21);
  assert.match(payload.options.fontFamily, /Liberation Mono/);
  assert.equal(payload.plan.pro, false);
  assert.ok(payload.presets.backgrounds.length >= 13);
  assert.equal(payload.presets.frames.length, 5);
  assert.equal(payload.presets.ratios.length, 4);
});

test('quick copy asks the webview to copy automatically', async () => {
  state.messages.length = 0;
  await state.commands.get('snapcode.quickCopy')!();
  const load = state.messages.find((message) => message.type === 'load');
  assert.equal((load?.payload as { autoCopy?: boolean }).autoCopy, true);
});

test('Pro-only options stored from a previous session are reset on the free plan', async () => {
  state.globalState.set('snapcode.studio.lastOptions', {
    backgroundId: 'aurora',
    frame: 'macos',
    ratio: '16:9',
  });
  state.messages.length = 0;
  await state.commands.get('snapcode.openStudio')!();
  const load = state.messages.find((message) => message.type === 'load');
  const options = (load!.payload as { options: { backgroundId: string; frame: string; ratio: string } }).options;
  assert.equal(options.backgroundId, 'editor');
  assert.equal(options.frame, 'basic');
  assert.equal(options.ratio, 'auto');
});

test('the panel can save an image through the workspace', async () => {
  state.saveDialogPath = path.join(projectRoot, 'test', 'tmp', 'out.png');
  assert.ok(state.webviewMessageHandler, 'panel message handler is registered');
  await state.webviewMessageHandler!({
    type: 'save',
    payload: {
      data: Buffer.from('fake-png').toString('base64'),
      encoding: 'base64',
      format: 'png',
      suggestedName: 'snapcode-test',
    },
  });
  const saved = state.savedFiles.at(-1);
  assert.equal(saved?.path, state.saveDialogPath);
  assert.equal(saved?.bytes.toString('utf8'), 'fake-png');
});

test('deactivate reports the free plan when no key is stored', async () => {
  state.infoMessages.length = 0;
  await state.commands.get('snapcode.deactivateLicense')!();
  assert.ok(state.infoMessages.some((message) => /Free plan/i.test(message)));
});
