# SnapCode Studio — Code Screenshot & Code to Image

**A code card that looks designed — made inside VS Code, never uploaded.**

Select code, press <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>S</kbd>, paste. SnapCode renders your selection with your *actual* theme, font and line breaks, at the exact size the post needs (1080×1350, 1080×1080, 1200×630, 1920×1080) — or all four at once.

[**Get Pro — $9 (one-time)**](https://buy.polar.sh/polar_cl_Ql9QT9p0e8rSuwsZXhlW6M9qVJViijPKFjU6L0CI0f1) · no subscription · 14-day refund · 3 devices · works offline for 14 days

![The SnapCode Studio panel: background presets, frame and size controls, line highlight and a live preview rendered by the extension itself](media/screenshots/studio-panel.png)

## Why pay for this instead of pasting into ray.so or Carbon?

Because the code you want to show is usually the code you are not allowed to paste into a website. SnapCode renders **on your machine**: the only network call the extension ever makes is the licence check. There is no upload, no account, no telemetry — so a private repo, an unreleased endpoint or a customer's snippet can go into a slide without a second thought.

And because a post is not one image. A launch announcement needs a 4:5 feed card, a square, an Open Graph image and a 16:9 slide. SnapCode makes all four from the same look in **one click**, instead of four manual crops.

|  | ray.so / Carbon (web) | CodeSnap-family extensions (free) | SnapCode Studio |
| --- | --- | --- | --- |
| Your code leaves the editor | yes, pasted into a website | no | **no — everything renders locally** |
| Uses your real theme, font and tab width | you re-create the look | partly | **yes, read from the running editor** |
| Exact social sizes | manual crop | manual resize | **1080×1350, 1080×1080, 1200×630, 1920×1080** |
| Every size at once | — | — | **one click, four PNGs** |
| Same look next week / next teammate | — | settings per machine | **named presets + shareable preset JSON** |
| One shortcut → PNG already on the clipboard | no | shutter or save step | **yes** |
| SVG (vector) and PDF | PNG only | some forks: SVG/WebP | **SVG + PDF** |
| Price | free, browser | free | free · Pro $9 once |

The two extensions everyone used to reach for are still dormant — **CodeSnap** (4M+ installs) last shipped in **July 2021**, **Polacode** (1.8M) in **September 2019** — and the maintained free forks (Easy CodeSnap, polacode-2019) are good at the basics: one card, one size. SnapCode is built for the person who ships those cards every week and needs them to match.

## Who it is for

- **Developer advocates and dev-rel teams** — one brand look, every feed size, the same preset shared with everyone who posts.
- **Engineers writing release notes, docs or talks** — a code card that matches the deck, exported as PNG, SVG or PDF, without leaving the editor.
- **Anyone whose code cannot be uploaded** — banks, healthcare, defence, pre-release products: the image is made locally, full stop.

## Features

### Free

- **One-shortcut capture** — <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>S</kbd> (<kbd>Cmd</kbd>+<kbd>Alt</kbd>+<kbd>S</kbd> on macOS) captures the selection or the visible editor area and copies a 1× PNG to the clipboard. <kbd>Ctrl</kbd>+<kbd>C</kbd> and <kbd>Ctrl</kbd>+<kbd>S</kbd> work inside the studio too.
- **Editor-accurate rendering** — background, foreground and syntax colours come from your active colour theme (including themes installed from extensions); font family, font size, line height, tab size, line numbers and exact line breaks are preserved.
- **Studio preview** — open the full studio with <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> or the editor context menu to adjust before exporting.
- **PNG at 1× or 2×**, and a configurable file name pattern.
- **Try every Pro control before you pay** — gradients, frames, sizes, highlight and presets apply to the live preview immediately; only the export is locked.

### Pro — $9 once, no subscription

- **Every size at once** — one click renders the current look at **1080×1350, 1080×1080, 1200×630 and 1920×1080** and writes the four PNGs into a folder you pick. No cropping, no four save dialogs.
- **Exact SNS sizes with balanced layout** — the card is scaled as a whole to sit large and centred in the frame instead of floating in empty margin, plus 16:9, 4:5 and 1:1 ratios that fit the content.
- **Brand presets, shared** — save a look under a name, apply it in one click, and **copy it as JSON** to paste to a teammate (or into your team README) so every card matches.
- **SVG vector export** and **PDF** for print or slides.
- **High-resolution PNG**: 3× and 4× in addition to the free 1× and 2×.
- **16 curated gradient backgrounds** — Aurora, Sunset, Ocean, Grape, Forest, Ember, Ice, Coffee, Cherry, Sky, Mint, Lavender, Slate, Candy, Deep Space, Mango.
- **Window styles**: macOS traffic lights, Windows title bar, minimal, or none — with an editable or hidden window title.
- **Line highlight / focus mode** — click line numbers (or type `5, 9-12`) to spotlight a few lines and push the rest back.
- **Transparent background** (real alpha in PNG and SVG) and **any hex background colour** with a colour picker.
- **Custom watermark** — your handle or brand, in any corner.

Licences are handled by [Polar](https://polar.sh) with a license key. Activate, deactivate and inspect the licence from the command palette at any time; an activated licence keeps working offline for 14 days.

## Screenshots

| | |
| --- | --- |
| ![Bright gradient, macOS frame, large card](media/screenshots/studio-hero.png) | ![Exact social sizes](media/screenshots/studio-sizes.png) |
| ![16 gradient backgrounds, six shown](media/screenshots/studio-gradients.png) | ![Transparent and custom-colour backgrounds](media/screenshots/studio-transparent.png) |

The code in every image above is a real snapshot from the extension's own render pipeline with a real VS Code theme; the studio chrome is drawn from the actual panel.

## Getting started

1. Select some code — or nothing, to capture the visible area.
2. Press <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>S</kbd> (<kbd>Cmd</kbd>+<kbd>Alt</kbd>+<kbd>S</kbd> on macOS).
3. The studio opens with your selection already rendered and copied to the clipboard. Paste anywhere.
4. Posting to several places? Set the look once, then **All sizes** writes every feed size in one go (Pro).

Prefer a right-click? **SnapCode: Quick Copy to Clipboard** and **SnapCode: Open Studio** are both in the editor context menu and the command palette.

## Commands

| Command | What it does | Default shortcut |
| --- | --- | --- |
| `SnapCode: Quick Copy to Clipboard` | Capture and copy a PNG | <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>S</kbd> / <kbd>Cmd</kbd>+<kbd>Alt</kbd>+<kbd>S</kbd> |
| `SnapCode: Open Studio` | Open the preview without copying | <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> |
| `SnapCode: Activate Pro License` | Validate and activate a Polar license key | — |
| `SnapCode: Deactivate Pro License` | Release this device and return to Free | — |
| `SnapCode: License Status` | Show the current licence and last check | — |
| `SnapCode: Buy Pro License` | Open the checkout page | — |

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| `snapcodeStudio.fontFamily` | `""` | Empty uses `editor.fontFamily`. |
| `snapcodeStudio.fontSize` | `0` | `0` uses `editor.fontSize`. |
| `snapcodeStudio.tabSize` | `0` | `0` uses the tab size of the current file. |
| `snapcodeStudio.padding` | `40` | Inner padding around the code. |
| `snapcodeStudio.margin` | `48` | Outer margin (gradient area) around the window. |
| `snapcodeStudio.showLineNumbers` | `true` | Show real line numbers. |
| `snapcodeStudio.trimSelection` | `true` | Remove the common indentation of the selected block. |
| `snapcodeStudio.defaultBackground` | `editor` | Background preset id (Pro presets need a licence). |
| `snapcodeStudio.defaultFrame` | `basic` | `basic`, `macos`, `windows`, `minimal`, `none`. |
| `snapcodeStudio.defaultRatio` | `auto` | `auto`, `16:9`, `4:5`, `1:1`, `1080x1350`, `1080x1080`, `1200x630`, `1920x1080`. |
| `snapcodeStudio.watermark` | `""` | Default watermark text (Pro). |
| `snapcodeStudio.watermarkPosition` | `bottom-right` | Watermark corner (Pro). |
| `snapcodeStudio.saveDirectory` | `""` | Empty uses the first workspace folder, then your home folder. Also the starting folder for **All sizes**. |
| `snapcodeStudio.fileNamePattern` | `snapcode-{yyyy}{MM}{dd}-{HH}{mm}{ss}` | Tokens: `{yyyy} {MM} {dd} {HH} {mm} {ss} {name} {lang}`. |

## How the colours stay accurate

SnapCode reads the active colour theme (`workbench.colorTheme`), resolves its JSON file — including `include` chains from built-in themes — and maps TextMate-style scopes produced by its tokenizer onto the theme's `tokenColors`. The webview then overrides editor colours with VS Code's own `--vscode-*` custom properties, so the background, foreground and line-number colours are exactly those of the running window. If a theme cannot be read, a Dark+/Light+ compatible palette is used instead of a broken image.

The layout is computed from real text metrics measured in the webview, and the same SVG is used for the preview, the PNG, the SVG export and every size of a batch — so what you export is exactly what the preview showed. Exact social sizes go through the same pipeline: the card is scaled as a whole (font, padding, frame, watermark) so nothing is stretched.

## Pro licences (Polar)

- **Buy:** run **SnapCode: Buy Pro License** (or press *Get Pro* in the studio) to open the Polar checkout. The price is a one-time **$9**.
- **Activate:** run **SnapCode: Activate Pro License** and paste the key from your Polar receipt. The key is validated through Polar's public customer-portal endpoint, then stored in VS Code's **SecretStorage** — never in settings or logs.
- **Devices:** the Pro benefit allows **3 devices** per key. SnapCode registers this device with a readable label (`hostname · VS Code`) and keeps the activation id, so you can release it with **SnapCode: Deactivate Pro License**. If a device activation is released on Polar's side, the next check quietly re-registers instead of rejecting a valid key.
- **Offline:** a successful check is trusted for 24 hours; if Polar cannot be reached, Pro keeps working for up to **14 days** from the last successful check. A key that Polar reports as revoked, disabled or expired turns Pro off immediately.

No account, e-mail or telemetry is sent anywhere. The only network calls the extension makes are the licence checks described above, and they contain your license key and Polar's organization id.

## FAQ

**Do I need an account or a subscription?**
No account, no subscription. Pro is a one-time $9 purchase; the key in your Polar receipt is all you need.

**Why not just use ray.so, Carbon or Excalidraw?**
They are free and fine for a public snippet. They cannot use your editor's theme, and they need your code pasted into a website. If the snippet is private, pre-release or under NDA, that is usually where the conversation ends.

**What exactly do I get for $9?**
Everything in the Pro list: every feed size at once, exact-size layouts, shareable brand presets, gradients, window frames, line highlight, transparent/custom backgrounds, watermark, SVG and PDF export, and 3×/4× PNG. Free stays free for 1×/2× PNG, the studio, and the theme-accurate renderer.

**Can I try Pro before paying?**
Yes — every Pro control is live in the preview. The export stays locked until a key is activated, and on the next start the free plan opens with free defaults.

**How many machines can I use?**
3 devices per key, and you can move the licence between them with *Activate* / *Deactivate*. A released device is freed on Polar immediately.

**Can I give a teammate my look?**
Yes. **Copy preset** puts the current look (background, frame, size, title visibility, watermark) on the clipboard as JSON; **Import** applies it. Typography, padding and line numbers stay each person's own, so a shared preset never shrinks someone else's code.

**Is my code sent anywhere?**
No. Rendering happens locally in the webview; the extension only talks to Polar, and only for the licence check.

**Offline use?**
A licence keeps working offline for 14 days after the last successful check; the check itself runs in the background and never blocks the studio.

**Refunds?**
If Pro isn't right for you, ask for a refund within **14 days** of purchase with your Polar receipt (or open an issue) and it will be refunded in full.

**Something is broken?**
Open an issue: <https://github.com/rh9ak9dnj-svg/snapcode-studio/issues> — please include your VS Code version, OS, and what you expected.

If SnapCode saves you time, a one-line review on the Marketplace genuinely helps other developers find it.

## Building from source

```bash
npm install
npm test             # 147 tests: normalisation, tokenizer, themes, layout, SVG, Polar parsing,
                     # size set and preset sharing, plus host-activation, licence-recovery and
                     # webview DOM tests against the real bundles
npm run build        # esbuild bundles: dist/extension.js, media/studio.js and media/pdf.js
npm run package      # build + npx @vscode/vsce package → snapcode-studio-<version>.vsix
```

Press <kbd>F5</kbd> in VS Code to launch an Extension Development Host.

### Connecting your own Polar account

The checkout URL and organization id are compiled in from environment variables, so a build is only a rebuild away from real payments:

```bash
export POLAR_ORGANIZATION_ID="<organization id from Polar → Settings → Identifiers>"
export POLAR_CHECKOUT_URL="https://polar.sh/<you>/<product>"
export POLAR_LICENSE_BENEFIT_ID="<optional benefit id, if you sell more than one licence product>"
npm run build
```

`.env` (git-ignored, see `.env.example`) is read by the build as well, so `npm run build` and `npx @vscode/vsce package` both pick the values up without exporting them — `vsce` runs `vscode:prepublish` in a fresh shell, which used to be a silent trap. Real environment variables win over the file.

Without `POLAR_ORGANIZATION_ID` the extension still runs fully on the Free plan; Pro activation reports that the build is not connected to a licence yet, and the marketplace checkout button stays disabled instead of pretending to work.

`npm run screenshots` regenerates `icon.png` and every marketplace image by running the real render pipeline (`SNAPCODE_ASSET_DEBUG=1` also keeps the composed SVG next to each PNG).

## Known limitations

- Quick Copy opens and focuses the studio for a moment, because VS Code's clipboard can only receive an image from a webview. The image is copied automatically — there is no shutter to press, and you can keep tweaking in the studio that is already open.
- The rendered font is the one installed on your machine; a font you only configured but never installed cannot be drawn.
- SVG export is true vector text and does not embed the font: it renders with the reader's own copy of that family (or its fallback). Use PNG or PDF when the exact glyphs matter.
- PDF export embeds a 2–3× raster of the snapshot, which keeps text crisp at print size. The PDF library is downloaded from the extension itself the first time you use it, so it never slows down opening the studio.
- **All sizes** writes four PNGs at 1× of each exact size (1080×1350 is already a full-resolution file). Very long lines are not wrapped — that would change your code — so the card scales down to fit an exact size.
- The window title only appears with the macOS or Windows frame; the fields are disabled with the other frames.

## Licence

MIT. See [LICENSE](LICENSE).
