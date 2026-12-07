# v0.3.3 — release evidence (2026-12-07 17:38 KST)

A listing-copy release. No feature, price or licence change: v0.3.3 publishes the README correction
that was committed (`7e4f8ea`) after v0.3.2 went live, with the version bumped (`ae2dafd`).

## What shipped

| Item | v0.3.2 (live 10:30) | v0.3.3 |
|---|---|---|
| `version` | 0.3.2 | **0.3.3** |
| README "Building from source" test count | 142 tests | **147 tests** |
| README package name in that block | `snapcode-studio-0.3.0.vsix` | `snapcode-studio-<version>.vsix` |
| Gradient screenshot caption | "Six gradient backgrounds" | "16 gradient backgrounds, six shown" |
| `displayName` | `SnapCode Studio — Code Screenshot & Code to Image` | unchanged (singular, kept) |
| Features / price / licence | — | unchanged (Free + Pro $9 one-time) |

## Build and checks

| Check | Result |
|---|---|
| `npx tsc --noEmit` (Node 22.15.0) | clean |
| `npm test` | **147 / 147** pass (34.6 s) |
| `npm run build` | ok — `dist/extension.js` 62.2 kb, `media/pdf.js` 800.5 kb; `polar: organization=set checkout=set` |
| secret scan (dist, media, src, package.json, README, CHANGELOG) | 0 hits for token/key patterns; `.env` excluded by `.vscodeignore` |
| `vsce package` | `snapcode-studio-0.3.3.vsix`, 20 files, 1,319,238 bytes |
| **SHA-256 (local)** | `2412bca5a51baf860efdaf06bb68e1d8083274397efdd54e3614a67b41f9847f` |

## GitHub

- `ae2dafd` — "0.3.3: 리스팅 문구 정정본 — README '147 tests'·패키지 파일명 일반화", author
  `doking3 <doking3@users.noreply.github.com>`, pushed to `main` before the Marketplace upload.
- `docs/PUBLISHING.md` checklist also corrected (142 → 147 tests).

## Marketplace verification

| Source | Evidence |
|---|---|
| Publisher portal (`/manage/publishers/pixelforge-studio`) | "It's live!" toast, row `0.3.2 ▶ Verifying 0.3.3`, Updated "just now" — `snapcode-0.3.3-manage-2026-12-07.png` |
| Public item page → Version History | **0.3.3 — just now** (0.3.2 — 7 hours ago) — `snapcode-0.3.3-version-history-2026-12-07.png` |
| Public item page → Overview | "Building from source" reads **147 tests** and `snapcode-studio-<version>.vsix` — `snapcode-0.3.3-market-page-147tests-2026-12-07.png` |
| Gallery `extensionquery` (filterType 7, flags 950) | latest version **0.3.3**, `lastUpdated 2026-12-07T08:38:53.543Z` (= 17:38:53 KST) |
| Gallery Details asset | body contains `147 tests` and `snapcode-studio-<version>.vsix`; no `142 tests` |
| Gallery VSIXPackage download | gzip-decoded bytes **1,319,238 B, SHA-256 `2412bca5…9847` = local file**, zip 20 entries, `extension/package.json` version 0.3.3 |

Upload path: **More Actions… → Update** on the existing row (New extension still fails with
"extension already exists"). The reCAPTCHA image grid appeared once; it cleared on its own after a
60-second wait and the upload completed in about 6 minutes, matching v0.3.2.

## Still open

- Install a packaged vsix on a desktop VS Code and run the five flows in `docs/PUBLISHING.md` — needs a PC.
- +24 h rank re-measure: 2026-12-08 ~10:30 KST; the +7 d run stays 2026-12-10 23:00 (scheduled action
  `📈-1호-v031-7일-검색순위-재측정`).
