import assert from 'node:assert/strict';
import Module from 'node:module';
import * as path from 'node:path';
import test from 'node:test';

import { buildBundles } from './helpers/build';
import { createContext, createState, createVscodeMock, fakeEditor } from './helpers/vscodeMock';

const ORGANIZATION_ID = '123e4567-e89b-42d3-a456-426614174000';
const projectRoot = process.cwd();
const bundles = buildBundles(ORGANIZATION_ID);

const state = createState(projectRoot);
state.editor = fakeEditor(['const answer = 42;']);
const vscodeMock = createVscodeMock(state);

type Loader = (request: string, parent: unknown, isMain: boolean) => unknown;
const moduleWithLoader = Module as unknown as { _load: Loader };
const originalLoad = moduleWithLoader._load;
moduleWithLoader._load = function (request: string, parent: unknown, isMain: boolean): unknown {
  if (request === 'vscode') return vscodeMock;
  return originalLoad.call(this, request, parent, isMain);
};

interface FetchCall {
  url: string;
  body: Record<string, unknown>;
}

const calls: FetchCall[] = [];
let responder: (url: string, body: Record<string, unknown>) => { status: number; body?: unknown } = () => ({
  status: 200,
  body: {},
});

globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
  calls.push({ url, body });
  const result = responder(url, body);
  return new Response(result.body === undefined ? null : JSON.stringify(result.body), {
    status: result.status,
    headers: { 'Content-Type': 'application/json' },
  });
}) as typeof fetch;

// eslint-disable-next-line @typescript-eslint/no-var-requires
const extension = require(path.resolve(bundles.extension)) as { activate: (context: unknown) => void };

extension.activate(createContext(state, projectRoot));

test('this build reports a Polar checkout link and a licensing organization', async () => {
  // The buy command should open the configured checkout without touching the network.
  await state.commands.get('snapcode.buyPro')!();
  assert.equal(state.errorMessages.length, 0);
});

test('activating a key reserves an activation, validates it and stores the licence in secrets', async () => {
  calls.length = 0;
  responder = (url, body) => {
    if (url.endsWith('/activate')) {
      return {
        status: 200,
        body: { id: 'act-123', label: String(body.label), license_key: { id: 'lk-1', status: 'granted' } },
      };
    }
    if (url.endsWith('/validate')) {
      return {
        status: 200,
        body: {
          status: 'granted',
          benefit_id: 'benefit-1',
          limit_activations: 3,
          expires_at: null,
          customer: { email: 'dev@example.com', name: 'Dev' },
        },
      };
    }
    return { status: 404, body: { detail: 'unexpected call' } };
  };

  state.inputBoxResponse = ' abcd-1234-efgh ';
  state.infoMessages.length = 0;
  await state.commands.get('snapcode.activateLicense')!();

  assert.equal(calls[0].url, 'https://api.polar.sh/v1/customer-portal/license-keys/activate');
  assert.equal(calls[0].body.organization_id, ORGANIZATION_ID);
  assert.equal(calls[0].body.key, 'abcd-1234-efgh');
  assert.match(String(calls[0].body.label), /VS Code/);
  assert.match(calls[1].url, /\/validate$/);
  assert.equal(calls[1].body.activation_id, 'act-123');

  assert.equal(state.secrets.get('snapcode.license.key'), 'abcd-1234-efgh');
  const stored = state.globalState.get('snapcode.license.state') as { activationId?: string; email?: string };
  assert.equal(stored.activationId, 'act-123');
  assert.equal(stored.email, 'dev@example.com');
  assert.ok(state.infoMessages.some((message) => /Pro activated/.test(message)));
  assert.match(state.statusBarText ?? '', /SnapCode Pro/);
});

test('an already activated key is validated without spending another activation', async () => {
  calls.length = 0;
  await state.commands.get('snapcode.activateLicense')!();
  assert.equal(calls.some((call) => call.url.endsWith('/activate')), false);
  assert.equal(calls[0].body.activation_id, 'act-123');
});

