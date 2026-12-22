import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  canonicalizeJson,
  generateEs256KeyPair,
  signCanonicalJson,
  verifyCanonicalJson,
  buildBreakGlassMessage,
  signBreakGlassChallenge,
  verifyBreakGlassSignature,
  computeEffectiveRemaining,
  reconcileOfflineUsage,
  sealOfflineLedger,
  restoreSealedOfflineLedger,
  evaluateGateTree,
  haversineDistanceMeters,
  isInsideGeofence,
  xpForLevel,
  applyQuestReward,
  updateDailyStreak,
  evaluateBadges,
  redeemShopItem,
  SERVICE_SIGNATURES,
  DOH_BLOCKLIST,
  matchDomainOrSni,
  NORDIC_CARBON_GOLD,
  t,
  sk,
  en,
  type GateNode,
  type GateEvalContext,
  type BudgetContext,
  type ReconcileServerState,
  type UsageDelta,
  type NetworkFilterPolicy,
} from '../src/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VECTORS_DIR = path.resolve(__dirname, '../../protocol/test-vectors');

function readVector<T>(file: string): T {
  return JSON.parse(readFileSync(path.join(VECTORS_DIR, file), 'utf8')) as T;
}

describe('crypto/es256', () => {
  it('matches canonicalization and break-glass golden vectors', () => {
    const vectors = readVector<{
      canonicalizationVectors: Array<{ input: unknown; expectedCanonical: string }>;
      breakGlassVectors: Array<{ deviceId: string; nonce: string; expectedMessage: string }>;
    }>('crypto-es256-vectors.json');

    for (const v of vectors.canonicalizationVectors) {
      expect(canonicalizeJson(v.input)).toBe(v.expectedCanonical);
    }

    const keys = generateEs256KeyPair();
    for (const v of vectors.breakGlassVectors) {
      expect(buildBreakGlassMessage(v.deviceId, v.nonce)).toBe(v.expectedMessage);
      const sig = signBreakGlassChallenge(v.deviceId, v.nonce, keys.privateKeyPem);
      expect(verifyBreakGlassSignature(v.deviceId, v.nonce, sig, keys.publicKeyPem)).toBe(true);
      expect(verifyBreakGlassSignature(v.deviceId, `${v.nonce}x`, sig, keys.publicKeyPem)).toBe(false);
    }
  });

  it('rejects tampered canonical JSON payloads', () => {
    const keys = generateEs256KeyPair();
    const payload = { a: 1, b: 'ok' };
    const sig = signCanonicalJson({ b: 'ok', a: 1 }, keys.privateKeyPem);
    expect(verifyCanonicalJson(payload, sig, keys.publicKeyPem)).toBe(true);
    expect(verifyCanonicalJson({ a: 2, b: 'ok' }, sig, keys.publicKeyPem)).toBe(false);
  });
});

describe('budget/calculator', () => {
  it('matches golden budget vectors', () => {
    const vectors = readVector<{
      effectiveRemainingCases: Array<{
        input: BudgetContext;
        expected: { exempt: boolean; allowed: boolean; effectiveRemainingSec?: number; limitingFactor: string };
      }>;
      reconcileCases: Array<{
        serverState: ReconcileServerState;
        deltas: UsageDelta[];
        expected: { remainingGlobalSec: number; remainingEntertainmentSec: number; overdraftSec: number; alertTypes: string[] };
      }>;
    }>('budget-vectors.json');

    for (const c of vectors.effectiveRemainingCases) {
      const res = computeEffectiveRemaining(c.input);
      expect(res.exempt).toBe(c.expected.exempt);
      expect(res.allowed).toBe(c.expected.allowed);
      expect(res.limitingFactor).toBe(c.expected.limitingFactor);
      if (c.expected.effectiveRemainingSec !== undefined) {
        expect(res.effectiveRemainingSec).toBe(c.expected.effectiveRemainingSec);
      }
    }

    for (const c of vectors.reconcileCases) {
      const res = reconcileOfflineUsage(c.serverState, c.deltas);
      expect(res.remainingGlobalSec).toBe(c.expected.remainingGlobalSec);
      expect(res.remainingByCategorySec.entertainment).toBe(c.expected.remainingEntertainmentSec);
      expect(res.overdraftSec).toBe(c.expected.overdraftSec);
      expect(res.alerts.map((a) => a.type)).toEqual(c.expected.alertTypes);
    }
  });

  it('seals and restores offline ledger cleanly across reboot', () => {
    const sealed = sealOfflineLedger({
      deviceId: 'dev-1',
      bootId: 'boot-a',
      lastMonotonicMs: 5000,
      consumedGlobalSec: 300,
      consumedByCategorySec: { entertainment: 300 },
      consumedDeviceSec: 300,
      consumedByAppSec: { roblox: 300 },
      deltas: [],
    });
    expect(sealed.seal).toMatch(/^[a-f0-9]{64}$/);
    const restored = restoreSealedOfflineLedger(sealed, 'boot-b', 1200);
    expect(restored.bootId).toBe('boot-b');
    expect(restored.lastMonotonicMs).toBe(1200);
    expect(restored.consumedGlobalSec).toBe(300);
    expect(restored.forceLock).toBe(false);
  });
});

