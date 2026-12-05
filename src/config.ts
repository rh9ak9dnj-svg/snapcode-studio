/**
 * Product + Polar configuration.
 *
 * The values marked `__POLAR_*__` are replaced at build time by esbuild from
 * environment variables (see esbuild.mjs), so connecting a real Polar account is
 * just:
 *
 *   POLAR_ORGANIZATION_ID=... POLAR_CHECKOUT_URL=https://polar.sh/... npm run build
 *
 * No secrets are involved: the customer-portal license endpoints are public by
 * design and only accept the customer's own key.
 */

import { PolarConfig } from './licensing/polar';

declare const __POLAR_ORGANIZATION_ID__: string;
declare const __POLAR_CHECKOUT_URL__: string;
declare const __POLAR_BENEFIT_ID__: string;
declare const __POLAR_API_BASE__: string;

export const PRODUCT = {
  name: 'SnapCode Studio',
  proName: 'SnapCode Studio Pro',
  priceLabel: '$9',
  priceNote: 'one-time',
  vendor: 'pixelforge-studio',
  supportEmail: 'rh9ak9dnj@gmail.com',
} as const;

export const POLAR_CONFIG: PolarConfig = {
  organizationId: typeof __POLAR_ORGANIZATION_ID__ === 'string' ? __POLAR_ORGANIZATION_ID__ : '',
  benefitId: typeof __POLAR_BENEFIT_ID__ === 'string' ? __POLAR_BENEFIT_ID__ : '',
  apiBase: typeof __POLAR_API_BASE__ === 'string' ? __POLAR_API_BASE__ : '',
};

export const POLAR_CHECKOUT_URL: string =
  typeof __POLAR_CHECKOUT_URL__ === 'string' ? __POLAR_CHECKOUT_URL__ : '';

/** Offline grace period for an already activated license. */
export const LICENSE_GRACE_DAYS = 14;

/** How long a successful validation is trusted before checking again. */
export const LICENSE_RECHECK_HOURS = 24;

export function checkoutUrl(): string {
  return POLAR_CHECKOUT_URL.trim();
}

export function isLicensingReady(): boolean {
  return POLAR_CONFIG.organizationId.trim().length > 0;
}
