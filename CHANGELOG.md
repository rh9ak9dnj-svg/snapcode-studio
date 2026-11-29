# Changelog

All notable changes to SnapCode Studio are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project adheres to [Semantic Versioning](https://semver.org/).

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
- Build tooling: esbuild bundles, TypeScript type checking, 94 automated tests (normalisation, tokenizer, theme resolution, layout geometry, SVG output, Polar response parsing, presets, plus host-activation and webview DOM smoke tests against the real esbuild bundles) and `vsce` packaging.

### Security

- No telemetry. The only network request is the licence check that the user triggers, sent to Polar's public API with the licence key and organization id.
