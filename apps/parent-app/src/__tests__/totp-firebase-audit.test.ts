import { describe, it, expect } from 'vitest';
import {
  generateTotpSecretBase32,
  generateTotpCode,
  verifyTotpCode,
  secondsRemainingInWindow,
  buildOtpAuthUri,
} from '../lib/totp';
import { createEmptyGuardState } from '../data/empty-state';
import { gl } from '../lib/i18n';

describe('RFC 6238 5-Min TOTP, Dual Currencies & Multi-Parent Audit Log', () => {
  it('generates and verifies 6-digit 5-minute TOTP codes across windows', async () => {
    const secret = generateTotpSecretBase32();
    expect(secret.length).toBeGreaterThanOrEqual(32);

    const nowMs = 1_700_000_000_000;
    const code = await generateTotpCode(secret, nowMs, 300, 6);
    expect(code).toMatch(/^\d{6}$/);

    // Current window valid
    expect(await verifyTotpCode(secret, code, nowMs, 300, 1)).toBe(true);
    // Adjacent +1 window valid
    expect(await verifyTotpCode(secret, code, nowMs + 300_000, 300, 1)).toBe(true);
    // Adjacent -1 window valid
    expect(await verifyTotpCode(secret, code, nowMs - 300_000, 300, 1)).toBe(true);
    // Expired window (+3 periods) rejected
    expect(await verifyTotpCode(secret, code, nowMs + 900_000, 300, 1)).toBe(false);
    // Malformed rejected
    expect(await verifyTotpCode(secret, 'abc', nowMs, 300, 1)).toBe(false);
  });

  it('computes countdown seconds and builds valid otpauth:// URI', () => {
    const rem = secondsRemainingInWindow(1_700_000_000_000, 300);
    expect(rem).toBeGreaterThanOrEqual(1);
    expect(rem).toBeLessThanOrEqual(300);

    const uri = buildOtpAuthUri('JBSWY3DPEHPK3PXP', 'parent@aegisquest.local');
    expect(uri).toContain('otpauth://totp/');
    expect(uri).toContain('period=300');
    expect(uri).toContain('digits=6');
    expect(uri).toContain('secret=JBSWY3DPEHPK3PXP');
  });

  it('initializes dual currencies, co-parents, and audit log cleanly', () => {
    const empty = createEmptyGuardState();
    expect(empty.coParentEmails).toEqual([]);
    expect(empty.auditLog).toEqual([]);
    expect(empty.totpSecret).toBe('');
    expect(gl('sk', 'cosmeticGemsLabel')).toBe('Hviezdy');
    expect(gl('sk', 'parentCoinsLabel')).toBe('Mince od rodiča');
    expect(gl('sk', 'navOverview')).toBe('Prehľad');
  });
});
