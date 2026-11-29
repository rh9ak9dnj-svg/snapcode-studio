# SnapCode Studio

**Beautiful code screenshots in one shortcut — straight to your clipboard.**

SnapCode Studio turns the code you selected into a polished, share-ready image using your *actual* editor theme: real colours, real font, real tab width, real line breaks. No shutter button, no save dialog if you don't want one.

![SnapCode Studio — macOS frame, aurora gradient, watermark](media/screenshots/studio-aurora-macos.png)

## Why another code screenshot tool?

The two extensions everyone used for this — CodeSnap (4M+ installs) and Polacode (1.8M installs) — have not been updated since 2021 and 2019. The recurring complaints are still the same:

| Complaint | SnapCode Studio |
| --- | --- |
| Copying takes a shutter click plus a save dialog | <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>S</kbd> captures the selection **and copies a PNG** in one step |
| Fonts and indentation don't match the editor | Renders with your editor font, size, line height, tab size and line numbers; tabs are expanded on real tab stops and the block is dedented |
| PNG only | PNG (1×–4×), **SVG** vector export and print-ready **PDF** |
| Few styling options | 16 curated gradients, macOS / Windows / Minimal / No-frame window styles, 16:9 / 4:5 / 1:1 ratios, custom watermark |

## Features

### Free

- **One-shortcut capture** — <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>S</kbd> (<kbd>Cmd</kbd>+<kbd>Alt</kbd>+<kbd>S</kbd> on macOS) captures the selection or the visible editor area and copies a PNG to the clipboard.
- **Editor-accurate rendering** — background, foreground and syntax colours come from your active colour theme (including themes installed from extensions); font family, font size, line height, tab size, line numbers and exact line breaks are preserved.
- **Studio preview** — open the full studio with <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> or the editor context menu to adjust before exporting.
- **Clipboard + file export** — copy a PNG or save it wherever you like, with a configurable file name pattern.

### Pro — $9 once, no subscription

- **SVG vector export** and **PDF** for print or slides.
- **High-resolution PNG**: 2×, 3×, 4×.
- **16 curated gradient backgrounds** — Aurora, Sunset, Ocean, Grape, Forest, Ember, Ice, Coffee, Cherry, Sky, Mint, Lavender, Slate, Candy, Deep Space, Mango.
- **Window styles**: macOS traffic lights, Windows title bar, minimal, or none.
- **Aspect ratios**: 16:9, 4:5 and 1:1, with the window automatically centred.
- **Custom watermark** — your handle or brand, in any corner.

Licences are handled by [Polar](https://polar.sh) with a license key. Activate, deactivate and inspect the licence from the command palette at any time; an activated licence keeps working offline for 14 days.

## Screenshots

| Editor theme, minimal card | Gradient + macOS frame |
| --- | --- |
| ![Editor background](media/screenshots/studio-editor.png) | ![Aurora gradient with macOS frame](media/screenshots/studio-aurora-macos.png) |

![Sunset gradient with Windows frame and 4:5 ratio](media/screenshots/studio-sunset-windows.png)

## Getting started

1. Select some code — or nothing, to capture the visible area.
2. Press <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>S</kbd> (<kbd>Cmd</kbd>+<kbd>Alt</kbd>+<kbd>S</kbd> on macOS).
3. The studio opens with your selection already rendered and copied to the clipboard. Paste anywhere.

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
| `snapcodeStudio.defaultRatio` | `auto` | `auto`, `16:9`, `4:5`, `1:1`. |
| `snapcodeStudio.watermark` | `""` | Default watermark text (Pro). |
| `snapcodeStudio.watermarkPosition` | `bottom-right` | Watermark corner (Pro). |
| `snapcodeStudio.saveDirectory` | `""` | Empty uses the first workspace folder, then your home folder. |
| `snapcodeStudio.fileNamePattern` | `snapcode-{yyyy}{MM}{dd}-{HH}{mm}{ss}` | Tokens: `{yyyy} {MM} {dd} {HH} {mm} {ss} {name} {lang}`. |

## How the colours stay accurate

SnapCode reads the active colour theme (`workbench.colorTheme`), resolves its JSON file — including `include` chains from built-in themes — and maps TextMate-style scopes produced by its tokenizer onto the theme's `tokenColors`. The webview then overrides editor colours with VS Code's own `--vscode-*` custom properties, so the background, foreground and line-number colours are exactly those of the running window. If a theme cannot be read, a Dark+/Light+ compatible palette is used instead of a broken image.

The layout is computed from real text metrics measured in the webview, and the same SVG is used for the preview, the PNG and the SVG export — so the exported file is pixel-identical to the preview.

## Pro licences (Polar)

- **Buy:** run **SnapCode: Buy Pro License** (or press *Get Pro* in the studio) to open the Polar checkout. The price is a one-time **$9**.
- **Activate:** run **SnapCode: Activate Pro License** and paste the key from your Polar receipt. The key is validated through Polar's public customer-portal endpoint, then stored in VS Code's **SecretStorage** — never in settings or logs.
- **Devices:** when the product has an activation limit, SnapCode registers this device with a readable label (`hostname · VS Code`) and keeps the activation id, so you can release it with **SnapCode: Deactivate Pro License**.
- **Offline:** a successful check is trusted for 24 hours; if Polar cannot be reached, Pro keeps working for up to 14 days from the last successful check. A key that Polar reports as revoked, disabled or expired turns Pro off immediately.

No account, e-mail or telemetry is sent anywhere. The only network call the extension makes is the licence check you trigger, and it contains your license key and Polar's organization id.

## Building from source

```bash
npm install
npm test             # 94 tests: normalisation, tokenizer, themes, layout, SVG, Polar parsing,
                     # plus host-activation and webview DOM smoke tests against the real bundles
npm run build        # esbuild bundles: dist/extension.js + media/studio.js
npm run package      # build + npx @vscode/vsce package → snapcode-studio-0.1.0.vsix
```

Press <kbd>F5</kbd> in VS Code to launch an Extension Development Host.

### Connecting your own Polar account

The checkout URL and organization id are compiled in from environment variables, so a build is only a `rebuild` away from real payments:

```bash
export POLAR_ORGANIZATION_ID="<organization id from Polar → Settings → Identifiers>"
export POLAR_CHECKOUT_URL="https://polar.sh/<you>/<product>"
export POLAR_LICENSE_BENEFIT_ID="<optional benefit id, if you sell more than one licence product>"
npm run build
```

Without `POLAR_ORGANIZATION_ID` the extension still runs fully on the Free plan; Pro activation reports that the build is not connected to a licence yet, and the marketplace checkout button stays disabled instead of pretending to work.

`npm run screenshots` regenerates `icon.png` and the README images by running the real render pipeline.

## Known limitations

- Quick Copy opens and focuses the studio for a moment, because VS Code's clipboard can only receive an image from a webview. The image is copied automatically — there is no shutter to press, and you can keep tweaking in the studio that is already open.
- The rendered font is the one installed on your machine; a font you only configured but never installed cannot be drawn.
- Very long lines are not wrapped (that would change your code); the image simply gets wider.
- PDF export embeds a 2× raster of the snapshot, which keeps text crisp at print size, while SVG export is fully vector.

## Licence

MIT. See [LICENSE](LICENSE).
