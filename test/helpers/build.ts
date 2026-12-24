import { buildSync } from 'esbuild';
import * as fs from 'node:fs';
import * as path from 'node:path';

function defineFor(organizationId: string) {
  return {
    __POLAR_ORGANIZATION_ID__: JSON.stringify(organizationId),
    __POLAR_CHECKOUT_URL__: JSON.stringify(
      organizationId ? 'https://polar.sh/doking34/snapcode-studio' : '',
    ),
    __POLAR_BENEFIT_ID__: '""',
    __POLAR_API_BASE__: '""',
  };
}

export interface BuiltBundles {
  extension: string;
  webview: string;
  webviewCode: string;
}

const cache = new Map<string, BuiltBundles>();

/**
 * Build the shipped bundles into test/tmp so tests exercise real output.
 * Pass an organization id to build the "connected to Polar" variant.
 */
export function buildBundles(organizationId = ''): BuiltBundles {
  const key = organizationId || 'free';
  const existing = cache.get(key);
  if (existing) return existing;

  const tmp = path.resolve('test', 'tmp');
  fs.mkdirSync(tmp, { recursive: true });
  // One output file per test process: `node --test` runs the test files in
  // parallel, and five of them call buildBundles() at load. Sharing
  // test/tmp/webview.js meant one process could read the file while another was
  // rewriting it (empty/partial bundle → whole file of tests failing under
  // load: reproduced 12-24, 5 of 5 studio-extras tests). The pid keeps the
  // builds apart; they are removed when the process exits.
  const pid = process.pid;
  const extension = path.join(tmp, `extension-${key}-${pid}.cjs`);
  const webview = path.join(tmp, `webview-${pid}.js`);
  process.once('exit', () => {
    for (const file of [extension, webview]) {
      try {
        fs.rmSync(file, { force: true });
      } catch {
        /* best effort: test/tmp is ignored */
      }
    }
  });

  buildSync({
    entryPoints: ['src/extension.ts'],
    outfile: extension,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node18',
    external: ['vscode'],
    define: defineFor(organizationId),
    logLevel: 'silent',
  });
  // Always rebuild: a webview bundle left in test/tmp by an earlier run would
  // otherwise make the DOM tests exercise stale code.
  buildSync({
    entryPoints: ['src/webview/main.ts'],
    outfile: webview,
    bundle: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2020',
    define: defineFor(''),
    logLevel: 'silent',
  });

  const built = { extension, webview, webviewCode: fs.readFileSync(webview, 'utf8') };
  cache.set(key, built);
  return built;
}
