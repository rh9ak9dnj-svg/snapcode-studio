# Marketplace discovery audit — 2026-12-03 (1호)

Why this file exists: 브이1's 16:00 round (Framer plugin inflow + re-verified VS Code cases) showed that
**the single largest install lever for a small developer tool is being found in the marketplace's own
search**, not the product page. Sixth (a VS Code AI assistant) spent two months under 100 installs and then
moved to **270 new installs a day** after rewriting its extension name and keywords (브이1 `초기유입보강-브이1.md`,
A2, re-verified twice; the "30,000 installs" is the post's title figure, the measured daily figure in the body is 270).
Bluespec hit 100 installs in a month through a personal community (A1). Figma plugins behave the same way:
autoname reached 5,000 users in a week and Florian's plugin 3,000 users, with the directory search as the
main channel (A5, A6), and only **one** of those 3,000 paid.

브이2's level review of the domestic blogs found the same failure in another medium: *"제목이 검색어와 약간
어긋남 → 제목을 검색어 중심으로"*. A listing title that does not contain the words people type is invisible
no matter how good the product is.

## Baseline — measured 2026-12-03 16:24–16:31 KST

Query = VS Code Marketplace gallery search API (`extensionquery`, sortBy 0 = relevance), pageSize 50,
publisher/extension `pixelforge-studio.snapcode-studio`, v0.3.0 (published 2026-12-02 19:07).
Position counts only the 50 results the API returns for that query.

| Search term a user types | SnapCode position | Top result (installs) |
|---|---|---|
| `code screenshot` | **33 / 50** | Vkrsi.code-screenshot — 748 |
| `screenshot code` | **31 / 50** | adpyke.codesnap — 4,031,391 |
| `code to image` | not in the 50 | devshot.devshot-snap — 213 |
| `code image` | not in the 50 | — |
| `code snapshot` | not in the 50 | — |
| `beautiful code screenshot` | not in the 50 | — |
| `code screenshot generator` | not in the 50 | — |
| `snippet image` | not in the 50 | — |
| `snapcode studio` | **1 / 50** | SnapCode Studio |

Read: the listing is found **only by its own brand name**. For every generic phrase a developer actually
types it sits on page 4 or nowhere, while 200–700-install extensions that put the phrase in their display
name rank above it. The product is not the problem; the door is.

## Change made (v0.3.1, metadata only)

1. **Display name** — `SnapCode Studio — Code Screenshots` → `SnapCode Studio — Code Screenshots & Code to Image`
   (55 characters, brand first so the brand query stays #1).
   Precedent in the same results: `DevShot — code to image`, `Code to Image: Create beautiful code images`,
   `RayThis: Instant Beautiful Code Screenshots`.
2. **Keywords** — added the exact phrases from the table above plus `codesnap alternative`,
   `polacode alternative`, `carbon alternative`, `code card`, `code snippet image` (30 total).
3. **Short description** — now contains both `code screenshot` and `code to image` verbatim.
   Before: *"Code cards in one shortcut: theme-accurate PNG/SVG/PDF…"* — the word *screenshot* did not appear
   anywhere in the description text the search indexes.

No feature, price, licence or claim changed. Nothing in the listing describes something the extension does
not do: it does make code screenshots in PNG/SVG/PDF and it does turn a selection into an image.

## Published — v0.3.1 live 2026-12-03 22:56 KST

Uploaded through the publisher portal on 2026-12-03 (upload accepted 22:48 KST, "It's live!"; gallery
verification finished and the new version appeared in the public gallery at **22:56:17 KST** —
`lastUpdated 2026-12-03T13:56:17.053Z`). Metadata only: no code, price, licence or claim changed.

| Check | Result |
|---|---|
| Portal (`/manage/publishers/pixelforge-studio`) | `0.3.1`, Verifying → live, Updated `just now`; screenshot `docs/marketplace-release-0.3.1/snapcode-0.3.1-manage-2026-12-03-2248.png` |
| Public item page | HTTP 200, title `SnapCode Studio — Code Screenshots & Code to Image`; screenshot `docs/marketplace-release-0.3.1/snapcode-0.3.1-market-page-2026-12-03-2300.png` |
| Gallery `extensionquery` (1st) | `versions: [0.3.1]`, new `displayName`, `lastUpdated 2026-12-03T13:56:17.053Z` |
| Gallery `extensionquery` (2nd) | same `displayName` + `0.3.1`; Version History tab lists `0.3.1` (4 minutes ago) |
| Version History | `0.3.1` → `0.3.0` (2026-12-02) → `0.2.0` (2026-12-01) |
| vsix from gallery | HTTP 200, 1,316,337 bytes; served gzip-encoded, after decoding **SHA-256 `5aa308bd9bfcf3caa2386f072d17c3d69e52cebd015e1e967ceadec40c768b87` = local file** |
| Tags on listing | 28 new tags incl. `code to image`, `code image generator`, `code screenshot`, `codesnap alternative`, `polacode alternative` |

Note on the hash: the gallery serves the package with `Content-Encoding: gzip`, so a naive `curl` of the
vspackage endpoint saves a `.vsix` that is not a zip. Decoded first (as `gunzip -c`), the bytes are identical
to the local artifact — the Marketplace does not re-sign this extension.

Gallery statistics at 23:15 KST (one more read of the same endpoint): `downloadCount 48`, `install 1`,
`weightedRating 4.44` (carried over from the 0.3.0 reviews). The **downloadCount** is the figure used in
the earlier audits (43 at 06:10, 43–45 at 16:00); the **install** counter is the one the public listing
prints ("1 install"), so the two never agree — quote `downloadCount` for trend and `install` for what the page
shows.

### Immediate post-publish positions (not stable yet — do not read as final)

Measured 2026-12-03 23:00–23:05 KST, same method as the baseline (**index still rebuilding**: two runs
seconds apart gave `code to image` = 4 then 5).

| Search term | Before (v0.3.0) | At publish (v0.3.1) |
|---|---|---|
| `code to image` | not in the 50 | **4–5 / 50** |
| `code image` | not in the 50 | 41 / 50 |
| `code screenshot` | 33 / 50 | not in the 50 |
| `screenshot code` | 31 / 50 | not in the 50 |
| `code snapshot`, `snippet image`, `beautiful code screenshot`, `code screenshot generator` | not in the 50 | not in the 50 |
| `snapcode studio` | 1 / 50 | 1 / 50 |

The two "code screenshot" phrases reading *worse* right after publish is most likely index churn, not a
regression: the listing still carries both phrases in its name, keywords and short description, and a search
index mid-rebuild demotes newly written documents. The +24 h / +7 d runs decide it.

## Re-measure (must be done after publishing, same method)

```
python3 scripts/marketplace-rank.py     # default phrases; --json for machine-readable
```

Scheduled from the publish time: **+24 h = 2026-12-04 22:56 KST**, **+7 d = 2026-12-10 22:56 KST**
(the 2026-12-04 round is the first that means anything, since the immediate numbers above were taken while
the index was still being rebuilt).

Record position for `code screenshot`, `code to image`, `screenshot code` at both points, alongside
`downloadCount` (43 at publish, 48 by 23:15) and `install` (1). A position inside the first 50 for `code to image` is the first evidence that the door
moved; installs follow with a lag. If positions do not move after the marketplace re-indexes (24–48 h),
the next lever is **Open VSX** (a second search surface, no review), not more copy.

## Not done here

- **Publishing v0.3.1** — done through the publisher portal on 2026-12-03 22:56 KST (see the published
  section above); no PAT was needed.
- **Open VSX** — needs an Eclipse account/token; recommended next if the marketplace re-index does not move.
- Price, trial length and Pro scope are untouched: with 43–45 downloads and 0 purchases, there is still no
  evidence to justify changing them (the same conclusion as the 12-02 audit).
