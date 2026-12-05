import * as vscode from 'vscode';

import { checkoutUrl, isLicensingReady, PRODUCT } from './config';
import { LicenseManager } from './licensing/LicenseManager';
import { maskLicenseKey } from './licensing/polar';
import { StudioPanel } from './StudioPanel';
import { captureFromEditor } from './vscode/editorSnapshot';
import { invalidateThemeCache } from './vscode/themeResolver';

let statusItem: vscode.StatusBarItem | undefined;

const ONBOARDED_KEY = 'snapcode.welcomeShown';

/**
 * One-time welcome: the shortcut people miss, plus a button straight into the
 * studio. Shown once per install, remembered in globalState.
 */
async function welcomeOnce(context: vscode.ExtensionContext): Promise<void> {
  if (context.globalState.get<boolean>(ONBOARDED_KEY) === true) {
    return;
  }
  await context.globalState.update(ONBOARDED_KEY, true);
  const choice = await vscode.window.showInformationMessage(
    'SnapCode Studio is ready — select code and press Ctrl+Alt+S (Cmd+Alt+S) to copy a screenshot. Ctrl+Alt+Shift+S opens the studio.',
    'Open Studio',
    `Get Pro — ${PRODUCT.priceLabel}`,
  );
  if (choice === 'Open Studio') {
    await vscode.commands.executeCommand('snapcode.openStudio');
  } else if (choice === `Get Pro — ${PRODUCT.priceLabel}`) {
    await vscode.commands.executeCommand('snapcode.buyPro');
  }
}

export function activate(context: vscode.ExtensionContext): void {
  const licenses = new LicenseManager(context);
  statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 90);
  statusItem.command = 'snapcode.licenseStatus';
  context.subscriptions.push(statusItem);

  const refreshStatus = async (): Promise<void> => {
    const state = await licenses.peek();
    if (state.pro) {
      statusItem!.text = '$(sparkle) SnapCode Pro';
      statusItem!.tooltip = 'SnapCode Studio Pro is active — click for license details';
      statusItem!.show();
    } else {
      statusItem!.hide();
    }
  };

  const openStudio = async (autoCopy: boolean): Promise<void> => {
    const capture = captureFromEditor();
    if (!capture) return;
    await StudioPanel.show(context, licenses, capture, { autoCopy });
    await refreshStatus();
  };

  const promptForLicense = async (): Promise<void> => {
    if (!isLicensingReady()) {
      const choice = await vscode.window.showWarningMessage(
        'This build of SnapCode Studio is not connected to a Polar license yet, so Pro activation is unavailable.',
        'Learn more',
      );
      if (choice) {
        void vscode.env.openExternal(vscode.Uri.parse('https://polar.sh/docs/features/benefits/license-keys'));
      }
      return;
    }
    const key = await vscode.window.showInputBox({
      title: `${PRODUCT.name} — Activate Pro`,
      prompt: 'Paste the license key from your Polar purchase email.',
      placeHolder: 'XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX',
      ignoreFocusOut: true,
      validateInput: (value) =>
        value.trim().length < 6 ? 'That looks too short for a license key.' : undefined,
    });
    if (!key) return;

    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'Checking your SnapCode Studio license…' },
      async () => {
        const result = await licenses.activate(key);
        if (result.ok) {
          void vscode.window.showInformationMessage(
            `SnapCode Studio Pro activated${result.state?.email ? ` for ${result.state.email}` : ''}. Gradients, frames, watermark, every size at once, SVG, PDF and 3×–4× PNG are unlocked.`,
          );
          await StudioPanel.refreshPlan();
        } else if (!result.cancelled) {
          const choice = await vscode.window.showErrorMessage(
            result.message ?? 'Could not activate this license key.',
            'Buy Pro',
            'Try again',
          );
          if (choice === 'Buy Pro') {
            await vscode.commands.executeCommand('snapcode.buyPro');
          } else if (choice === 'Try again') {
            await promptForLicense();
          }
        }
      },
    );
    await refreshStatus();
  };

  context.subscriptions.push(
    vscode.commands.registerCommand('snapcode.openStudio', () => openStudio(false)),
    vscode.commands.registerCommand('snapcode.quickCopy', () => openStudio(true)),
    vscode.commands.registerCommand('snapcode.activateLicense', promptForLicense),
    vscode.commands.registerCommand('snapcode.buyPro', async () => {
      const url = checkoutUrl();
      if (!url) {
        void vscode.window.showInformationMessage(
          'This build has no checkout link configured yet. Set POLAR_CHECKOUT_URL and rebuild, or use "SnapCode: Activate Pro License" with an existing key.',
        );
        return;
      }
      await vscode.env.openExternal(vscode.Uri.parse(url));
    }),
    vscode.commands.registerCommand('snapcode.licenseStatus', async () => {
      const description = `${await licenses.describe()}\nSupport: ${PRODUCT.supportEmail}`;
      const state = await licenses.peek();
      const actions = state.pro ? ['Deactivate on this device'] : ['Activate license key', 'Buy Pro'];
      const choice = await vscode.window.showInformationMessage(description, { modal: true }, ...actions);
      if (choice === 'Activate license key') {
        await vscode.commands.executeCommand('snapcode.activateLicense');
      } else if (choice === 'Buy Pro') {
        await vscode.commands.executeCommand('snapcode.buyPro');
      } else if (choice === 'Deactivate on this device') {
        await vscode.commands.executeCommand('snapcode.deactivateLicense');
      }
    }),
    vscode.commands.registerCommand('snapcode.deactivateLicense', async () => {
      const key = await context.secrets.get('snapcode.license.key');
      if (!key) {
        void vscode.window.showInformationMessage('SnapCode Studio is already on the Free plan.');
        return;
      }
      const answer = await vscode.window.showWarningMessage(
        `Deactivate SnapCode Studio Pro on this device (${maskLicenseKey(key)})? You can activate the same key again later.`,
        { modal: true },
        'Deactivate',
      );
      if (answer !== 'Deactivate') return;
      const result = await licenses.deactivate();
      await StudioPanel.refreshPlan();
      await refreshStatus();
      if (result.message) {
        void vscode.window.showWarningMessage(result.message);
      } else {
        void vscode.window.showInformationMessage('SnapCode Studio Pro was deactivated on this device.');
      }
    }),
  );

  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (
        event.affectsConfiguration('workbench.colorTheme') ||
        event.affectsConfiguration('editor.fontFamily') ||
        event.affectsConfiguration('editor.fontSize')
      ) {
        invalidateThemeCache();
      }
    }),
  );

  void refreshStatus();
  void welcomeOnce(context);
}

export function deactivate(): void {
  statusItem?.dispose();
  statusItem = undefined;
}
