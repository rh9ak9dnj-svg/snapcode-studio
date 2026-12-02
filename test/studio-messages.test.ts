import assert from 'node:assert/strict';
import Module from 'node:module';
import * as path from 'node:path';
import test from 'node:test';

import { decodeSharedPreset } from '../src/core/presetShare';
import { buildBundles } from './helpers/build';
import { createContext, createState, createVscodeMock, fakeEditor } from './helpers/vscodeMock';

const projectRoot = process.cwd();
const ORGANIZATION_ID = '123e4567-e89b-42d3-a456-426614174000';
const bundles = buildBundles(ORGANIZATION_ID);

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
const extension = require(path.resolve(bundles.extension)) as { activate: (context: unknown) => void };

extension.activate(createContext(state, projectRoot));

/** Open the studio as a Pro user with a fresh cached licence (no network). */
async function openProStudio(): Promise<void> {
  state.editor = fakeEditor(['const a = 1;', 'export { a };']);
  state.secrets.set('snapcode.license.key', 'ABCD-1234-EFGH');
  state.globalState.set('snapcode.license.state', {
    activationId: 'act-pro',
    lastValidatedAt: Date.now(),
  });
  state.messages.length = 0;
  await state.commands.get('snapcode.openStudio')!();
  assert.equal((state.messages.find((m) => m.type === 'load')!.payload as { plan: { pro: boolean } }).plan.pro, true);
}

function postHostMessage(message: unknown): Promise<unknown> {
  return (state.webviewMessageHandler as (message: unknown) => Promise<unknown>)(message);
}

test('All sizes writes every PNG into the folder the user picks', async () => {
  await openProStudio();
  state.savedFiles.length = 0;
  state.openDialogFolder = path.join(projectRoot, 'out');
  state.infoMessages.length = 0;
  state.messages.length = 0;

  await postHostMessage({
    type: 'save-set',
    payload: {
      files: [
        { data: Buffer.from('one').toString('base64'), name: 'launch-feed-1080x1350.png' },
        { data: Buffer.from('two').toString('base64'), name: 'launch-og-1200x630.png' },
      ],
    },
  });

  assert.equal(state.savedFiles.length, 2);
  assert.equal(state.savedFiles[0].path, path.join(projectRoot, 'out', 'launch-feed-1080x1350.png'));
  assert.equal(state.savedFiles[0].bytes.toString(), 'one');
  assert.equal(state.savedFiles[1].path, path.join(projectRoot, 'out', 'launch-og-1200x630.png'));

  const done = state.messages.find((message) => message.type === 'saved-set');
  assert.ok(done);
  assert.equal((done!.payload as { count: number }).count, 2);
  assert.ok(state.infoMessages.some((message) => /saved 2 sizes/.test(message)));
});

test('cancelling the folder dialog writes nothing and posts no success', async () => {
  await openProStudio();
  state.savedFiles.length = 0;
  state.openDialogFolder = undefined;
  state.messages.length = 0;

  await postHostMessage({
    type: 'save-set',
    payload: { files: [{ data: Buffer.from('one').toString('base64'), name: 'a.png' }] },
  });

  assert.equal(state.savedFiles.length, 0);
  assert.equal(state.messages.some((message) => message.type === 'saved-set'), false);
});

test('an unsafe file name cannot escape the chosen folder', async () => {
  await openProStudio();
  state.savedFiles.length = 0;
  state.openDialogFolder = path.join(projectRoot, 'out');

  await postHostMessage({
    type: 'save-set',
    payload: { files: [{ data: Buffer.from('x').toString('base64'), name: '../../evil.png' }] },
  });

  assert.equal(state.savedFiles.length, 1);
  assert.equal(state.savedFiles[0].path, path.join(projectRoot, 'out', '-..-evil.png'));
});

test('a name that is only dots falls back instead of naming a directory', async () => {
  await openProStudio();
  state.savedFiles.length = 0;
  state.openDialogFolder = path.join(projectRoot, 'out');

  await postHostMessage({
    type: 'save-set',
    payload: { files: [{ data: Buffer.from('x').toString('base64'), name: '..' }] },
  });

  assert.equal(state.savedFiles.length, 1);
  assert.equal(state.savedFiles[0].path, path.join(projectRoot, 'out', 'snapcode.png'));
});

test('a preset copied from the studio round-trips through the clipboard', async () => {
  await openProStudio();
  state.clipboard = '';
  state.messages.length = 0;

  await postHostMessage({
    type: 'copy-preset',
    payload: {
      name: 'Launch look',
      options: {
        backgroundId: 'aurora',
        frame: 'macos',
        ratio: '1080x1350',
        showTitle: false,
        customBackground: null,
        transparentBackground: false,
        watermark: { text: '@pixelforge-studio', position: 'bottom-left', color: '#ffffff', fontSize: 13, opacity: 0.6 },
        fontFamily: 'Comic Sans MS',
        fontSize: 72,
      },
    },
  });

  assert.ok(state.messages.some((message) => message.type === 'preset-copied'));
  const decoded = decodeSharedPreset(state.clipboard);
  assert.equal(decoded.ok, true);
  if (!decoded.ok) return;
  assert.equal(decoded.name, 'Launch look');
  assert.equal(decoded.style.backgroundId, 'aurora');
  assert.equal(decoded.style.frame, 'macos');
  assert.equal((decoded.style as Record<string, unknown>).fontSize, undefined);
});

test('importing a valid clipboard preset reaches the studio', async () => {
  await openProStudio();
  state.clipboard = JSON.stringify({
    type: 'snapcode-studio.preset',
    version: 1,
    name: 'Team look',
    style: { backgroundId: 'forest', ratio: '1200x630' },
  });
  state.messages.length = 0;

  await postHostMessage({ type: 'import-preset' });

  const imported = state.messages.find((message) => message.type === 'preset-imported');
  assert.ok(imported);
  const payload = imported!.payload as { name: string; style: { backgroundId: string } };
  assert.equal(payload.name, 'Team look');
  assert.equal(payload.style.backgroundId, 'forest');
});

test('importing junk from the clipboard reports a readable error instead of applying it', async () => {
  await openProStudio();
  state.clipboard = 'hello from a chat window';
  state.messages.length = 0;

  await postHostMessage({ type: 'import-preset' });

  const error = state.messages.find((message) => message.type === 'preset-error');
  assert.ok(error);
  assert.match(String((error!.payload as { message: string }).message), /not a SnapCode preset/);
  assert.equal(state.messages.some((message) => message.type === 'preset-imported'), false);
});
