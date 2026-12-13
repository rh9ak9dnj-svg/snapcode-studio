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
  assert.equal(payload.presets.ratios.length, 8);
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

test('a stored font size never overrides the editor the snippet came from', async () => {
  state.editor = fakeEditor(['const x = 1;', 'const y = 2;']);
  state.globalState.set('snapcode.studio.lastOptions', {
    fontSize: 40,
    fontFamily: 'Comic Sans MS',
    lineHeight: 72,
    padding: 120,
    margin: 5,
    showLineNumbers: false,
    backgroundId: 'aurora',
    frame: 'macos',
    ratio: '16:9',
  });
  state.messages.length = 0;
  await state.commands.get('snapcode.openStudio')!();
  const load = state.messages.find((message) => message.type === 'load');
  const options = (load!.payload as {
    options: {
      fontSize: number;
      fontFamily: string;
      lineHeight: number;
      padding: number;
      margin: number;
      showLineNumbers: boolean;
      backgroundId: string;
      frame: string;
      ratio: string;
      customBackground: string | null;
      transparentBackground: boolean;
      highlightedLines: number[];
    };
  }).options;
  assert.equal(options.fontSize, 14, 'font size follows the editor');
  assert.match(options.fontFamily, /Liberation Mono/);
  assert.equal(options.lineHeight, 21);
  assert.equal(options.padding, 40);
  assert.equal(options.margin, 48);
  assert.equal(options.showLineNumbers, true);
  // Pro styling is still dropped on the free plan.
  assert.equal(options.backgroundId, 'editor');
  assert.equal(options.frame, 'basic');
  assert.equal(options.ratio, 'auto');
  assert.equal(options.customBackground, null);
  assert.equal(options.transparentBackground, false);
  assert.deepEqual(options.highlightedLines, []);
});

test('the options the studio sends back are stored as style only', async () => {
  await state.commands.get('snapcode.openStudio')!();
  await state.webviewMessageHandler!({
    type: 'options-changed',
    payload: {
      fontSize: 99,
      fontFamily: 'Nope',
      padding: 1,
      backgroundId: 'aurora',
      frame: 'macos',
      ratio: '1080x1350',
      transparentBackground: true,
      customBackground: '#112233',
      showTitle: false,
      title: 'build.ts',
      highlightedLines: [2, 3],
      watermark: null,
    },
  });
  const stored = state.globalState.get('snapcode.studio.lastOptions') as Record<string, unknown>;
  assert.equal(stored.backgroundId, 'aurora');
  assert.equal(stored.frame, 'macos');
  assert.equal(stored.ratio, '1080x1350');
  assert.equal(stored.transparentBackground, true);
  assert.equal(stored.customBackground, '#112233');
  assert.equal(stored.showTitle, false);
  assert.equal(stored.title, 'build.ts');
  assert.equal(stored.fontSize, undefined, 'typography is never persisted');
  assert.equal(stored.padding, undefined);
});

test('brand presets are saved to and deleted from globalState', async () => {
  await state.commands.get('snapcode.openStudio')!();
  state.messages.length = 0;
  await state.webviewMessageHandler!({
    type: 'save-template',
    payload: { name: '  Launch post  ', options: { backgroundId: 'aurora', frame: 'macos', ratio: '1080x1350', fontSize: 99 } },
  });
  const stored = state.globalState.get('snapcode.studio.templates') as {
    id: string;
    name: string;
    style: Record<string, unknown>;
  }[];
  assert.equal(stored.length, 1);
  assert.equal(stored[0].name, 'Launch post');
  assert.equal(stored[0].style.backgroundId, 'aurora');
  assert.equal(stored[0].style.fontSize, undefined, 'presets never carry typography');
  const posted = state.messages.filter((message) => message.type === 'templates').at(-1);
  assert.equal((posted!.payload as { saved?: string }).saved, 'Launch post');

  // Saving under the same name replaces instead of duplicating.
  await state.webviewMessageHandler!({
    type: 'save-template',
    payload: { name: 'launch post', options: { frame: 'windows' } },
  });
  const replaced = state.globalState.get('snapcode.studio.templates') as { name: string; style: { frame?: string } }[];
  assert.equal(replaced.length, 1);
  assert.equal(replaced[0].style.frame, 'windows');

  await state.webviewMessageHandler!({ type: 'delete-template', payload: { id: stored[0].id } });
  assert.deepEqual(state.globalState.get('snapcode.studio.templates'), []);
});

test('preset ids stay unique in the same millisecond and survive a replace', async () => {
  await state.commands.get('snapcode.openStudio')!();
  await state.webviewMessageHandler!({ type: 'save-template', payload: { name: 'first', options: { frame: 'macos' } } });
  await state.webviewMessageHandler!({ type: 'save-template', payload: { name: 'second', options: { frame: 'windows' } } });
  const saved = state.globalState.get('snapcode.studio.templates') as { id: string; name: string }[];
  assert.equal(saved.length, 2);
  assert.notEqual(saved[0].id, saved[1].id, 'two presets saved back to back never share an id');

  // Replacing by name updates the style but keeps the id, so a delete still finds the preset.
  const before = saved.find((preset) => preset.name === 'first')!.id;
  await state.webviewMessageHandler!({ type: 'save-template', payload: { name: 'FIRST', options: { frame: 'none' } } });
  const after = state.globalState.get('snapcode.studio.templates') as { id: string; name: string; style: { frame?: string } }[];
  assert.equal(after.filter((preset) => preset.name.toLowerCase() === 'first').length, 1);
  assert.equal(after.find((preset) => preset.name === 'FIRST')!.id, before, 'the replaced preset keeps its id');
  assert.equal(after.find((preset) => preset.name === 'FIRST')!.style.frame, 'none');

  await state.webviewMessageHandler!({ type: 'delete-template', payload: { id: before } });
  const left = state.globalState.get('snapcode.studio.templates') as { name: string }[];
  assert.deepEqual(left.map((preset) => preset.name), ['second']);
});

test('the welcome message is shown once per install with the shortcut hint', async () => {
  state.infoMessages.length = 0;
  state.globalState.delete('snapcode.welcomeShown');
  extension.activate(createContext(state, projectRoot));
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(state.globalState.get('snapcode.welcomeShown'), true);
  assert.ok(
    state.infoMessages.some((message) => /Ctrl\+Alt\+S/.test(message) && /studio/i.test(message)),
    'welcome message mentions the shortcut',
  );

  // A second activation in the same install stays quiet.
  state.infoMessages.length = 0;
  extension.activate(createContext(state, projectRoot));
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(
    state.infoMessages.some((message) => /Ctrl\+Alt\+S/.test(message)),
    false,
    'the welcome message is one-shot',
  );
});
