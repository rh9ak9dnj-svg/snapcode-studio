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

## +24 h re-measure — 2026-12-04 23:05–23:12 KST

Same endpoint and method (`scripts/marketplace-rank.py`, sortBy 0, pageSize 50). Two full runs 1 minute
apart returned **identical** positions, so the index is no longer churning the way it was at publish time.

| Search term | 12-03 16:24 (v0.3.0) | 12-03 23:00 (at publish) | **12-04 23:05 (+24 h)** |
|---|---|---|---|
| `code screenshot` | 33 / 50 | not in the 50 | **not in the 50 (not in the 100 either)** |
| `screenshot code` | 31 / 50 | not in the 50 | **not in the 50 (not in the 100 either)** |
| `code to image` | not in the 50 | 4–5 / 50 | **4 / 50** |
| `code image` | not in the 50 | 41 / 50 | **40 / 50** |
| `code snapshot` | not in the 50 | not in the 50 | not in the 50 |
| `snippet image` | not in the 50 | not in the 50 | not in the 50 |
| `beautiful code screenshot` | not in the 50 | not in the 50 | not in the 50 |
| `code screenshot generator` | not in the 50 | not in the 50 | not in the 50 |
| `snapcode studio` | 1 / 50 | 1 / 50 | **1 / 50** |

The `code image` and `code to image` numbers are now stable (40 and 4 on repeat), not the publish-time
4-then-5 wobble. To test "out of the 50" beyond the page boundary the same query was run with
`pageSize 100`: SnapCode was absent from all 100 rows for `code screenshot`, `screenshot code` and
`code snapshot`, and at row 4 / 40 for the other two.

### The plural/singular split (new evidence)

Terms measured for the first time in this round, same method:

| Search term | +24 h position |
|---|---|
| `code screenshots` (**plural**) | **2 / 50** |
| `code screenshot` (**singular**) | not in the 100 |
| `snapcode` | 5 / 9 |
| `code image generator` | 20 / 50 |
| `code to image generator` | 20 / 50 (same result set as `code image generator`) |
| `code snippet image` | 15 / 50 |
| `screenshot to code` | not in the 50 |
| `codesnap alternative`, `polacode alternative`, `carbon alternative`, `code card` | not in the 50 (the *alternative* tags are indexed, but they carry no rank alone) |

Read: the display name carries **`Code Screenshots` — plural — and nothing singular**. The query keeps
its word form: `code screenshots` puts the listing at 2 / 50, `code screenshot` cannot find it in 100 rows.
The short description and the 28 tags do contain the singular phrase, but tags alone do not rank — the
top ten for `code screenshot` is made almost entirely of listings with the singular words in their
**display name** (rows 2–7 have 38, 26, 24, 9, 0 and 12 installs; `Frameshot: Code Screenshot Studio`
sits at 6 with **0** installs). Install count is not the gate at that part of the page; the title string is.

The most likely explanation for the drop from 33 / 50 to invisible (an inference — the API does not say
why): v0.3.0's name ended with `— Code Screenshots` (fewer tokens competing for the phrase), while v0.3.1's
name is 55 characters with the phrase diluted by a second phrase (`… — Code Screenshots & Code to Image`).
Either way, the measured trade is real: we gained `code to image` (page 1, row 4) and lost `code screenshot`.

### Statistics at +24 h (gallery `extensionquery`, `lastUpdated 2026-12-03T13:56:17Z`)

| Counter | 12-02 19:15 | 12-03 06:09 | 12-03 23:15 | **12-04 23:07** | Change in 24 h |
|---|---|---|---|---|---|
| `downloadCount` | 27 | 43 | 48 | **74** | **+26** |
| `install` (shown on the page as "1 install") | — | — | 1 | **1** | **0** |
| ratings | — | — | 0 | **0** (public page: "Average rating: 0 out of 5", count `(0)`) | 0 |
| `trendingdaily` / `weekly` / `monthly` | — | — | 0 | 0 / 0 / 0 | 0 |

Two corrections to the earlier notes in this file:

