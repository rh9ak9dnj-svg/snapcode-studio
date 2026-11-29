/**
 * Polar.sh license keys — the public, unauthenticated customer-portal API.
 *
 * Verified against Polar's API reference (version 2026-10):
 *   POST {apiBase}/v1/customer-portal/license-keys/validate
 *        body: { key, organization_id, activation_id?, benefit_id? }
 *        200 -> ValidatedLicenseKey (status: "granted")
 *        404 -> unknown / revoked / disabled / expired / mismatched
 *   POST {apiBase}/v1/customer-portal/license-keys/activate
 *        body: { key, organization_id, label }
 *        200 -> LicenseKeyActivationCreated { id, license_key, ... }
 *        403 -> revoked / disabled / expired / no activation support / limit
 *   POST {apiBase}/v1/customer-portal/license-keys/deactivate
 *        body: { key, organization_id, activation_id }
 *        204 -> deactivated
 *
 * These endpoints take no access token on purpose: an extension ships to every
 * customer, so only key-scoped public endpoints may be called from it.
 */

export const POLAR_API_VERSION = '2026-10';
export const POLAR_DEFAULT_API_BASE = 'https://api.polar.sh';

export interface PolarConfig {
  apiBase: string;
  organizationId: string;
  benefitId: string;
  apiVersion?: string;
}

export interface HttpRequest {
  url: string;
  method: 'POST';
  headers: Record<string, string>;
  body: string;
}

export type LicenseProblem =
  | 'not-configured'
  | 'invalid-key'
  | 'not-permitted'
  | 'limit-reached'
  | 'usage-exceeded'
  | 'malformed'
  | 'server'
  | 'network'
  | 'unknown';

const PROBLEM_MESSAGES: Record<LicenseProblem, string> = {
  'not-configured':
    'This SnapCode Studio build is not connected to a Polar license yet, so Pro cannot be activated. Set POLAR_ORGANIZATION_ID and rebuild.',
  'invalid-key': 'This license key is not valid for SnapCode Studio (unknown, revoked, disabled or expired).',
  'not-permitted': 'Polar did not permit this activation (the key may be revoked, expired or out of device activations).',
  'limit-reached': 'This key has reached its activation limit. Deactivate a device or use another key.',
  'usage-exceeded': 'This license key has no remaining usage.',
  malformed: 'Polar rejected the request — check the license key and the organization id this build was made with.',
  server: 'Polar is having trouble right now. Try again in a moment.',
  network: 'Could not reach Polar. Check your connection and try again.',
  unknown: 'Could not validate this license key.',
};

export function problemMessage(problem: LicenseProblem, detail?: string): string {
  const base = PROBLEM_MESSAGES[problem];
  return detail ? `${base} (${detail})` : base;
}

export function isConfigured(config: PolarConfig): boolean {
  return config.organizationId.trim().length > 0;
}

export function normalizeLicenseKey(input: string): string {
  return input.replace(/[\s\u00a0]+/g, '').trim();
}

function apiBase(config: PolarConfig): string {
  const base = (config.apiBase || POLAR_DEFAULT_API_BASE).replace(/\/+$/, '');
  return base;
}

function headers(config: PolarConfig): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'Polar-Version': config.apiVersion ?? POLAR_API_VERSION,
  };
}

export function buildValidateRequest(
  config: PolarConfig,
  key: string,
  activationId?: string | null,
): HttpRequest {
  const body: Record<string, unknown> = {
    key: normalizeLicenseKey(key),
    organization_id: config.organizationId.trim(),
  };
  if (config.benefitId) {
    body.benefit_id = config.benefitId;
  }
  if (activationId) {
    body.activation_id = activationId;
  }
  return {
    url: `${apiBase(config)}/v1/customer-portal/license-keys/validate`,
    method: 'POST',
    headers: headers(config),
    body: JSON.stringify(body),
  };
}

export function buildActivateRequest(
  config: PolarConfig,
  key: string,
  label: string,
): HttpRequest {
  return {
    url: `${apiBase(config)}/v1/customer-portal/license-keys/activate`,
    method: 'POST',
    headers: headers(config),
    body: JSON.stringify({
      key: normalizeLicenseKey(key),
      organization_id: config.organizationId.trim(),
      label: label.slice(0, 100),
    }),
  };
}

