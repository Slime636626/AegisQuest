import { describe, it, expect } from 'vitest';
import {
  buildOtpAuthUri,
  buildServer,
  generateTotpCode,
  generateTotpSecretBase32,
  TOTP_PERIOD_SECONDS,
  verifyTotpCode,
} from '../src/index.js';

describe('5-Minute Offline TOTP, Dual Currencies & Multi-Parent Audit Log', () => {
  it('generates and verifies RFC 6238 5-minute TOTP codes (current, ±1 adjacent window, expired rejected)', () => {
    const secret = generateTotpSecretBase32();
    expect(secret.length).toBeGreaterThanOrEqual(24);

    const nowMs = Date.UTC(2026, 11, 27, 8, 0, 0);
    const current = generateTotpCode(secret, nowMs);
    expect(current).toMatch(/^\d{6}$/);

    // Current step valid
    expect(verifyTotpCode(secret, current, nowMs, 1)).toBe(true);
    // Adjacent step (+5 min) valid with window=1
    expect(verifyTotpCode(secret, current, nowMs + TOTP_PERIOD_SECONDS * 1000, 1)).toBe(true);
    // Adjacent step (-5 min) valid with window=1
    expect(verifyTotpCode(secret, current, nowMs - TOTP_PERIOD_SECONDS * 1000, 1)).toBe(true);
    // Two steps away (+10 min) rejected with window=1
    expect(verifyTotpCode(secret, current, nowMs + TOTP_PERIOD_SECONDS * 2 * 1000, 1)).toBe(false);
    // Wrong code rejected
    expect(verifyTotpCode(secret, '000000', nowMs, 0)).toBe(current === '000000');

    const uri = buildOtpAuthUri(secret, 'Novákovci');
    expect(uri).toContain('otpauth://totp/');
    expect(uri).toContain('period=300');
    expect(uri).toContain('digits=6');
  });

  it('isolates cosmeticGems from parent-granted coins and records multi-parent audit log', async () => {
    const app = await buildServer({ useInMemoryDb: true });
    await app.ready();

    try {
      const reg = (
        await app.inject({
          method: 'POST',
          url: '/api/auth/register',
          payload: { familyName: 'AuditFam', email: 'mom@audit.local', password: 'Password123!' },
        })
      ).json();
      const child = (
        await app.inject({
          method: 'POST',
          url: '/api/families/children',
          headers: { authorization: `Bearer ${reg.token}` },
          payload: { name: 'Alex', age: 10 },
        })
      ).json();

      expect(child.cosmeticGems).toBe(50);
      expect(child.coins).toBe(0);

      // Verify TOTP endpoint
      const fam = app.aegisCtx.store.families.get(reg.familyId)!;
      const validCode = generateTotpCode(fam.totpSecret!);
      const badTotp = await app.inject({
        method: 'POST',
        url: '/api/families/totp/verify',
        headers: { authorization: `Bearer ${reg.token}` },
        payload: { code: '999999' },
      });
      if (validCode !== '999999') {
        expect(badTotp.statusCode).toBe(401);
      }

      const goodTotp = await app.inject({
        method: 'POST',
        url: '/api/families/totp/verify',
        headers: { authorization: `Bearer ${reg.token}` },
        payload: { code: validCode },
      });
      expect(goodTotp.statusCode).toBe(200);
      expect(goodTotp.json().valid).toBe(true);
      expect(goodTotp.json().otpAuthUri).toContain('period=300');

      // Mini-game grants cosmeticGems ONLY (0 parent coins!)
      const mg = (
        await app.inject({
          method: 'POST',
          url: `/api/children/${child.childId}/minigame/complete`,
          headers: { authorization: `Bearer ${child.childToken}` },
          payload: { gameMode: 'QUIZ', score: 50 },
        })
      ).json();
      expect(mg.coinsAwarded).toBe(0);
      expect(mg.gemsAwarded).toBeGreaterThan(0);
      expect(mg.child.coins).toBe(0);
      expect(mg.child.cosmeticGems).toBe(50 + mg.gemsAwarded);

      // Mutate app rules & create routine to generate audit entries
      await app.inject({
        method: 'POST',
        url: '/api/rules/apps',
        headers: { authorization: `Bearer ${reg.token}` },
        payload: { packageName: 'com.roblox.client', label: 'Roblox', blocked: true, dailyLimitMinutes: 0 },
      });
      await app.inject({
        method: 'POST',
        url: '/api/routines',
        headers: { authorization: `Bearer ${reg.token}` },
        payload: { name: 'Večierka', icon: '🌙' },
      });

      // Child cannot read audit log
      const childAudit = await app.inject({
        method: 'GET',
        url: '/api/families/audit',
        headers: { authorization: `Bearer ${child.childToken}` },
      });
      expect(childAudit.statusCode).toBe(403);

      // Parent reads audit log with TOTP, app rules, and routine entries
      const auditRes = await app.inject({
        method: 'GET',
        url: '/api/families/audit',
        headers: { authorization: `Bearer ${reg.token}` },
      });
      expect(auditRes.statusCode).toBe(200);
      const types = auditRes.json().auditLog.map((e: any) => e.actionType);
      expect(types).toEqual(
        expect.arrayContaining(['TOTP_VERIFIED', 'APP_RULES_UPDATED', 'ROUTINE_CREATED']),
      );
    } finally {
      await app.close();
    }
  });
});
