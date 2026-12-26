# Changelog

All notable changes to SnapCode Studio are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project adheres to [Semantic Versioning](https://semver.org/).

## [0.3.4] — 2026-12-16

Extension fix, packaged and verified locally. The Marketplace upload is a separate, approved step:
this build is the artifact to upload (see `docs/PUBLISHING.md`).

### Fixed

- **The 0.3.4 package shipped `.github/workflows/publish.yml` to buyers.** `.vscodeignore` did not list `.github/**`, and that file was created for this release, so the vsix carried `extension/.github/workflows/publish.yml` (3,078 bytes of CI workflow with its comments and secret names). It is excluded now, the artifact was repackaged (21 → 20 files; the 3,078-byte workflow is gone), and `npm run check:claims` reads the vsix central directory and fails if a package carries `.github`, `.env` or `node_modules`, or a `dist/extension.js` that is not the current build.
- **Two brand presets saved in the same millisecond shared one id.** `saveTemplate` built the id from `Date.now()` alone, so a quick second save (or a save that replaced a preset immediately after) produced the same id: deleting one preset could remove the other, or nothing at all. Ids now carry a monotonic suffix, and replacing a preset by name **keeps its id** so a delete issued for it still finds it. Found because `brand presets are saved to and deleted from globalState` failed in 4 of 10 runs (`test/extension.test.ts:208`).
- **A test that waited one macrotask for the webview's `ready` message** failed under CPU load and took 14 tests in `test/webview.test.ts` down with it (1 run in 6). It now polls for up to 5 s. **Suite: 147 → 148 tests** (new regression test for the id fix), 8 consecutive green runs where the old code failed 4 in 10.

## [Unreleased] — 2026-12-09

Release tooling only. Nothing in this section changes the extension, so the shipped version stays 0.3.3.

### Added

- **`npm run check:claims`** (`scripts/check-claims.mjs`) — a release gate that reads what the Marketplace item page shows and compares it to the build: the test count in the README against the suite's own `# pass` line, the `.vsix` name against `package.json`, the price and offline grace against `src/config.ts`, the four exact sizes against `RATIOS`, every referenced screenshot file on disk, the display-name search phrase, the 30-keyword limit, the support address and the walkthrough. `-- --fast` skips the test run.
  - Why: v0.3.3 existed only because the item page was showing "142 tests" and `snapcode-studio-0.3.0.vsix`. Nothing checked those numbers, so a stale claim reached buyers. This makes that class of defect fail before packaging.
- **`.github/workflows/publish.yml`** — publish through GitHub Actions with OIDC (`vsce publish --oidc`) instead of a Personal Access Token. Azure DevOps global PATs were retired on **2026-12-01** (official publishing page), and every release up to v0.3.3 was uploaded with `vsce login` + PAT, so the next upload would have failed at the credential step. The workflow runs the tests, builds with the Polar identifiers from repository secrets, asserts `polar: organization=set`, packages, and only publishes when `dry_run` is off.

## [0.3.3] — 2026-12-07

A listing-copy release. No feature, price or licence change.

### Fixed

- **"Building from source" in the README** now states **147 tests** (was 142) and names the package `snapcode-studio-<version>.vsix` instead of pinning it to the `0.3.0` artifact. This paragraph is rendered word for word on the Marketplace item page, where a buyer checks the quality claims before installing.
- The screenshot caption for the gradient backgrounds now says *16 gradient backgrounds, six shown*, which is what the image is.

### Why

The live item page had been showing 142 tests and a `snapcode-studio-0.3.0.vsix` filename while the shipped build runs 147 tests. The product itself is unchanged; only the words a buyer reads before installing are corrected.

## [0.3.2] — 2026-12-05

An onboarding release. The product was complete enough to buy and nobody was reaching the first success — 74 Marketplace downloads, 1 install, 0 ratings, 0 sales.

### Changed

- **Display name** now reads `SnapCode Studio — Code Screenshot & Code to Image` (singular *Screenshot*; was `… — Code Screenshots & Code to Image`). The Marketplace indexes the display name, and v0.3.1's name carried only the plural phrase: after the v0.3.1 re-measure, the singular query `code screenshot` did not appear in the top 100 while `code screenshots` ranked 2/50.

### Added

- **Getting-started walkthrough** (`contributes.walkthroughs`). VS Code opens it on install: select code and press `Ctrl+Alt+S`, style it in the studio, export or unlock Pro. Each step links directly to its command, and the third step states what Pro adds and at what price.
- **Support address** in the licence dialog (`SnapCode Studio: License Status`). It was an empty string before, so a free or paying user had no contact path inside the product.

### Why

With 74 downloads against 1 install, the binding constraint is the distance between install and the first exported image, not another feature. VS Code shows the walkthrough itself on install, so this needs no startup activation and no popup. The walkthrough files and command links are checked by `test/walkthrough.test.ts`, so a link to a command the manifest does not register fails the suite.

## [0.3.1] — 2026-12-03

A discovery release. No feature, price or licence change — only the words the Marketplace search indexes.

### Changed

- **Display name** is now `SnapCode Studio — Code Screenshots & Code to Image` (was `… — Code Screenshots`).
- **Keywords** now include the phrases people actually search for (`code screenshot`, `code to image`, `screenshot code`, `code snapshot`, `code image generator`, `code snippet image`, `beautiful code screenshots`, `code card`) and `codesnap / polacode / carbon alternative` (30 total).
- **Description** names a code screenshot and code to image in the first clause; the word *screenshot* was missing from the indexed description before.

### Why

Measured with the Marketplace search API on 2026-12-03: v0.3.0 ranked **33/50** for `code screenshot`, **31/50** for `screenshot code`, and **did not appear** for `code to image`, `code image`, `code snapshot`, `code snippet image` or `code screenshot generator`; it was **#1** only for its own name. 브이1's re-verified Sixth case (2 months <100 installs → 270 installs/day after the name and keywords changed) and its Figma cases (directory search as the main channel) are the evidence. Full baseline, method and re-measure plan: `docs/marketplace-discovery-2026-12-03.md`.

## [0.3.0] — 2026-12-02

The release that answers “why not the free tool?” with things the free tools cannot do: every feed size from one click, a look a team can share, and proof that the code never leaves the editor.

### Added

- **All sizes (Pro)** — one click renders the current look at 1080×1350, 1080×1080, 1200×630 and 1920×1080 and writes the four PNGs into a folder the user picks, instead of four manual crops and four save dialogs. The last used folder (workspace, `saveDirectory` or home) is the starting point.
- **Shareable brand presets (Pro)** — *Copy preset* puts the current look on the clipboard as a versioned JSON document; *Import* validates and applies one. Typography, padding and line numbers never travel, so a shared preset cannot shrink someone else's code. Unknown keys, foreign documents and out-of-range values are rejected or clamped.
- **Review invitation after five successful exports** — one notification, shown once per install, with a direct link to the Marketplace review form. No prompt on install, no repeat.
- License checks now honour the documented **14-day offline grace in the UI**. A paying customer whose 24-hour re-check has not run (offline, fresh start) now opens the studio as Pro instead of briefly seeing the Free plan and a locked export.

### Fixed

- **Marketplace screenshots rendered code in the wrong font.** Composed marketing documents embedded each snapshot in a nested `<svg>`, which drops font attributes in the rasteriser: every token was drawn in the proportional UI font while the layout still reserved monospace advances, so the code looked spaced-out and broken. Snapshots are now placed with a transformed group, and every `<text>` carries its own `font-family` — which also makes the exported SVG render correctly in tools that do not inherit fonts.
- **A dead “Window title” control.** The title fields are disabled with frames that have no title bar (basic, minimal, none), with a tooltip explaining why, instead of accepting text that could never appear.
- The activation message said *2×–4× PNG* is unlocked; 2× has been free since 0.2.0. It now says 3×–4×.
- The panel mock used for the Marketplace listing shows the new buttons, and the README now states the privacy story, the Free vs Pro split and the SVG font limitation explicitly.

### Changed

- **Listing positioning** — the README now leads with the only thing a free web tool cannot copy: the code never leaves the editor. The comparison table names the maintained free extensions honestly instead of claiming the whole category is abandoned, and a “Who it is for” section makes the $9 decision concrete (dev-rel teams, docs and talks, code that cannot be uploaded).
- `package.json` description and keywords target the pro publisher use case (`devrel`, `developer marketing`, `brand preset`, `privacy`). Superseded in 0.3.1 by the search-phrase keywords above.

### Tests

- 142 automated tests (up from 121): size-set targets and file names, preset encode/decode/validation, the offline-grace window (inside 14 days and past it), the All-sizes upsell on the free plan, the title field following the frame, preset copy, and applied shared presets.


## [0.2.0] — 2026-11-30

The commercial release: the clipboard path is now reliable, the editor's own typography can no longer be overridden by a stale setting, Pro has features worth $9, and every Pro control can be previewed before paying.

### Fixed

- **Clipboard copy no longer fails silently.** `Copy PNG` (and the automatic copy after Quick Copy) now waits for the webview to have focus and retries up to 15 times over ~2 seconds before giving up. The legacy path copies a `data:image/png;base64` URL instead of a `blob:` URL, so pasting into Slack, Notion, Figma, Docs and Word keeps the pixels. A toast is only shown when the copy really succeeded; on failure the studio says *“Clipboard blocked — click Copy PNG or press Ctrl+C”* instead of pretending.
- **Saved settings no longer shrink or restyle the code.** Options restored from the last session are limited to the look (background, frame, ratio, title, highlight, watermark). Font family, font size, line height, padding, margin and line numbers always come from the editor the snippet was captured from.
- **The licence check no longer blocks the studio.** The panel paints from a cached licence state immediately and revalidates in the background; a changed plan is pushed to the webview. A licence check now times out after 4.5 s.
- **A released device activation is recovered.** If Polar answers `404` for a stored activation id (device removed in the dashboard, activation limit changed), the extension clears the stale id, validates the key itself and reserves a fresh activation instead of reporting a paid key as invalid.

### Added

- **Line highlight / focus mode** — click line numbers or type `5, 9-12`; highlighted lines get a band, the rest are dimmed (Pro).
- **Transparent background and any hex background colour** (Pro) — real alpha channel in PNG and SVG, colour picker or hex input, checkerboard preview in the studio.
- **Exact social sizes with balanced layout** (Pro) — 1080×1350, 1080×1080, 1200×630 and 1920×1080; the whole card (font, padding, frame, watermark) scales to sit large and centred instead of floating in empty margin.
- **Brand presets** (Pro) — save the current style under a name in `globalState` and apply it in one click; delete when done.
- **Editable or hidden window title.**
- **Pro preview instead of dead controls** — every Pro control is clickable on the free plan and applies to the live canvas, with a banner (*“Pro preview — Unlock with Pro ($9)”*) plus `Get Pro` / `Activate key`, and a locked export while the preview needs Pro. Closing and reopening starts from free defaults.
- **2× PNG is free**; only 3× and 4× stay Pro.
- **Studio keyboard shortcuts** — <kbd>Ctrl/Cmd</kbd>+<kbd>C</kbd> copies the PNG and <kbd>Ctrl/Cmd</kbd>+<kbd>S</kbd> saves it, while text fields keep their normal behaviour.
- **First-run welcome** with the shortcut hint and an `Open Studio` button, shown once per install.

### Changed

- **The studio is now a sidebar layout** — grouped panels (Background, Layout, Highlight, Watermark, Brand presets) beside a larger preview, with a sticky export row.
- **jsPDF left the initial bundle.** The webview bundle dropped from 842 KB to 32 KB; jsPDF (~800 KB) ships as `media/pdf.js` and is injected only when *Save PDF* is used.
- **Marketplace listing** — `displayName` is now *SnapCode Studio — Code Screenshots*, with a gallery banner, richer keywords (`codesnap`, `polacode`, `carbon`, `ray.so`, …), a `qna` link, a corrected competitor comparison, a FAQ (refund, devices, offline, privacy) and regenerated screenshots that show the real panel.
- Polar licence checks are documented as 3 devices with a 14-day offline grace window.

### Tests

- 121 automated tests (up from 94): exact-size layouts and scaling, highlight bands and dimming, transparent/solid backgrounds, title hiding, preset parsing, hex parsing, Pro-preview banner and export lock, free 2× scale, keyboard shortcuts, template storage, editor-typography precedence, one-shot onboarding and stale-activation recovery.

## [0.1.0] — 2026-11-30

First public release.

### Added

- **Quick copy**: `Ctrl+Alt+S` / `Cmd+Alt+S` captures the selection (or the visible editor area) and copies a PNG to the clipboard in one step.
- **Studio preview** with live re-rendering, zoom and fit-to-window, opened from the editor context menu, the command palette or `Ctrl+Alt+Shift+S`.
- **Editor-accurate rendering**: active colour theme (including `include` chains and themes from extensions), editor font family and size, line height, tab size, real line numbers, exact line breaks and indentation, with tabs expanded on true tab stops and the block optionally dedented.
- **Syntax highlighting** for JavaScript/TypeScript, Python, Ruby, Lua, shell, SQL, JSON/JSONC, YAML, CSS/SCSS/Less, HTML/XML/Vue/Svelte, Markdown and C-family languages, mapped onto the theme's `tokenColors`.
- **Export**: clipboard PNG, PNG file, and — with Pro — SVG vector, PDF and 2×/3×/4× PNG.
- **Pro styling**: 16 curated gradient backgrounds, macOS / Windows / Minimal / No-frame window styles, 16:9 / 4:5 / 1:1 aspect ratios, custom watermark with six positions.
- **Polar licence support**: `SnapCode: Activate Pro License`, `SnapCode: Deactivate Pro License`, `SnapCode: License Status` and `SnapCode: Buy Pro License`, using Polar's public customer-portal license-key endpoints (`validate`, `activate`, `deactivate`). Keys are stored in VS Code SecretStorage, with a 24-hour check interval and a 14-day offline grace window.
- **Settings** for fonts, spacing, line numbers, default presets, watermark, save directory and file-name pattern.
- Build tooling: esbuild bundles, TypeScript type checking, 94 automated tests and `vsce` packaging.

### Security

- No telemetry. The only network request is the licence check that the user triggers, sent to Polar's public API with the licence key and organization id.
