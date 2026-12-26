#!/usr/bin/env node
/**
 * Release gate: the numbers and paths the Marketplace item page shows must match the build.
 *
 * Why this exists: v0.3.3 (2026-12-07) was a whole release whose only change was fixing
 * "142 tests" and `snapcode-studio-0.3.0.vsix` in the README — both were stale numbers a
 * buyer reads on the item page before installing. Nothing caught it because nothing checked
 * the README against the code. This does, in one command, before packaging:
 *
 *   npm run check:claims            # full gate (runs the test suite, ~25s)
 *   npm run check:claims -- --fast  # skip the test run (numbers from the last known count)
 *
 * Exits 1 with a list of every mismatch. Read-only: it never writes into the package.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fast = process.argv.includes('--fast');
const read = (p) => readFileSync(resolve(root, p), 'utf8');
const problems = [];
const ok = [];

const pkg = JSON.parse(read('package.json'));
const readme = read('README.md');
const config = read('src/config.ts');
const model = read('src/core/model.ts');
const changelog = read('CHANGELOG.md');

function check(condition, message) {
  if (condition) ok.push(message);
  else problems.push(message);
}

// 1. Test count -------------------------------------------------------------------------
const readmeCounts = [...readme.matchAll(/(\d[\d,]*)\s+tests\b/g)].map((m) => Number(m[1].replace(/,/g, '')));
check(readmeCounts.length > 0, 'README states a test count');
if (!fast) {
  const out = execFileSync('npm', ['test'], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 64 * 1024 * 1024, // TAP output for the whole suite is ~2 MB
  });
  const passed = Number(/^# pass (\d+)$/m.exec(out)?.[1] ?? NaN);
  check(Number.isFinite(passed), 'test suite reported a pass count');
  for (const n of readmeCounts) {
    check(n === passed, `README "${n} tests" matches the suite (${passed})`);
  }
  if (problems.length === 0) console.log(`  suite: ${passed} passing`);
} else {
  console.log('  --fast: test suite not run, test-count check skipped');
}

// 2. Package filename the README quotes ------------------------------------------------
const vsixMentions = [...readme.matchAll(/snapcode-studio-([0-9][\w.-]*?\.vsix|<version>\.vsix)/g)].map((m) => m[1]);
check(vsixMentions.length > 0, 'README names the package it ships');
for (const mention of vsixMentions) {
  const expected = `snapcode-studio-${pkg.version}.vsix`;
  if (mention === '<version>.vsix') {
    ok.push('README uses <version> rather than pinning a stale artifact name');
    continue;
  }
  const matches = `snapcode-studio-${mention}`;
  if (matches === expected) continue;
  // A CHANGELOG line that documents a past release is allowed to name that past file.
  const documented = changelog.includes(matches);
  check(documented, `README's package name "${matches}" is the current artifact (${expected})`);
}

// 3. Price, licence terms, grace ------------------------------------------------------
const priceLabel = /priceLabel:\s*'([^']+)'/.exec(config)?.[1];
const graceDays = /LICENSE_GRACE_DAYS\s*=\s*(\d+)/.exec(config)?.[1];
check(Boolean(priceLabel), 'src/config.ts defines priceLabel');
check(readme.includes(priceLabel ?? '∅'), `README quotes the price the code ships (${priceLabel})`);
check(readme.includes(`${graceDays} days`) || readme.includes(`${graceDays}-day`),
  `README states the ${graceDays}-day offline grace the code ships`);
check(pkg.pricing === 'Free', 'package.json keeps pricing "Free" (the $9 tier is a licence, not the listing)');
check(/3 devices/.test(readme), 'README states the 3-device limit the Polar benefit enforces');
check(/14-day refund/.test(readme), 'README states the refund window');

// 4. Social sizes the Pro export promises ----------------------------------------------
const sizes = [...model.matchAll(/width:\s*(\d+),\s*\n\s*height:\s*(\d+)/g)].map((m) => `${m[1]}×${m[2]}`);
check(sizes.length >= 4, `RATIOS defines the exact-size presets (${sizes.length})`);
for (const size of new Set(sizes)) {
  check(readme.includes(size), `README lists ${size}, which model.ts exports`);
}

// 5. Images the item page renders ------------------------------------------------------
const images = [...readme.matchAll(/!\[[^\]]*\]\((media\/[^)\s]+)\)/g)].map((m) => m[1]);
check(images.length > 0, 'README references its screenshots');
for (const image of images) {
  check(existsSync(resolve(root, image)), `${image} exists (a missing file is a broken image on the item page)`);
}

// 6. Marketplace metadata the listing form asks for -----------------------------------
check(Boolean(pkg.displayName?.includes('Code Screenshot')), 'displayName carries the singular search phrase "Code Screenshot"');
check(pkg.galleryBanner?.color && pkg.galleryBanner?.theme, 'package.json sets galleryBanner (the item page header)');
check((pkg.keywords?.length ?? 0) <= 30, `keywords within the Marketplace limit of 30 (has ${pkg.keywords?.length ?? 0})`);
check(Boolean(pkg.supportEmail) || Boolean(config.includes('supportEmail')), 'a support address ships with the extension');
check(Boolean(pkg.contributes?.walkthroughs?.length), 'the getting-started walkthrough is in the manifest');

// 7. Packaged artifact hygiene ---------------------------------------------------------
// v0.3.4 was the first package built after .github/workflows/publish.yml existed, and
// .vscodeignore did not exclude it: the vsix carried extension/.github/workflows/publish.yml
// (3 KB of CI workflow, with its comments and secret names) to every buyer. The README
// checks above only look at the repository, so nothing could see what shipped.
/** List a zip's central directory (name + uncompressed size) without inflating anything. */
function zipDirectory(path) {
  const buf = readFileSync(path);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('not a zip archive');
  const count = buf.readUInt16LE(eocd + 10);
  let offset = buf.readUInt32LE(eocd + 16);
  const entries = [];
  for (let i = 0; i < count; i += 1) {
    if (buf.readUInt32LE(offset) !== 0x02014b50) throw new Error('bad central directory');
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    entries.push({
      name: buf.toString('utf8', offset + 46, offset + 46 + nameLen),
      size: buf.readUInt32LE(offset + 24),
    });
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

const vsixPath = resolve(root, `snapcode-studio-${pkg.version}.vsix`);
if (existsSync(vsixPath)) {
  const entries = zipDirectory(vsixPath);
  const leaked = entries.filter((e) => /\.github|(^|\/)\.env($|\.)|node_modules/.test(e.name));
  check(leaked.length === 0, `vsix ships no .github/.env/node_modules (found: ${leaked.map((e) => e.name).join(', ') || 'none'})`);
  const shipped = entries.find((e) => e.name === 'extension/dist/extension.js');
  const built = statSync(resolve(root, 'dist/extension.js')).size;
  check(Boolean(shipped) && shipped.size === built, `vsix dist/extension.js is the current build (${shipped?.size} vs ${built} bytes)`);
  check(entries.some((e) => e.name === 'extension/readme.md'), 'vsix carries the README the item page renders');
} else {
  ok.push(`snapcode-studio-${pkg.version}.vsix not packaged yet — artifact checks skipped`);
}

// Report -----------------------------------------------------------------------------
for (const line of ok) console.log(`  ok   ${line}`);
if (problems.length) {
  console.error(`\ncheck-claims: ${problems.length} problem(s)`);
  for (const line of problems) console.error(`  FAIL ${line}`);
  process.exit(1);
}
console.log(`\ncheck-claims: PASS — ${ok.length} claims tie to the build (${pkg.name}@${pkg.version})`);
