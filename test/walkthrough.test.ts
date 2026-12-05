import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import test from 'node:test';

/**
 * The walkthrough is the only screen a person sees right after installing, so
 * every link and image in it has to exist in the package. These checks are the
 * same idea as the Figma plugin's claim tests: the listing cannot promise a
 * command the manifest does not register or a screenshot the vsix does not ship.
 */

const projectRoot = process.cwd();
const manifest = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8')) as {
  version: string;
  contributes: {
    commands: { command: string }[];
    walkthroughs?: {
      id: string;
      title: string;
      steps: { id: string; media: { markdown?: string; image?: string }; completionEvents?: string[] }[];
    }[];
  };
};

test('the manifest ships a getting-started walkthrough', () => {
  const walkthroughs = manifest.contributes.walkthroughs ?? [];
  assert.equal(walkthroughs.length, 1);
  assert.equal(walkthroughs[0].id, 'snapcode.gettingStarted');
  assert.ok(walkthroughs[0].steps.length >= 3);
});

test('every walkthrough step points at a file that exists', () => {
  for (const step of manifest.contributes.walkthroughs![0].steps) {
    for (const key of ['markdown', 'image'] as const) {
      const relative = step.media[key];
      if (!relative) continue;
      assert.ok(fs.existsSync(path.join(projectRoot, relative)), `${key}: ${relative}`);
    }
  }
});

test('every command linked from a walkthrough is registered', () => {
  const registered = new Set(manifest.contributes.commands.map((c) => c.command));
  for (const step of manifest.contributes.walkthroughs![0].steps) {
    const markdown = fs.readFileSync(path.join(projectRoot, step.media.markdown!), 'utf8');
    const links = [...markdown.matchAll(/command:([a-zA-Z0-9_.]+)/g)].map((m) => m[1]);
    for (const link of links) {
      assert.ok(registered.has(link), `unregistered command in walkthrough: ${link}`);
    }
    for (const event of step.completionEvents ?? []) {
      const command = event.replace(/^onCommand:/, '');
      assert.ok(registered.has(command), `completion event names an unregistered action: ${event}`);
    }
  }
});

test('the walkthrough claims only what the free plan gives away', () => {
  const markdown = manifest.contributes.walkthroughs![0].steps
    .map((step) => fs.readFileSync(path.join(projectRoot, step.media.markdown!), 'utf8'))
    .join('\n');
  // Free tier is 1x/2x PNG; 3x/4x, SVG and PDF are Pro. The copy must keep them apart.
  const freeSection = markdown.slice(markdown.indexOf('Free, forever:'), markdown.indexOf('Drag the zoom'));
  assert.ok(freeSection.includes('2×'));
  assert.ok(!freeSection.includes('3×'));
  assert.match(markdown, /Pro \(\$9, one-time/);
});

test('the support address is a real one, not an empty string', () => {
  const config = fs.readFileSync(path.join(projectRoot, 'src', 'config.ts'), 'utf8');
  assert.match(config, /supportEmail: '[^']+@[^']+'/);
});
