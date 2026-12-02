/**
 * A single, low-pressure review prompt after the extension has proved useful.
 *
 * Marketplace ratings are the main discovery signal for a small extension, but
 * asking on install is noise. The prompt therefore waits for five successful
 * exports, is shown once per install, and is dismissed with one click.
 */

import * as vscode from 'vscode';

const COUNT_KEY = 'snapcode.exportCount';
const PROMPTED_KEY = 'snapcode.reviewAsked';

/** Exports before the prompt: enough to know the tool stuck without nagging. */
const REVIEW_AT = 5;

export const REVIEW_URL =
  'https://marketplace.visualstudio.com/items?itemName=pixelforge-studio.snapcode-studio&ssr=false#review-details';

export async function noteSuccessfulExport(context: vscode.ExtensionContext): Promise<void> {
  try {
    const count = (context.globalState.get<number>(COUNT_KEY) ?? 0) + 1;
    await context.globalState.update(COUNT_KEY, count);
    if (count < REVIEW_AT) return;
    if (context.globalState.get<boolean>(PROMPTED_KEY) === true) return;
    await context.globalState.update(PROMPTED_KEY, true);
    const choice = await vscode.window.showInformationMessage(
      `That is ${count} SnapCode cards. If it is saving you time, a one-line review helps other developers find it.`,
      'Write a review',
      'Not now',
    );
    if (choice === 'Write a review') {
      await vscode.env.openExternal(vscode.Uri.parse(REVIEW_URL));
    }
  } catch {
    // A thank-you prompt must never get in the way of an export.
  }
}
