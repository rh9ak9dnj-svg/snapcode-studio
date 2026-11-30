#!/usr/bin/env node
// Build script for SnapCode Studio.
//
// Three bundles are produced:
//   dist/extension.js  - the extension host (Node, CommonJS, `vscode` external)
//   media/studio.js    - the studio webview (browser, IIFE)
//   media/pdf.js       - jsPDF (~800 KB), injected only when a PDF is exported
//
// Polar account values are baked in at build time so that shipping a build
// with real checkout simply means setting the environment variables and
// rebuilding:
//   POLAR_ORGANIZATION_ID      organization id from Polar > Settings > Identifiers
//   POLAR_CHECKOUT_URL         your Polar checkout link for the $9 product
//   POLAR_LICENSE_BENEFIT_ID   optional benefit id (recommended when the
//                              organization sells more than one license product)
//   POLAR_API_BASE             optional API base, defaults to https://api.polar.sh
import * as esbuild from 'esbuild';
import process from 'node:process';

const production = process.argv.includes('--production');
const watch = process.argv.includes('--watch');

const polar = {
  organizationId: process.env.POLAR_ORGANIZATION_ID ?? '',
  checkoutUrl: process.env.POLAR_CHECKOUT_URL ?? '',
  benefitId: process.env.POLAR_LICENSE_BENEFIT_ID ?? '',
  apiBase: process.env.POLAR_API_BASE ?? '',
};

if (production) {
  console.log(
    `[snapcode] polar: organization=${polar.organizationId ? 'set' : 'EMPTY'} ` +
      `checkout=${polar.checkoutUrl ? 'set' : 'EMPTY'}`,
  );
}

const shared = {
  bundle: true,
  logLevel: 'info',
  sourcemap: production ? false : 'inline',
  minify: production,
  define: {
    __POLAR_ORGANIZATION_ID__: JSON.stringify(polar.organizationId),
    __POLAR_CHECKOUT_URL__: JSON.stringify(polar.checkoutUrl),
    __POLAR_BENEFIT_ID__: JSON.stringify(polar.benefitId),
    __POLAR_API_BASE__: JSON.stringify(polar.apiBase),
  },
};

const targets = [
  {
    ...shared,
    entryPoints: ['src/extension.ts'],
    outfile: 'dist/extension.js',
    platform: 'node',
    format: 'cjs',
    target: 'node18',
    external: ['vscode'],
  },
  {
    ...shared,
    entryPoints: ['src/webview/main.ts'],
    outfile: 'media/studio.js',
    platform: 'browser',
    format: 'iife',
    target: 'es2020',
  },
  {
    ...shared,
    entryPoints: ['src/webview/pdf.ts'],
    outfile: 'media/pdf.js',
    platform: 'browser',
    format: 'iife',
    target: 'es2020',
  },
];

if (watch) {
  const contexts = await Promise.all(targets.map((t) => esbuild.context(t)));
  await Promise.all(contexts.map((c) => c.watch()));
  console.log('[snapcode] watching…');
} else {
  await Promise.all(targets.map((t) => esbuild.build(t)));
  console.log('[snapcode] build complete');
}