test('an unknown key is reported and nothing is stored', async () => {
  calls.length = 0;
  responder = () => ({ status: 404, body: { error: 'ResourceNotFound', detail: 'License key not found.' } });
  state.secrets.clear();
  state.globalState.clear();
  state.inputBoxResponse = 'NOPE-NOPE';
  state.errorMessages.length = 0;
  state.infoMessages.length = 0;
  await state.commands.get('snapcode.activateLicense')!();
  assert.equal(state.secrets.has('snapcode.license.key'), false);
  assert.ok(state.errorMessages.some((message) => /not valid/i.test(message)));
  assert.ok(calls.length >= 1);
});

test('a key without activations falls back to validate', async () => {
  calls.length = 0;
  responder = (url) => {
    if (url.endsWith('/activate')) {
      return {
        status: 403,
        body: { error: 'NotPermitted', detail: 'This license key does not support activations.' },
      };
    }
    return {
      status: 200,
      body: { status: 'granted', limit_activations: null, customer: { email: 'solo@example.com' } },
    };
  };
  state.inputBoxResponse = 'SOLO-4444';
  state.infoMessages.length = 0;
  await state.commands.get('snapcode.activateLicense')!();
  assert.equal(state.secrets.get('snapcode.license.key'), 'SOLO-4444');
  const stored = state.globalState.get('snapcode.license.state') as { activationId?: string };
  assert.equal(stored.activationId, undefined);
  assert.ok(calls.some((call) => call.url.endsWith('/validate')));
});

test('deactivating releases the device on Polar and clears local state', async () => {
  calls.length = 0;
  responder = (url) => (url.endsWith('/deactivate') ? { status: 204 } : { status: 200, body: {} });
  state.secrets.set('snapcode.license.key', 'ABCD-1234-EFGH');
  state.globalState.set('snapcode.license.state', {
    activationId: 'act-999',
    lastValidatedAt: Date.now(),
  });
  state.warningResponse = 'Deactivate';
  state.infoMessages.length = 0;
  await state.commands.get('snapcode.deactivateLicense')!();
  assert.ok(calls.some((call) => call.url.endsWith('/deactivate')));
  assert.equal(state.secrets.has('snapcode.license.key'), false);
  assert.equal(state.globalState.has('snapcode.license.state'), false);
  assert.ok(state.infoMessages.some((message) => /deactivated/.test(message)));
});

test('a stale device activation is reclaimed instead of reporting the key as invalid', async () => {
  calls.length = 0;
  responder = (url, body) => {
    if (url.endsWith('/validate')) {
      if (body.activation_id) {
        return { status: 404, body: { detail: 'License key activation not found.' } };
      }
      return { status: 200, body: { status: 'granted', customer: { email: 'dev@example.com' } } };
    }
    if (url.endsWith('/activate')) {
      return { status: 200, body: { id: 'act-new', label: String(body.label) } };
    }
    return { status: 404, body: { detail: 'unexpected call' } };
  };
  state.secrets.set('snapcode.license.key', 'ABCD-1234-EFGH');
  state.globalState.set('snapcode.license.state', {
    activationId: 'act-old',
    lastValidatedAt: Date.now() - 25 * 3600_000,
  });
  state.infoMessages.length = 0;

  await state.commands.get('snapcode.licenseStatus')!();

  const validations = calls.filter((call) => call.url.endsWith('/validate'));
  assert.equal(validations.length, 2, 'the key is validated once more without the stale id');
  assert.equal(validations[0].body.activation_id, 'act-old');
  assert.equal(validations[1].body.activation_id, undefined);
  assert.ok(calls.some((call) => call.url.endsWith('/activate')), 'a fresh activation is reserved');

  const stored = state.globalState.get('snapcode.license.state') as {
    activationId?: string;
    invalidReason?: string;
  };
  assert.equal(stored.activationId, 'act-new');
  assert.equal(stored.invalidReason, undefined);
  assert.ok(state.infoMessages.some((message) => /Pro is active/.test(message)));
});