1. **`weightedRating 4.44` is not carried-over reviews.** There are no reviews (0 ratings, count 0); the
   gallery returns a default weighted rating for unrated listings. Nothing is being inherited from 0.3.0.
2. **The baseline table's "Top result (installs)" column is actually `downloadCount`.** For example the
   12-03 baseline records `Vkrsi.code-screenshot — 748`; today the same listing reads
   `install 39,901 / downloadCount 748`. The result sets are the same; only the column label was wrong.

**The number that matters: 26 more downloads, still 1 install, still 0 ratings, still 0 purchases.**
`downloadCount` counts every package fetch — gallery mirrors, extension scanners, aggregator bots, and
our own vsix verification pulls all land in it — while `install` counts clients that reported an install.
A #4 position for `code to image` produced no new install in 24 h. The install counter can lag by a day
or two, so the +7 d run (2026-12-10 22:56 KST) is the honest read; but on today's evidence the increased
visibility did not turn into users.

### What this means for the next lever (action.md item 3)

1. **Singular display name first (cheap, testable in 24 h).** Rename to
   `SnapCode Studio — Code Screenshot & Code to Image` (or `… — Code Screenshot, Code to Image`), so the
   exact string people type is in the title. Cost is one metadata upload through the publisher portal, no
   review, and the same measurement script verifies it in a day. This is a stronger candidate than Open VSX
   for the `code screenshot` problem, because the plural/singular evidence above points at the title.
2. **Open VSX second.** No review gate, a second search surface (VSCodium, Gitpod, Theia users), but it
   needs an Eclipse account/token and does not fix a title that does not match the query.
3. **Do not spend more copy on this product.** Rank is not the binding constraint any more: `code to image`
   is page 1, row 4, and 24 h brought no install and no rating. The 12-02 decision stands — judge by
   2026-12-23~12-30 paid conversion, and free the time for LocaleProof (2호) meanwhile.

`+7 d` re-measure still due **2026-12-10 22:56 KST** with the same script (`code screenshots` and
`snapcode` were added to its default term list this round).

## +7 d re-measure — 2026-12-10 23:02–23:07 KST (v0.3.1 publish +7 d; v0.3.3 live 3.5 d)

Same endpoint and method as every round above: `scripts/marketplace-rank.py` (gallery `extensionquery`,
filterType 10, **no product filter**, sortBy 0 relevance, pageSize 50). Two full runs three minutes apart
returned **identical** positions, so the index is not churning. Terms that fell outside the 50 were
re-queried with `pageSize 100`.

### Search positions — unchanged from 12-07

| Search term | 12-04 23:05 (+24 h) | 12-07 10:30 (v0.3.2 just live) | 12-07 16:20 (+6 h) | **12-10 23:05 (+7 d)** | vs 12-07 |
|---|---|---|---|---|---|
| `code screenshot` | not in the 100 | 2 / 50 | 2 / 50 | **2 / 50** | held |
| `screenshot code` | not in the 100 | 1 / 50 | 1 / 50 | **1 / 50** | held |
| `code to image` | 4 / 50 | 4 / 50 | 4 / 50 | **4 / 50** | held |
| `code image` | 40 / 50 | 40 / 50 | 40 / 50 | **40 / 50** | held |
| `code image generator` | 20 / 50 | 20 / 50 | — | **20 / 50** | held |
| `code snippet image` | 15 / 50 | 15 / 50 | — | **15 / 50** | held |
| `code screenshot generator` | — | 6 / 50 | 6 / 50 | **6 / 50** | held |
| `beautiful code screenshot` | — | 12 / 50 | 12 / 50 | **12 / 50** | held |
| `snapcode studio` | 1 / 50 | 1 / 50 | 1 / 50 | **1 / 50** | held |
| `snapcode` | 5 / 9 | 5 / 9 | 5 / 9 | **5 / 9** | held |
| `code screenshots` (**plural**) | 2 / 50 | not in the 100 | not in the 100 | **not in the 100** | held (still gone) |
| `code snapshot` | not in the 50 | — | — | **not in the 100** | — |
| `snippet image` | not in the 50 | — | — | **not in the 100** | — |

