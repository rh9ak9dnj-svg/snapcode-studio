# Publishing SnapCode Studio

Everything below is a checklist for the account owner. The repository is already
buildable and packageable; these steps only connect it to your accounts.

## 1. Polar (payments and licences)

1. Create the product **SnapCode Studio Pro** — one-time purchase, **$9**.
2. Add a **License Keys** benefit to that product.
   - Turn on **Limit Activations** (3 devices is a sensible default). SnapCode
     only calls `activate` when the benefit has an activation limit.
   - Optional: enable usage limits only if you plan to sell time-limited keys.
3. Copy three values:
   - **Organization ID**: Polar → Settings → Identifiers.
   - **Checkout link**: the product's checkout URL (`https://polar.sh/<you>/<product>`).
   - **Benefit ID** (recommended when you sell more than one licence product):
     the benefit's id in the product's benefits list.
4. Rebuild with them:

   ```bash
   export POLAR_ORGANIZATION_ID="…"
   export POLAR_CHECKOUT_URL="https://polar.sh/…"
   export POLAR_LICENSE_BENEFIT_ID="…"   # optional
   npm run build
   npx @vscode/vsce package
   ```

5. Buy one real licence yourself and activate it in the Extension Development
   Host to confirm the round trip (validate → activate → status → deactivate).

The extension only ever calls Polar's public customer-portal endpoints
(`/v1/customer-portal/license-keys/validate|activate|deactivate`); no access
token is shipped.

## 2. GitHub repository (README images)

`package.json` points at **https://github.com/rh9ak9dnj-svg/snapcode-studio**
(the public repository). If you fork or rename it, change `repository`,
`homepage` and `bugs` in `package.json` to match, then `vsce` will rewrite the
relative README screenshots to raw GitHub URLs. If the repository does not exist
when you publish, the screenshots in the Marketplace listing will be broken.

```bash
git init
git add .
git commit -m "SnapCode Studio 0.1.0"
git remote add origin git@github.com:<you>/snapcode-studio.git
git push -u origin main
```

## 3. Visual Studio Marketplace

1. Create a publisher at <https://marketplace.visualstudio.com/manage>.
   The `publisher` field in `package.json` is **pixelforge-studio** — change it
   to your real publisher id if it differs.
2. Create a Personal Access Token (Marketplace → Manage scope) and sign in:

   ```bash
   npx @vscode/vsce login <publisher-id>
   ```

3. Publish:

   ```bash
   npm test
   npm run build
   npx @vscode/vsce publish
   ```

   For a manual upload, use the `.vsix` produced by `npx @vscode/vsce package`.

## 4. Before every release

- [ ] `npm test` passes (88 tests).
- [ ] `npm run build` has no errors and prints `polar: organization=set`.
- [ ] `npx @vscode/vsce package` succeeds.
- [ ] `CHANGELOG.md` has an entry for the new version and `package.json` version
      is bumped.
- [ ] Trial the three flows in a clean VS Code profile: Quick Copy, Studio
      export (PNG/SVG/PDF), licence activation.

## Notes

- Keep `pricing` set to `"Free"` in `package.json`: the extension itself is free
  to install, and the $9 Pro tier is unlocked by the Polar licence key.
- The Marketplace does not accept a `.vsix` larger than 100 MB; this package is
  ~760 KB.