describe('gates/evaluator', () => {
  it('matches golden gate vectors', () => {
    const vectors = readVector<{
      cases: Array<{
        gate: GateNode;
        context: GateEvalContext;
        expectedAllowed: boolean;
        expectedTamper: string[];
      }>;
    }>('gate-vectors.json');

    for (const c of vectors.cases) {
      const res = evaluateGateTree(c.gate, c.context);
      expect(res.allowed).toBe(c.expectedAllowed);
      expect(res.tamperEvents).toEqual(c.expectedTamper);
    }
  });

  it('applies geofence hysteresis properly', () => {
    const zone = {
      id: 'z1',
      name: 'School',
      lat: 48.1486,
      lng: 17.1077,
      radiusMeters: 200,
      hysteresisMeters: 25,
    };
    const dist = haversineDistanceMeters(48.1486, 17.1077, 48.1486, 17.1077);
    expect(dist).toBe(0);
    // ~195m north: considered outside when previously outside (<=175), inside when previously inside (<=225)
    const boundarySample = { lat: 48.15035, lng: 17.1077, accuracyMeters: 10, isMock: false };
    expect(isInsideGeofence(boundarySample, zone, false)).toBe(false);
    expect(isInsideGeofence(boundarySample, zone, true)).toBe(true);
  });
});

describe('gamification/rpg', () => {
  it('tracks streaks, badges, XP curve, and shop redemption', () => {
    expect(xpForLevel(1)).toBe(100);
    expect(updateDailyStreak('2026-12-21', 2, '2026-12-22T12:00:00Z').streakDays).toBe(3);
    expect(updateDailyStreak('2026-12-20', 5, '2026-12-22T12:00:00Z').streakDays).toBe(1);

    const res = applyQuestReward(
      { childId: 'c1', xp: 90, level: 1, coins: 80, streakDays: 2, lastQuestDate: '2026-12-21', badges: [] },
      { xpDelta: 20, coinsDelta: 25, completedAtIso: '2026-12-22T14:00:00Z' },
    );
    expect(res.leveledUp).toBe(true);
    expect(res.profile.streakDays).toBe(3);
    expect(evaluateBadges(res.profile)).toContain('STREAK_3');
    expect(res.newBadges).toContain('GOLD_SAVER');

    const failCoins = redeemShopItem({
      coins: 10,
      redeemedTodayCount: 0,
      item: { id: 'i1', title: '+15m', kind: 'SYSTEM_BONUS_MINUTES', costCoins: 40, dailyCapPerChild: 2 },
    });
    expect(failCoins.ok).toBe(false);
    expect(failCoins.reason).toBe('INSUFFICIENT_COINS');
  });
});

describe('network/service-signatures', () => {
  it('includes 15+ services and matches golden domain/SNI vectors', () => {
    expect(SERVICE_SIGNATURES.length).toBeGreaterThanOrEqual(15);
    expect(DOH_BLOCKLIST).toContain('dns.google');

    const vectors = readVector<{
      cases: Array<{
        domain: string;
        policy: NetworkFilterPolicy;
        expectedBlocked: boolean;
        expectedMatchedService?: string;
      }>;
    }>('domain-sni-vectors.json');

    for (const c of vectors.cases) {
      const res = matchDomainOrSni(c.domain, c.policy);
      expect(res.blocked).toBe(c.expectedBlocked);
      if (c.expectedMatchedService) {
        expect(res.matchedService).toBe(c.expectedMatchedService);
      }
    }
  });
});

describe('brand & i18n', () => {
  it('uses Nordic Carbon & Gold with zero dark navy', () => {
    const values = Object.values(NORDIC_CARBON_GOLD).map((v) => v.toUpperCase());
    expect(values).not.toContain('#0F172A');
    expect(values).not.toContain('#1E1B4B');
    expect(values).toContain('#F9F9F8');
    expect(values).toContain('#141413');
    expect(values).toContain('#EAB308');
    expect(values).toContain('#15803D');
  });

  it('interpolates translations and keeps 100% SK/EN key parity', () => {
    expect(t('sk', 'child.level', { level: 4 })).toBe('Úroveň 4');
    expect(t('en', 'child.level', { level: 4 })).toBe('Level 4');
    const flatten = (o: Record<string, unknown>, p = ''): string[] =>
      Object.entries(o)
        .flatMap(([k, v]) => {
          const full = p ? `${p}.${k}` : k;
          return v && typeof v === 'object' && !Array.isArray(v)
            ? flatten(v as Record<string, unknown>, full)
            : [full];
        })
        .sort();
    expect(flatten(sk)).toEqual(flatten(en));
  });
});