The 12-07 and 12-09 columns were measured in the 48 h round and the v0.3.2 release check and recorded
in the office agent file (`office/agents/doking3.json`), not in this document; they are copied here so the
series is in one place. Nothing in the earlier sections of this file was changed.

### Statistics — downloadCount 127–128, install 5

Gallery `extensionquery` (filterType 7, `pixelforge-studio.snapcode-studio`, flags 914), three reads
between 23:04 and 23:07:

| Counter | 12-02 19:15 | 12-04 23:07 | 12-07 10:30 | 12-09 16:19 | **12-10 23:05** | Change 12-09 → 12-10 (31.8 h) |
|---|---|---|---|---|---|---|
| `downloadCount` | 27 | 74 | 83 | 124 | **127–128** (128, 127, 127) | **+3~4** |
| `install` | — | 1 | 3 | 4 | **5** | **+1** |
| ratings | 0 | 0 | 0 | 0 | **0** — public page: `Average rating: 0 out of 5`, no review count shown; API has no `ratingcount` field | 0 |
| `weightedRating` | — | 4.44 (default for unrated) | 4.44 | 4.44 | 4.44 — **not** a rating signal | — |
| Pro purchases ($9, Polar) | 0 | 0 | 0 | 0 | **0** (carried; this round has no Polar read path) | 0 |
| `version` / `lastUpdated` | 0.3.1 | 0.3.1 | 0.3.3 | 0.3.3 | **0.3.3 / 2026-12-07T08:38:53.547Z** (17:38 KST) | no new release |

Public item page read at 23:04: installs text **"5 installs"** (title: *unique installations, not
including updates*) — same as the API `install`, so the two sources agree this round. The API
`downloadCount` still wobbles by an edge cache (127 vs 128 within three minutes; on 12-07 it read 83/3
and 97/4 on different edges), which is why the change is written as a range.

### Reading

1. **Rank is settled and the singular title works.** `code screenshot` 2 / `screenshot code` 1 have now
   held through 3.5 days and three separate measurement sessions on v0.3.2/v0.3.3; the 12-07 numbers were
   not churn. The plural (`code screenshots`) stays out of the 100 — the accepted cost of the rename.
2. **The install counter moved for the first time since 12-07**: 3 (12-07 10:30) → 4 (12-09 16:19) →
   **5**. One new unique install in 31.8 h on top of 3–4 more package fetches. Non-zero, but a single
   install is not a trend.
3. **Ten days in, the totals are still tiny**: 128 package fetches, 5 installs, 0 ratings, 0 purchases.
   `downloadCount` over-counts (mirrors, scanners, our own vsix pulls), so the 128 is an upper bound on
   interest, not a user count.
4. **The visibility experiment is answered.** Page 1 row 4 for `code to image` and row 2 for
   `code screenshot` sustained for a week produced 5 installs total and no rating. More copy or more rank
   levers have no measured payoff left to test.

### Recommendation for the 2026-12-23~12-30 decision

- **Wind down rather than invest.** Keep the listing live and free (it costs nothing to keep, and 5 installs
  with 0 complaints is harmless), but stop spending copy/rank time on it and keep Open VSX folded
  (12-04 decision).
- The 12-23~12-30 paid-conversion judgement stays the deciding point; the +1 install does not change the
  expected outcome. If Pro purchases are still 0 then, record the product as *free portfolio piece, no
  further marketing* in the decision log rather than deleting it.
- No public listing change this round — nothing here justifies another metadata upload.

## Not done here

- **Publishing v0.3.1** — done through the publisher portal on 2026-12-03 22:56 KST (see the published
  section above); no PAT was needed.
- **Open VSX** — needs an Eclipse account/token; recommended next if the marketplace re-index does not move.
- Price, trial length and Pro scope are untouched: with 43–45 downloads and 0 purchases, there is still no
  evidence to justify changing them (the same conclusion as the 12-02 audit).
