# v0.3.2 — release evidence (2026-12-07 10:30 KST)

The 12-05 build of 0.3.2 (walkthrough + support address) had never been uploaded: the portal still showed
**0.3.1** when this run started. This release adds the **singular display name** on top of that build.

## What shipped

| Item | Before (v0.3.1) | v0.3.2 |
|---|---|---|
| `displayName` | `SnapCode Studio — Code Screenshots & Code to Image` | `SnapCode Studio — Code Screenshot & Code to Image` |
| Onboarding | none | `contributes.walkthroughs` — 3 steps, each linked to a real command (`snapcode.quickCopy`, `snapcode.openStudio`, `snapcode.buyPro` / `activateLicense`) |
| Support path | empty string in the licence dialog | `rh9ak9dnj@gmail.com` in **License Status** |
| README title | `# SnapCode Studio — Code Screenshots` | `# SnapCode Studio — Code Screenshot & Code to Image` |

## Build and checks

| Check | Result |
|---|---|
| `tsc --noEmit` | clean |
| `npm test` | **147 / 147** pass (34.1 s) |
| `npm run build` | ok — `dist/extension.js` 62.2 kb, `media/pdf.js` 800.5 kb; `polar: organization=set checkout=set` |
| secret scan (dist, media, src, package.json, README, CHANGELOG) | no token/key patterns; `.env` excluded by `.vscodeignore` |
| `vsce package` | `snapcode-studio-0.3.2.vsix`, 20 files, 1,318,948 bytes |
| **SHA-256 (local)** | `d0e00a765652ce8da31621f23a70e679206a68d94040b5f16b0f335b75fb654d` |

Note: this work environment has no Node.js on `PATH`; a portable Node 22.15.0 was fetched to `~/tools` for the
build. The toolchain is not part of the repository.

## GitHub

- commit `9d5334b` — "0.3.2: singular display name — Code Screenshot & Code to Image" (pushed to `main`
  before the Marketplace upload, per the standing rule)

## Marketplace verification (three independent reads)

| Source | Evidence |
|---|---|
| Publisher portal (`/manage/publishers/pixelforge-studio`) | version **0.3.2**, Updated "6 minutes ago", display name already singular — `docs/marketplace-release-0.3.2/snapcode-0.3.2-manage-2026-12-07.png` |
| Public item page | title / breadcrumb / H1 `SnapCode Studio — Code Screenshot & Code to Image`; Version History lists **0.3.2 — 4 minutes ago**; README body is the new one — `docs/marketplace-release-0.3.2/snapcode-0.3.2-market-page.png` |
| Gallery `extensionquery` (filterType 7) | `displayName` singular, `versions: [0.3.2]`, `lastUpdated 2026-12-07T01:30:25.77Z` (= 10:30:25 KST) |
| Gallery `vspackage` download | gzip-decoded bytes **SHA-256 `d0e00a76…654d` = local file**; zip with 20 entries — the Marketplace serves exactly this package |

Upload path: **New extension → Visual Studio Code** fails with *"extension already exists"*; the correct route
is **More Actions → Update** on the existing row. The upload form's reCAPTCHA returned "Cannot contact
reCAPTCHA" once and cleared on a retry; the second attempt uploaded and verified in ~6 minutes.

## Search positions immediately after publish

`python3 scripts/marketplace-rank.py`, gallery `extensionquery`, `sortBy 0` (relevance), pageSize 50; two runs
3 minutes apart gave **identical** values. PageSize 100 used to test beyond the page boundary.

| Search term | 12-04 23:05 (+24 h, v0.3.1) | **12-07 10:36 (v0.3.2)** |
|---|---|---|
| `code screenshot` (singular) | not in the 100 | **2 / 50** |
| `screenshot code` | not in the 100 | **1 / 50** |
| `code screenshots` (plural) | 2 / 50 | **not in the 100** |
| `code to image` | 4 / 50 | **4 / 50** |
| `code image` | 40 / 50 | 40 / 50 |
| `code image generator` | 20 / 50 | 20 / 50 |
| `code snippet image` | 15 / 50 | 15 / 50 |
| `code screenshot generator` | not in the 50 | 6 / 50 |
| `beautiful code screenshot` | not in the 50 | 12 / 50 |
| `snapcode studio` | 1 / 50 | 1 / 50 |
| `snapcode` | 5 / 9 | 5 / 9 |

Read: the word form in the **display name** drives the match. Moving the name from plural to singular swapped
the pair — `code screenshot` 100+ → **2**, `screenshot code` 100+ → **1**, while `code screenshots` fell
**2 → out of 100**. `code to image` held at 4. This is publish-time index state; the +24 h and +7 d runs decide
whether the swap is net positive.

## Not done / next

- **Install a packaged vsix on a desktop VS Code** (the five flow trials in `docs/PUBLISHING.md`) — needs a PC;
  the phone cannot do it.
- The README "Building from source" paragraph still says *142 tests* and `snapcode-studio-0.3.0.vsix`
  (actual: 147 tests, 0.3.2). Cosmetic; fix together with the next publish so it does not need its own release.
- +24 h re-measure: 2026-12-08 ~10:30 KST. +7 d re-measure stays 2026-12-10.
