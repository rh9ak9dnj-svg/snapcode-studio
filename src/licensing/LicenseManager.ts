import * as os from 'node:os';
import * as vscode from 'vscode';

import {
  isLicensingReady,
  LICENSE_GRACE_DAYS,
  LICENSE_RECHECK_HOURS,
  POLAR_CONFIG,
} from '../config';
import {
  buildActivateRequest,
  buildDeactivateRequest,
  buildValidateRequest,
  HttpRequest,
  maskLicenseKey,
  normalizeLicenseKey,
  parseActivateResponse,
  parseDeactivateResponse,
  parseValidateResponse,
  ValidationOutcome,
} from '../licensing/polar';

const SECRET_KEY = 'snapcode.license.key';
const STATE_KEY = 'snapcode.license.state';

/**
 * A licence check runs in the background of the studio, so it must never be
 * allowed to hang: 4.5 s is enough for a healthy Polar response and short
 * enough that a dead network does not keep the UI in a "checking" state.
 */
const VALIDATE_TIMEOUT_MS = 4500;

function deviceLabel(): string {
  return `${os.hostname()} · VS Code`;
}

interface StoredState {
  activationId?: string;
  email?: string;
  name?: string;
  activatedAt?: number;
  lastValidatedAt?: number;
  invalidReason?: string;
}

export interface LicenseState {
  pro: boolean;
  configured: boolean;
  keyMasked?: string;
  activationId?: string;
  email?: string;
  name?: string;
  activatedAt?: number;
  lastValidatedAt?: number;
  /** Why Pro is currently off (invalid key, not configured, offline…). */
  reason?: string;
  /** Pro is on from the offline grace window; a background check is due. */
  stale?: boolean;
  /** A previous validation succeeded and offline grace still applies. */
  offlineGrace?: boolean;
}

export interface ActivationResult {
  ok: boolean;
  cancelled?: boolean;
  message?: string;
  state?: LicenseState;
}

interface HttpResponse {
  status: number;
  body: unknown;
}

async function postJson(request: HttpRequest, timeoutMs = 15000): Promise<HttpResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(request.url, {
      method: request.method,
      headers: request.headers,
      body: request.body,
      signal: controller.signal,
    });
    const text = await response.text();
    let body: unknown = undefined;
    if (text.length > 0) {
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
    }
    return { status: response.status, body };
  } finally {
    clearTimeout(timer);
  }
}

function effectiveConfig() {
  const override = vscode.workspace
    .getConfiguration('snapcodeStudio')
    .get<string>('licenseApiBase', '')
    .trim();
  return override ? { ...POLAR_CONFIG, apiBase: override } : POLAR_CONFIG;
}

export class LicenseManager {
  constructor(private readonly context: vscode.ExtensionContext) {}

  private async readKey(): Promise<string | undefined> {
    const key = await this.context.secrets.get(SECRET_KEY);
    return key && key.trim().length > 0 ? key : undefined;
  }

  private stored(): StoredState {
    return this.context.globalState.get<StoredState>(STATE_KEY) ?? {};
  }

  private async writeStored(patch: Partial<StoredState>): Promise<void> {
    await this.context.globalState.update(STATE_KEY, { ...this.stored(), ...patch });
  }

  /** Fast, network-free snapshot for the studio UI. */
  async peek(): Promise<LicenseState> {
    const key = await this.readKey();
    const stored = this.stored();
    const configured = isLicensingReady();
    if (!key) {
      return { pro: false, configured };
    }
    const recentlyValidated =
      stored.lastValidatedAt !== undefined &&
      Date.now() - stored.lastValidatedAt < LICENSE_RECHECK_HOURS * 3600_000;
    // A paid key keeps working offline for the full grace window, even if the
    // 24 h re-check has not run yet (no network, editor just started). Without
    // this a paying customer briefly saw the Free plan and a locked export.
    const lastOk = stored.lastValidatedAt ?? stored.activatedAt ?? 0;
    const withinGrace = lastOk > 0 && Date.now() - lastOk < LICENSE_GRACE_DAYS * 24 * 3600_000;
    const pro = configured && !stored.invalidReason && (recentlyValidated || withinGrace);
    return {
      pro,
      configured,
      keyMasked: maskLicenseKey(key),
      activationId: stored.activationId,
      email: stored.email,
      name: stored.name,
      activatedAt: stored.activatedAt,
      lastValidatedAt: stored.lastValidatedAt,
      stale: pro && !recentlyValidated,
      reason: pro ? undefined : stored.invalidReason,
    };
  }

