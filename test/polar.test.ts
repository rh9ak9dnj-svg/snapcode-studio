import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildActivateRequest,
  buildDeactivateRequest,
  buildValidateRequest,
  isConfigured,
  maskLicenseKey,
  normalizeLicenseKey,
  parseActivateResponse,
  parseDeactivateResponse,
  parseValidateResponse,
  PolarConfig,
  problemMessage,
} from '../src/licensing/polar';

const config: PolarConfig = {
  organizationId: '123e4567-e89b-42d3-a456-426614174000',
  benefitId: 'benefit-1',
  apiBase: 'https://api.polar.sh',
};

test('isConfigured requires an organization id', () => {
  assert.equal(isConfigured(config), true);
  assert.equal(isConfigured({ ...config, organizationId: '  ' }), false);
});

test('normalizeLicenseKey strips whitespace but keeps case', () => {
  assert.equal(normalizeLicenseKey('  ABCD-1234 EFGH \n'), 'ABCD-1234EFGH');
});

test('buildValidateRequest targets the public customer-portal endpoint', () => {
  const request = buildValidateRequest(config, 'KEY-1', 'activation-9');
  assert.equal(request.url, 'https://api.polar.sh/v1/customer-portal/license-keys/validate');
  assert.equal(request.method, 'POST');
  assert.equal(request.headers['Polar-Version'], '2026-10');
  const body = JSON.parse(request.body);
  assert.deepEqual(body, {
    key: 'KEY-1',
    organization_id: config.organizationId,
    benefit_id: 'benefit-1',
    activation_id: 'activation-9',
  });
});

test('buildValidateRequest trims a trailing slash on a custom api base', () => {
  const request = buildValidateRequest({ ...config, apiBase: 'https://sandbox-api.polar.sh/' }, 'k');
  assert.equal(request.url, 'https://sandbox-api.polar.sh/v1/customer-portal/license-keys/validate');
  assert.equal(JSON.parse(request.body).activation_id, undefined);
});

test('buildActivateRequest and buildDeactivateRequest use their endpoints', () => {
  const activate = buildActivateRequest(config, 'KEY', 'MacBook · VS Code');
  assert.equal(activate.url, 'https://api.polar.sh/v1/customer-portal/license-keys/activate');
  const activateBody = JSON.parse(activate.body);
  assert.equal(activateBody.key, 'KEY');
  assert.equal(activateBody.label, 'MacBook · VS Code');
  assert.equal(activateBody.organization_id, config.organizationId);

  const deactivate = buildDeactivateRequest(config, 'KEY', 'act-1');
  assert.equal(deactivate.url, 'https://api.polar.sh/v1/customer-portal/license-keys/deactivate');
  assert.deepEqual(JSON.parse(deactivate.body), {
    key: 'KEY',
    organization_id: config.organizationId,
    activation_id: 'act-1',
  });
});

test('validate 200 granted is valid and carries the customer', () => {
  const outcome = parseValidateResponse(200, {
    status: 'granted',
    benefit_id: 'benefit-1',
    limit_activations: 3,
    expires_at: null,
    customer: { email: 'dev@example.com', name: 'Dev' },
  });
  assert.equal(outcome.ok, true);
  assert.equal(outcome.customer?.email, 'dev@example.com');
  assert.equal(outcome.limitActivations, 3);
  assert.equal(outcome.expiresAt, null);
});

test('validate 200 with a non-granted status is invalid', () => {
  const outcome = parseValidateResponse(200, { status: 'revoked' });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.problem, 'invalid-key');
});

test('validate 404, 403, 400 and 422 map to distinct problems', () => {
  assert.equal(parseValidateResponse(404, { error: 'ResourceNotFound', detail: 'License key not found.' }).problem, 'invalid-key');
  assert.equal(parseValidateResponse(403, { error: 'NotPermitted', detail: 'nope' }).problem, 'not-permitted');
  assert.equal(parseValidateResponse(400, { detail: 'usage exceeded' }).problem, 'usage-exceeded');
  assert.equal(parseValidateResponse(422, { detail: [{ msg: 'bad uuid' }] }).problem, 'malformed');
  assert.equal(parseValidateResponse(503, {}).problem, 'server');
  assert.equal(parseValidateResponse(418, {}).problem, 'unknown');
});

test('validate messages include the server detail', () => {
  const outcome = parseValidateResponse(404, { detail: 'License key not found.' });
  assert.ok(outcome.message?.includes('License key not found.'));
});

test('activate 200 returns the activation id', () => {
  const outcome = parseActivateResponse(200, {
    id: 'act-1',
    label: 'laptop',
    license_key: { id: 'lk-1', status: 'granted' },
  });
  assert.equal(outcome.ok, true);
  assert.equal(outcome.activationId, 'act-1');
});

test('activate 403 distinguishes the activation limit from unsupported activations', () => {
  const limit = parseActivateResponse(403, {
    error: 'NotPermitted',
    detail: 'License key activation limit reached.',
  });
  assert.equal(limit.ok, false);
  assert.equal(limit.problem, 'limit-reached');

  const unsupported = parseActivateResponse(403, {
    error: 'NotPermitted',
    detail: 'This license key does not support activations.',
  });
  assert.equal(unsupported.ok, false);
  assert.equal(unsupported.activationsUnsupported, true);
});

test('activate 404 and 422 are reported', () => {
  assert.equal(parseActivateResponse(404, {}).problem, 'invalid-key');
  assert.equal(parseActivateResponse(422, { detail: [{ msg: 'invalid' }] }).problem, 'malformed');
});

test('activate 200 without an id is not treated as success', () => {
  assert.equal(parseActivateResponse(200, {}).ok, false);
});

test('deactivate treats 204 and 404 as done', () => {
  assert.equal(parseDeactivateResponse(204, undefined).ok, true);
  assert.equal(parseDeactivateResponse(404, { detail: 'not found' }).ok, true);
  assert.equal(parseDeactivateResponse(500, {}).ok, false);
});

test('license keys are masked for display', () => {
  assert.equal(maskLicenseKey('ABCD-1234-EFGH-9012'), 'ABCD…9012');
  assert.equal(maskLicenseKey('SHORT'), 'SH…');
});

test('problem messages explain what the user can do', () => {
  assert.match(problemMessage('invalid-key'), /not valid/);
  assert.match(problemMessage('not-configured'), /POLAR_ORGANIZATION_ID/);
});