test('a Pro studio restores its look from the last session but keeps the editor typography', async () => {
  state.editor = fakeEditor(['const x = 1;']);
  // Keep the cached licence fresh so the panel paints without a network call.
  state.globalState.set('snapcode.license.state', {
    activationId: 'act-new',
    lastValidatedAt: Date.now(),
  });
  state.globalState.set('snapcode.studio.lastOptions', {
    backgroundId: 'aurora',
    frame: 'macos',
    ratio: '1080x1350',
    title: 'billing.ts',
    showTitle: false,
    transparentBackground: false,
    customBackground: null,
    highlightedLines: [1, 3],
    watermark: {
      text: '@doking',
      position: 'bottom-left',
      color: '#ffffff',
      fontSize: 13,
      opacity: 0.5,
    },
    // Stale typography that must be ignored.
    fontSize: 60,
    fontFamily: 'Comic Sans MS',
    lineHeight: 90,
    padding: 3,
    margin: 1,
    showLineNumbers: false,
  });
  state.messages.length = 0;
  await state.commands.get('snapcode.openStudio')!();

  const load = state.messages.find((message) => message.type === 'load');
  assert.ok(load);
  const payload = load!.payload as {
    plan: { pro: boolean };
    options: {
      backgroundId: string;
      frame: string;
      ratio: string;
      title: string;
      showTitle: boolean;
      highlightedLines: number[];
      watermark: { text: string; position: string } | null;
      fontSize: number;
      fontFamily: string;
      lineHeight: number;
      padding: number;
      margin: number;
      showLineNumbers: boolean;
    };
  };
  assert.equal(payload.plan.pro, true);
  assert.equal(payload.options.backgroundId, 'aurora');
  assert.equal(payload.options.frame, 'macos');
  assert.equal(payload.options.ratio, '1080x1350');
  assert.equal(payload.options.title, 'billing.ts');
  assert.equal(payload.options.showTitle, false);
  assert.deepEqual(Array.from(payload.options.highlightedLines), [1, 3]);
  assert.equal(payload.options.watermark?.text, '@doking');
  assert.equal(payload.options.watermark?.position, 'bottom-left');

  assert.equal(payload.options.fontSize, 14);
  assert.match(payload.options.fontFamily, /Liberation Mono/);
  assert.equal(payload.options.lineHeight, 21);
  assert.equal(payload.options.padding, 40);
  assert.equal(payload.options.margin, 48);
  assert.equal(payload.options.showLineNumbers, true);
});

test('a paid key opens the studio as Pro inside the 14-day offline grace window', async () => {
  // The 24 h re-check has not run (offline), but the documented 14-day grace
  // still applies — a paying customer must never see the Free plan and a
  // locked export while the background check is in flight.
  responder = () => {
    throw new Error('offline');
  };
  state.editor = fakeEditor(['const x = 1;']);
  state.secrets.set('snapcode.license.key', 'ABCD-1234-EFGH');
  state.globalState.set('snapcode.license.state', {
    activationId: 'act-grace',
    lastValidatedAt: Date.now() - 3 * 24 * 3600_000,
  });
  state.messages.length = 0;
  await state.commands.get('snapcode.openStudio')!();

  const load = state.messages.find((message) => message.type === 'load');
  assert.ok(load);
  assert.equal((load!.payload as { plan: { pro: boolean } }).plan.pro, true);
});

test('the grace window closes after 14 days offline', async () => {
  responder = () => {
    throw new Error('offline');
  };
  state.secrets.set('snapcode.license.key', 'ABCD-1234-EFGH');
  state.globalState.set('snapcode.license.state', {
    activationId: 'act-old',
    lastValidatedAt: Date.now() - 20 * 24 * 3600_000,
  });
  state.messages.length = 0;
  await state.commands.get('snapcode.openStudio')!();

  const load = state.messages.find((message) => message.type === 'load');
  assert.ok(load);
  assert.equal((load!.payload as { plan: { pro: boolean } }).plan.pro, false);
});
