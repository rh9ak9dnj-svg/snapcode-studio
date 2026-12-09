# Publishing SnapCode Studio

Everything below is a checklist for the account owner. The repository is already
buildable and packageable; these steps only connect it to your accounts.

## 1. Polar (payments and licences)

1. Create the product **SnapCode Studio Pro** — one-time purchase, **$9**.
2. Add a **License Keys** benefit to that product.
   - Turn on **Limit Activations** and set it to **3 devices**. SnapCode only
     calls `activate` when the benefit has an activation limit, and the README,
     the FAQ and the studio all promise three devices.
   - Optional: enable usage limits only if you plan to sell time-limited keys.
3. Copy three values:
   - **Organization ID**: Polar → Settings → Identifiers.
   - **Checkout link**: the product's checkout URL (`https://polar.sh/<you>/<product>`).
   - **Benefit ID** (recommended when you sell more than one licence product):
     the benefit's id in the product's benefits list.
4. Put them in `.env` (git-ignored) or export them. `esbuild.mjs` reads `.env`
   itself, so `npx @vscode/vsce package` embeds them even though `vsce` runs
   `vscode:prepublish` in a fresh shell. Rebuild with them:

   ```bash
   export POLAR_ORGANIZATION_ID="…"
   export POLAR_CHECKOUT_URL="…"
   export POLAR_LICENSE_BENEFIT_ID="…"   # optional
   npm run build
   npx @vscode/vsce package
   ```

5. Buy one real licence yourself and activate it in the Extension Development
   Host to confirm the round trip (validate → activate → status → deactivate).
   Then release that device from the Polar dashboard and confirm the studio
   recovers: the next check clears the stale activation id, revalidates the key
   and reserves a new device instead of reporting the key as invalid.

The extension only ever calls Polar's public customer-portal endpoints
(`/v1/customer-portal/license-keys/validate|activate|deactivate`); no access
token is shipped. A dead network never blocks the studio: the check times out
after 4.5 s, the cached licence is used to paint, and the result only turns Pro
off when Polar explicitly says the key is invalid or the 14-day offline grace
has run out.

## 2. GitHub repository (README images)

`package.json` points at **https://github.com/rh9ak9dnj-svg/snapcode-studio**
(the public repository). If you fork or rename it, change `repository`,
`homepage` and `bugs` in `package.json` to match, then `vsce` will rewrite the
relative README screenshots to raw GitHub URLs. If the repository does not exist
when you publish, the screenshots in the Marketplace listing will be broken.

```bash
git init
git add .
git commit -m "SnapCode Studio 0.3.0"
git remote add origin git@github.com:<you>/snapcode-studio.git
git push -u origin main
```

## 3. Visual Studio Marketplace

1. Create a publisher at <https://marketplace.visualstudio.com/manage>.
   The `publisher` field in `package.json` is **pixelforge-studio** — change it
   to your real publisher id if it differs.
2. **Publishing credential — PATs stopped working on 2026-12-01.** The official page
   (`code.visualstudio.com/api/working-with-extensions/publishing-extension`) says:
   *"On December 1, 2026, global Personal Access Tokens (PATs) in Azure DevOps are retired.
   To keep publishing extensions, use secure automated publishing with federated identity
   instead of PATs."* Every version up to v0.3.3 (2026-12-07) went out with
   `npx @vscode/vsce login` + a PAT, so **v0.3.4 must not use that path**. Two ways that work:

   **(a) GitHub Actions + Trusted Publishing (recommended, no stored secret).**
   `.github/workflows/publish.yml` is ready in this repository. One-time setup on the
   Marketplace side (publisher owner login): `manage` → publisher `pixelforge-studio` →
   **Trusted Publishing** → **Create** → policy name `Release workflow`, repository owner
   `rh9ak9dnj-svg`, repository `snapcode-studio`, workflow `publish.yml`, environment empty.
   Then add the three Polar values as repository secrets (`POLAR_ORGANIZATION_ID`,
   `POLAR_CHECKOUT_URL`, `POLAR_LICENSE_BENEFIT_ID`) so the bundle keeps unlocking Pro.
   Run it from Actions → *Publish (vsce)* → *Run workflow* (leave `dry_run` on for a
   package-only run). The workflow tests, builds, checks that `polar: organization=set` is in
   the build log, packages, and only then publishes with `vsce publish --oidc`.

   **(b) Manual upload on the manage page.** Build the `.vsix` here (`npx @vscode/vsce package`)
   and upload it in the Marketplace management UI, which authenticates with the browser session
   instead of a PAT. Use this if the Trusted Publishing policy cannot be created right away.

   Installing a `.vsix` by hand (`code --install-extension snapcode-studio-0.3.3.vsix`) still
   works and needs no credential.
3. Publish (either path above). For a local run without CI:

   ```bash
   npm test
   npm run build
   npx @vscode/vsce package     # produces the .vsix you upload
   ```

   A publish of any kind is an external release — 대표님 approval first.

## 4. Before every release

- [ ] `npm test` passes (147 tests).
- [ ] `npm run check:claims` passes — it runs the suite and compares every number the item page shows (test count, `.vsix` name, price, sizes, screenshots, keywords) against the build. Use `-- --fast` only when the suite ran a moment ago.
- [ ] Credential is the OIDC workflow or the manage-page upload — **not a PAT** (retired 2026-12-01).
- [ ] `npx tsc --noEmit` is clean.
- [ ] `npm run build` has no errors and prints `polar: organization=set`.
- [ ] `npx @vscode/vsce package` succeeds and contains `dist/extension.js`,
      `media/studio.js`, `media/pdf.js`, `media/studio.css` and the screenshots.
- [ ] `CHANGELOG.md` has an entry for the new version and `package.json` version
      is bumped.
- [ ] `npm run screenshots` was run after visual changes, and every image in
      `media/screenshots` was opened and checked for clipping.
- [ ] The README screenshots were **pushed to GitHub before publishing**: `vsce`
      rewrites the relative image paths to `raw.githubusercontent.com` at `HEAD`,
      so a new screenshot only appears in the listing after the push.
- [ ] Trial the five flows in a clean VS Code profile: Quick Copy (clipboard
      really gets an image), Studio export (PNG/SVG/PDF), **All sizes** into a
      chosen folder, brand preset copy/import between two windows, and licence
      activation and deactivation.
- [ ] The five FAQ promises still match the build: $9 one-time, 14-day refund,
      3 devices, 14-day offline grace, no telemetry.

## Notes

- Keep `pricing` set to `"Free"` in `package.json`: the extension itself is free
  to install, and the $9 Pro tier is unlocked by the Polar licence key.
- The Marketplace does not accept a `.vsix` larger than 100 MB; this package is
  ~1.1 MB (the 800 KB PDF library is a separate file inside it, not part of the
  initial webview bundle).
- `SNAPCODE_ASSET_DEBUG=1 npm run screenshots` keeps the composed SVG next to
  each PNG, which makes a layout problem in a screenshot easy to inspect.
