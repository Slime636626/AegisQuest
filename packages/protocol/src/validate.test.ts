import { describe, it, expect } from 'vitest';
import {
  SCHEMA_NAMES,
  loadOpenApiSpec,
  loadTestVector,
  validateAgainstSchema,
} from './index.js';

describe('@aegisquest/protocol', () => {
  it('parses openapi.yaml as OpenAPI 3.1 with required endpoints', () => {
    const spec = loadOpenApiSpec();
    expect(spec.openapi).toBe('3.1.0');
    const paths = spec.paths as Record<string, unknown>;
    expect(paths['/api/auth/register']).toBeDefined();
    expect(paths['/api/families/co-parent']).toBeDefined();
    expect(paths['/api/devices']).toBeDefined();
    expect(paths['/api/policy/snapshot']).toBeDefined();
    expect(paths['/api/policy/sync']).toBeDefined();
    expect(paths['/api/quests/{questId}/submissions/{submissionId}/review']).toBeDefined();
    expect(paths['/api/shop/redeem']).toBeDefined();
    expect(paths['/api/location/ping']).toBeDefined();
    expect(paths['/api/tamper/events']).toBeDefined();
    expect(paths['/api/gdpr/export']).toBeDefined();
    expect(paths['/api/gdpr/erase']).toBeDefined();
    expect(paths['/api/devices/{deviceId}/break-glass/sign']).toBeDefined();
  });

  it('compiles all 6 JSON schemas cleanly', () => {
    for (const name of SCHEMA_NAMES) {
      const res = validateAgainstSchema(name, null);
      expect(res.valid).toBe(false);
    }
  });

  it('validates valid and rejects invalid payloads across schemas', () => {
    expect(
      validateAgainstSchema('policy-snapshot', {
        keyId: 'k1',
        signatureB64Url: 'sig-abc',
        payload: {
          childId: 'child-1',
          deviceId: 'dev-1',
          issuedAtServerMs: 1000,
          globalSharedPoolSec: 3600,
          globalSharedUsedSec: 0,
          categorySharedPoolSec: 1800,
          categorySharedUsedSec: 0,
          deviceDailyCapSec: 3600,
          deviceDailyUsedSec: 0,
          appDailyUsedSec: 0,
        },
      }).valid,
    ).toBe(true);

    expect(
      validateAgainstSchema('time-lease', {
        leaseId: 'lease-1',
        childId: 'child-1',
        deviceId: 'dev-1',
        grantedSec: 900,
        issuedAt: '2026-12-22T10:00:00Z',
        expiresAt: '2026-12-22T10:15:00Z',
        signatureB64Url: 'sig-xyz',
      }).valid,
    ).toBe(true);

    expect(
      validateAgainstSchema('heartbeat', {
        deviceId: 'dev-1',
        osUserBinding: { mode: 'OS_USER_SID', principalId: 'S-1-5-21-1001' },
        bootId: 'boot-1',
        monotonicMs: 5000,
        timestamp: '2026-12-22T10:05:00Z',
        usageDeltas: [{ seq: 1, deltaSec: 30, category: 'entertainment', appId: 'roblox', consumesPool: true }],
        location: { lat: 48.1486, lng: 17.1077, accuracyMeters: 12, isMock: false },
      }).valid,
    ).toBe(true);

    expect(
      validateAgainstSchema('unenroll-challenge', {
        deviceId: 'dev-1',
        nonce: '0123456789abcdef',
        action: 'UNENROLL',
        expiresAt: '2026-12-22T10:10:00Z',
      }).valid,
    ).toBe(true);

    expect(
      validateAgainstSchema('service-signature', {
        id: 'youtube',
        name: 'YouTube',
        category: 'video',
        domains: ['youtube.com', 'youtu.be'],
        wildcardSuffixes: ['googlevideo.com'],
      }).valid,
    ).toBe(true);

    expect(
      validateAgainstSchema('tamper-event', {
        eventId: 'evt-1',
        deviceId: 'dev-1',
        type: 'MOCK_LOCATION_TAMPER',
        severity: 'HIGH',
        detectedAt: '2026-12-22T10:00:00Z',
      }).valid,
    ).toBe(true);

    // Invalid bindingMode rejected
    expect(
      validateAgainstSchema('heartbeat', {
        deviceId: 'dev-1',
        osUserBinding: { mode: 'INVALID' },
        bootId: 'boot-1',
        monotonicMs: 100,
        timestamp: '2026-12-22T10:05:00Z',
        usageDeltas: [],
      }).valid,
    ).toBe(false);
  });

  it('loads all 4 golden test vector files', () => {
    expect(loadTestVector('crypto-es256-vectors')).toBeTruthy();
    expect(loadTestVector('budget-vectors')).toBeTruthy();
    expect(loadTestVector('gate-vectors')).toBeTruthy();
    expect(loadTestVector('domain-sni-vectors')).toBeTruthy();
  });
});
