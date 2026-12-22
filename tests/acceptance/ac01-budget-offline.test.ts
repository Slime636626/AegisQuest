import { describe, it, expect } from 'vitest';
import {
  computeEffectiveRemaining,
  issuePolicyBudgetSnapshot,
  consumeOfflineBudget,
  restoreSealedOfflineLedger,
  reconcileOfflineUsage,
  generateEs256KeyPair,
  verifyCanonicalJson,
  type BudgetContext,
  type LocalUsageLedger,
} from '@aegisquest/shared-core';

describe('AC-01: Shared/Per-Device Pools, Full Offline Metering & Reboot Persistence', () => {
  it('reduces Windows PC remaining entertainment time when Android phone drains shared pool', () => {
    const androidCtx: BudgetContext = {
      childId: 'child-alex',
      deviceId: 'dev-android-1',
      appId: 'com.roblox.client',
      category: 'entertainment',
      consumesPool: true,
      globalSharedPoolSec: 180 * 60,
      globalSharedUsedSec: 50 * 60,
      categorySharedPoolSec: 90 * 60,
      categorySharedUsedSec: 50 * 60,
      deviceDailyCapSec: 60 * 60,
      deviceDailyUsedSec: 50 * 60,
      appDailyCapSec: 90 * 60,
      appDailyUsedSec: 50 * 60,
    };

    const androidRemaining = computeEffectiveRemaining(androidCtx);
    expect(androidRemaining.effectiveRemainingSec).toBe(10 * 60);
    expect(androidRemaining.limitingFactor).toBe('DEVICE_CAP');

    // Same shared pool after Android used 50m -> Windows PC has 120m device cap,
    // but only 40m left in shared entertainment pool!
    const windowsCtx: BudgetContext = {
      ...androidCtx,
      deviceId: 'dev-windows-1',
      appId: 'RobloxPlayerBeta.exe',
      deviceDailyCapSec: 120 * 60,
      deviceDailyUsedSec: 0,
    };

    const windowsRemaining = computeEffectiveRemaining(windowsCtx);
    expect(windowsRemaining.effectiveRemainingSec).toBe(40 * 60);
    expect(windowsRemaining.limitingFactor).toBe('CATEGORY_POOL');
  });

  it('keeps educational/emergency apps (consumesPool: false) exempt even when pool is 0', () => {
    const eduCtx: BudgetContext = {
      childId: 'child-alex',
      deviceId: 'dev-android-1',
      appId: 'com.duolingo',
      category: 'education',
      consumesPool: false,
      globalSharedPoolSec: 90 * 60,
      globalSharedUsedSec: 90 * 60,
      categorySharedPoolSec: 60 * 60,
      categorySharedUsedSec: 60 * 60,
      deviceDailyCapSec: 60 * 60,
      deviceDailyUsedSec: 60 * 60,
      appDailyCapSec: null,
      appDailyUsedSec: 25 * 60,
    };

    const res = computeEffectiveRemaining(eduCtx);
    expect(res.exempt).toBe(true);
    expect(res.allowed).toBe(true);
  });

  it('allows full offline consumption down to 0 via ES256-signed PolicySnapshot and locks only at 0', () => {
    const { publicKeyPem, privateKeyPem } = generateEs256KeyPair();
    const serverTimeMs = Date.UTC(2026, 11, 22, 10, 0, 0);

    const snapshot = issuePolicyBudgetSnapshot(
      {
        childId: 'child-alex',
        deviceId: 'dev-android-1',
        appId: 'com.roblox.client',
        category: 'entertainment',
        consumesPool: true,
        globalSharedPoolSec: 3600,
        globalSharedUsedSec: 0,
        categorySharedPoolSec: 120,
        categorySharedUsedSec: 0,
        deviceDailyCapSec: 3600,
        deviceDailyUsedSec: 0,
        appDailyCapSec: null,
        appDailyUsedSec: 0,
      },
      privateKeyPem,
      'key-2026-1',
      serverTimeMs,
    );

    expect(verifyCanonicalJson(snapshot.payload, snapshot.signatureB64Url, publicKeyPem)).toBe(true);

    let ledger: LocalUsageLedger = {
      deviceId: 'dev-android-1',
      bootId: 'boot-1',
      lastMonotonicMs: 1000,
      consumedGlobalSec: 0,
      consumedByCategorySec: {},
      consumedDeviceSec: 0,
      consumedByAppSec: {},
      deltas: [],
    };

    // Consume 90s offline (30s ticks) -> still allowed with 30s left (NO 15m offline lockout)
    for (let i = 0; i < 3; i++) {
      const step = consumeOfflineBudget(snapshot, ledger, 30, 'entertainment', 'com.roblox.client', true);
      ledger = step.ledger;
      expect(step.locked).toBe(false);
    }
    const after90 = consumeOfflineBudget(snapshot, ledger, 0, 'entertainment', 'com.roblox.client', true);
    expect(after90.remainingSec).toBe(30);

    // Consume final 30s -> locks precisely at 0
    const after120 = consumeOfflineBudget(snapshot, ledger, 30, 'entertainment', 'com.roblox.client', true);
    expect(after120.remainingSec).toBe(0);
    expect(after120.locked).toBe(true);
  });

  it('preserves consumed offline seconds across device reboot without resetting limit or false lockout', () => {
    const sealed = {
      ledger: {
        deviceId: 'dev-android-1',
        bootId: 'boot-1',
        lastMonotonicMs: 900_000,
        consumedGlobalSec: 1200,
        consumedByCategorySec: { entertainment: 1200 },
        consumedDeviceSec: 1200,
        consumedByAppSec: { 'com.roblox.client': 1200 },
        deltas: [{ seq: 1, deltaSec: 1200, category: 'entertainment', appId: 'com.roblox.client', consumesPool: true }],
      },
      seal: 'sealed-hash-placeholder',
    };

    const restored = restoreSealedOfflineLedger(sealed, 'boot-2-after-reboot', 5_000);
    expect(restored.bootId).toBe('boot-2-after-reboot');
    expect(restored.lastMonotonicMs).toBe(5_000);
    expect(restored.consumedGlobalSec).toBe(1200);
    expect(restored.consumedByCategorySec.entertainment).toBe(1200);
    expect(restored.forceLock).toBe(false);
  });

  it('reconciles dual-device offline overdraft safely to 0 with OFFLINE_OVERDRAFT alert', () => {
    const reconciled = reconcileOfflineUsage(
      {
        globalSharedPoolSec: 3600,
        globalSharedUsedSec: 0,
        categorySharedPoolsSec: { entertainment: 3600 },
        categorySharedUsedSec: { entertainment: 0 },
      },
      [
        { deviceId: 'dev-android-1', seq: 1, deltaSec: 2700, category: 'entertainment', appId: 'roblox', consumesPool: true },
        { deviceId: 'dev-windows-1', seq: 1, deltaSec: 2100, category: 'entertainment', appId: 'minecraft', consumesPool: true },
      ],
    );

    expect(reconciled.remainingByCategorySec.entertainment).toBe(0);
    expect(reconciled.remainingGlobalSec).toBe(0);
    expect(reconciled.overdraftSec).toBe(1200);
    expect(reconciled.alerts.some((a) => a.type === 'OFFLINE_OVERDRAFT')).toBe(true);
  });
});