export function buildDeactivateRequest(
  config: PolarConfig,
  key: string,
  activationId: string,
): HttpRequest {
  return {
    url: `${apiBase(config)}/v1/customer-portal/license-keys/deactivate`,
    method: 'POST',
    headers: headers(config),
    body: JSON.stringify({
      key: normalizeLicenseKey(key),
      organization_id: config.organizationId.trim(),
      activation_id: activationId,
    }),
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function asNumberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function detailOf(body: unknown): string | undefined {
  const record = asRecord(body);
  if (!record) return undefined;
  const detail = record.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const first = asRecord(detail[0]);
    const message = first ? asString(first.msg) : undefined;
    if (message) return message;
  }
  const message = asString(record.message);
  return message;
}

export interface CustomerInfo {
  email?: string;
  name?: string;
}

export interface ValidationOutcome {
  ok: boolean;
  problem?: LicenseProblem;
  message?: string;
  status?: string;
  customer?: CustomerInfo;
  benefitId?: string;
  limitActivations?: number | null;
  expiresAt?: string | null;
}

export function parseValidateResponse(httpStatus: number, body: unknown): ValidationOutcome {
  if (httpStatus === 200) {
    const record = asRecord(body);
    if (!record) {
      return { ok: false, problem: 'unknown', message: problemMessage('unknown', 'empty response') };
    }
    const status = asString(record.status) ?? 'granted';
    if (status !== 'granted') {
      return {
        ok: false,
        problem: 'invalid-key',
        message: problemMessage('invalid-key', `status: ${status}`),
        status,
      };
    }
    const customerRecord = asRecord(record.customer);
    const customer: CustomerInfo = {
      email: customerRecord ? asString(customerRecord.email) : undefined,
      name: customerRecord ? asString(customerRecord.name) : undefined,
    };
    return {
      ok: true,
      status,
      customer,
      benefitId: asString(record.benefit_id),
      limitActivations: asNumberOrNull(record.limit_activations),
      expiresAt: record.expires_at === null ? null : asString(record.expires_at),
    };
  }
  if (httpStatus === 404) {
    return {
      ok: false,
      problem: 'invalid-key',
      message: problemMessage('invalid-key', detailOf(body)),
    };
  }
  if (httpStatus === 403) {
    return {
      ok: false,
      problem: 'not-permitted',
      message: problemMessage('not-permitted', detailOf(body)),
    };
  }
  if (httpStatus === 400) {
    return {
      ok: false,
      problem: 'usage-exceeded',
      message: problemMessage('usage-exceeded', detailOf(body)),
    };
  }
  if (httpStatus === 422) {
    return {
      ok: false,
      problem: 'malformed',
      message: problemMessage('malformed', detailOf(body)),
    };
  }
  if (httpStatus >= 500) {
    return { ok: false, problem: 'server', message: problemMessage('server', detailOf(body)) };
  }
  return {
    ok: false,
    problem: 'unknown',
    message: problemMessage('unknown', detailOf(body) ?? `HTTP ${httpStatus}`),
  };
}

export interface ActivationOutcome {
  ok: boolean;
  activationId?: string;
  label?: string;
  problem?: LicenseProblem;
  message?: string;
  /** The key has no activation limit configured; validate alone is enough. */
  activationsUnsupported?: boolean;
}

export function parseActivateResponse(httpStatus: number, body: unknown): ActivationOutcome {
  if (httpStatus === 200) {
    const record = asRecord(body);
    const activationId = record ? asString(record.id) : undefined;
    if (!activationId) {
      return {
        ok: false,
        problem: 'unknown',
        message: problemMessage('unknown', 'activation response without an id'),
      };
    }
    return { ok: true, activationId, label: record ? asString(record.label) : undefined };
  }
  if (httpStatus === 403) {
    const detail = detailOf(body) ?? '';
    if (/activation/i.test(detail) && /(not supported|no activation|does not support)/i.test(detail)) {
      return {
        ok: false,
        activationsUnsupported: true,
        problem: 'not-permitted',
        message: detail,
      };
    }
    return {
      ok: false,
      problem: 'limit-reached',
      message: problemMessage('limit-reached', detail),
    };
  }
  if (httpStatus === 404) {
    return {
      ok: false,
      problem: 'invalid-key',
      message: problemMessage('invalid-key', detailOf(body)),
    };
  }
  if (httpStatus === 422) {
    return {
      ok: false,
      problem: 'malformed',
      message: problemMessage('malformed', detailOf(body)),
    };
  }
  if (httpStatus >= 500) {
    return { ok: false, problem: 'server', message: problemMessage('server', detailOf(body)) };
  }
  return {
    ok: false,
    problem: 'unknown',
    message: problemMessage('unknown', detailOf(body) ?? `HTTP ${httpStatus}`),
  };
}

export interface DeactivationOutcome {
  ok: boolean;
  message?: string;
}

export function parseDeactivateResponse(httpStatus: number, body: unknown): DeactivationOutcome {
  if (httpStatus === 204 || httpStatus === 200) {
    return { ok: true };
  }
  if (httpStatus === 404) {
    // Already gone on Polar's side: treat as deactivated.
    return { ok: true, message: 'This device was no longer activated on Polar.' };
  }
  return {
    ok: false,
    message: problemMessage(httpStatus >= 500 ? 'server' : 'unknown', detailOf(body) ?? `HTTP ${httpStatus}`),
  };
}

/** Mask a key for display: ABCD-…-WXYZ */
export function maskLicenseKey(key: string): string {
  const normalized = normalizeLicenseKey(key);
  if (normalized.length <= 8) {
    return normalized.length > 0 ? `${normalized.slice(0, 2)}…` : '';
  }
  return `${normalized.slice(0, 4)}…${normalized.slice(-4)}`;
}