  /** Validate with Polar when the cached result is stale (or when forced). */
  async refresh(force = false): Promise<LicenseState> {
    const key = await this.readKey();
    const stored = this.stored();
    const configured = isLicensingReady();
    if (!key) {
      return { pro: false, configured };
    }
    const base: LicenseState = {
      pro: false,
      configured,
      keyMasked: maskLicenseKey(key),
      activationId: stored.activationId,
      email: stored.email,
      name: stored.name,
      activatedAt: stored.activatedAt,
      lastValidatedAt: stored.lastValidatedAt,
    };
    if (!configured) {
      return {
        ...base,
        reason:
          'This build of SnapCode Studio is not connected to a Polar license yet (no organization id).',
      };
    }
    const age = Date.now() - (stored.lastValidatedAt ?? 0);
    if (!force && stored.lastValidatedAt && age < LICENSE_RECHECK_HOURS * 3600_000) {
      return {
        ...base,
        pro: !stored.invalidReason,
        reason: stored.invalidReason,
      };
    }

    try {
      const config = effectiveConfig();
      const first = await postJson(
        buildValidateRequest(config, key, stored.activationId),
        VALIDATE_TIMEOUT_MS,
      );
      let outcome = parseValidateResponse(first.status, first.body);
      let activationId = stored.activationId;

      // 404 while an activation id is on file means the device activation was
      // released on Polar's side (dashboard, activation limit change). Drop the
      // stale id and validate the key itself once before calling it invalid.
      if (!outcome.ok && first.status === 404 && stored.activationId) {
        await this.writeStored({ activationId: undefined });
        activationId = undefined;
        const retry = await postJson(
          buildValidateRequest(config, key, undefined),
          VALIDATE_TIMEOUT_MS,
        );
        outcome = parseValidateResponse(retry.status, retry.body);
        if (outcome.ok) {
          // The key is alive: reserve a fresh activation for this install.
          try {
            const activationResponse = await postJson(
              buildActivateRequest(config, key, deviceLabel()),
              VALIDATE_TIMEOUT_MS,
            );
            const activated = parseActivateResponse(
              activationResponse.status,
              activationResponse.body,
            );
            if (activated.ok && activated.activationId) {
              activationId = activated.activationId;
              await this.writeStored({ activationId });
            }
          } catch {
            // Validating without an activation id still unlocks Pro.
          }
        }
      }

      if (outcome.ok) {
        const now = Date.now();
        await this.writeStored({
          lastValidatedAt: now,
          invalidReason: undefined,
          email: outcome.customer?.email ?? stored.email,
          name: outcome.customer?.name ?? stored.name,
          activationId,
        });
        return {
          ...base,
          pro: true,
          activationId,
          email: outcome.customer?.email ?? stored.email,
          name: outcome.customer?.name ?? stored.name,
          lastValidatedAt: now,
        };
      }
      await this.writeStored({ invalidReason: outcome.message });
      return { ...base, pro: false, reason: outcome.message };
    } catch (error) {
      // Network failure: keep Pro alive during the grace window.
      const lastOk = stored.lastValidatedAt ?? stored.activatedAt ?? 0;
      const withinGrace = Date.now() - lastOk < LICENSE_GRACE_DAYS * 24 * 3600_000;
      const message =
        'Could not reach Polar to check this license. ' +
        (withinGrace
          ? `Pro stays on for now (offline grace, last checked ${describeAge(lastOk)}).`
          : 'Pro is paused until the next successful check.');
      if (withinGrace && !stored.invalidReason) {
        return { ...base, pro: true, offlineGrace: true, reason: message };
      }
      return { ...base, pro: false, reason: `${message} (${String(error)})` };
    }
  }

  /** Network-free plan check for UI code paths that must not block. */
  async isPro(): Promise<boolean> {
    return (await this.peek()).pro;
  }

  async activate(rawKey?: string): Promise<ActivationResult> {
    if (!isLicensingReady()) {
      return {
        ok: false,
        message:
          'This SnapCode Studio build is not connected to a Polar organization yet, so license activation is unavailable.',
      };
    }
    const key = normalizeLicenseKey(rawKey ?? '');
    if (!key) {
      return { ok: false, cancelled: true };
    }

    const config = effectiveConfig();
    const label = deviceLabel();
    const stored = this.stored();
    const existingKey = await this.readKey();
    let activationId = existingKey === key ? stored.activationId : undefined;
    let createdActivation = false;

    // Reserve a device activation first: Polar only knows whether a key uses
    // activations once we ask, and a 403 "no activations" is handled below.
    if (!activationId) {
      try {
        const response = await postJson(buildActivateRequest(config, key, label));
        const outcome = parseActivateResponse(response.status, response.body);
        if (outcome.ok && outcome.activationId) {
          activationId = outcome.activationId;
          createdActivation = true;
        } else if (!outcome.activationsUnsupported) {
          return { ok: false, message: outcome.message ?? 'Polar refused to activate this device.' };
        }
      } catch (error) {
        return {
          ok: false,
          message: `Could not reach Polar to activate this device. Check your connection and try again. (${String(error)})`,
        };
      }
    }

    let validation: ValidationOutcome;
    try {
      const response = await postJson(buildValidateRequest(config, key, activationId));
      validation = parseValidateResponse(response.status, response.body);
    } catch (error) {
      return {
        ok: false,
        message: `Could not reach Polar to check this key. Check your connection and try again. (${String(error)})`,
      };
    }

    // A stored activation can go stale (released from the dashboard). Try once
    // more with a fresh activation before reporting the key as invalid.
    if (!validation.ok && activationId && !createdActivation) {
      try {
        const response = await postJson(buildActivateRequest(config, key, label));
        const outcome = parseActivateResponse(response.status, response.body);
        if (outcome.ok && outcome.activationId) {
          activationId = outcome.activationId;
          createdActivation = true;
          const retry = await postJson(buildValidateRequest(config, key, activationId));
          validation = parseValidateResponse(retry.status, retry.body);
        }
      } catch {
        // Keep the original validation error.
      }
    }

    if (!validation.ok) {
      if (createdActivation && activationId) {
        // Do not leave an orphaned device activation behind.
        try {
          await postJson(buildDeactivateRequest(config, key, activationId));
        } catch {
          // Best effort only.
        }
      }
      return { ok: false, message: validation.message ?? 'This license key is not valid.' };
    }

    const now = Date.now();
    await this.context.secrets.store(SECRET_KEY, key);
    await this.context.globalState.update(STATE_KEY, {
      activationId,
      email: validation.customer?.email,
      name: validation.customer?.name,
      activatedAt: now,
      lastValidatedAt: now,
      invalidReason: undefined,
    } satisfies StoredState);

    return {
      ok: true,
      state: await this.refresh(true),
    };
  }

  async deactivate(): Promise<{ ok: boolean; message?: string }> {
    const key = await this.readKey();
    const stored = this.stored();
    let remoteMessage: string | undefined;
    if (key && stored.activationId && isLicensingReady()) {
      try {
        const response = await postJson(
          buildDeactivateRequest(effectiveConfig(), key, stored.activationId),
        );
        const outcome = parseDeactivateResponse(response.status, response.body);
        if (!outcome.ok) {
          remoteMessage = outcome.message;
        }
      } catch (error) {
        remoteMessage = `Could not reach Polar to release this device (${String(error)}). The local license was removed anyway.`;
      }
    }
    await this.context.secrets.delete(SECRET_KEY);
    await this.context.globalState.update(STATE_KEY, undefined);
    return { ok: true, message: remoteMessage };
  }

  async describe(): Promise<string> {
    const key = await this.readKey();
    if (!key) {
      return 'SnapCode Studio: Free plan. No Pro license key is stored.';
    }
    const state = await this.refresh(false);
    const lines: string[] = [];
    lines.push(state.pro ? 'SnapCode Studio Pro is active.' : 'SnapCode Studio Pro is not currently active.');
    lines.push(`Key: ${maskLicenseKey(key)}`);
    if (state.name || state.email) {
      lines.push(`Licensed to: ${[state.name, state.email].filter(Boolean).join(' · ')}`);
    }
    if (state.lastValidatedAt) {
      lines.push(`Last checked: ${new Date(state.lastValidatedAt).toLocaleString()}`);
    }
    if (state.activationId) {
      lines.push(`Device activation: ${state.activationId}`);
    }
    if (state.reason) {
      lines.push(state.reason);
    }
    if (!state.configured) {
      lines.push('This build has no Polar organization id, so online checks are disabled.');
    }
    return lines.join('\n');
  }
}

function describeAge(timestamp: number): string {
  if (!timestamp) return 'never';
  const hours = Math.round((Date.now() - timestamp) / 3600_000);
  if (hours < 1) return 'just now';
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}
