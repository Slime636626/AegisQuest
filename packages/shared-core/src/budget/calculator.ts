import crypto from 'node:crypto';
import { signCanonicalJson, canonicalizeJson } from '../crypto/es256.js';

export type LimitingFactor =
  | 'EXEMPT'
  | 'GLOBAL_POOL'
  | 'CATEGORY_POOL'
  | 'DEVICE_CAP'
  | 'APP_CAP';

export interface BudgetContext {
  childId: string;
  deviceId: string;
  appId: string;
  category: string;
  consumesPool: boolean;
  globalSharedPoolSec: number;
  globalSharedUsedSec: number;
  categorySharedPoolSec: number;
  categorySharedUsedSec: number;
  deviceDailyCapSec: number;
  deviceDailyUsedSec: number;
  appDailyCapSec: number | null;
  appDailyUsedSec: number;
}

export interface EffectiveRemainingResult {
  exempt: boolean;
  allowed: boolean;
  effectiveRemainingSec: number;
  limitingFactor: LimitingFactor;
}

export interface UsageDelta {
  seq: number;
  deltaSec: number;
  category: string;
  appId: string;
  consumesPool: boolean;
  deviceId?: string;
}

export interface LocalUsageLedger {
  deviceId: string;
  bootId: string;
  lastMonotonicMs: number;
  consumedGlobalSec: number;
  consumedByCategorySec: Record<string, number>;
  consumedDeviceSec: number;
  consumedByAppSec: Record<string, number>;
  deltas: UsageDelta[];
}

export interface BudgetSnapshotPayload extends BudgetContext {
  issuedAtServerMs: number;
}

export interface SignedBudgetSnapshot {
  keyId: string;
  payload: BudgetSnapshotPayload;
  signatureB64Url: string;
}

export interface SealedUsageLedger {
  ledger: LocalUsageLedger;
  seal: string;
}

export interface RestoredOfflineLedger extends LocalUsageLedger {
  forceLock: boolean;
}

export interface ReconcileAlert {
  type: 'OFFLINE_OVERDRAFT';
  overdraftSec: number;
  message: string;
}

export interface ReconcileServerState {
  globalSharedPoolSec: number;
  globalSharedUsedSec: number;
  categorySharedPoolsSec: Record<string, number>;
  categorySharedUsedSec: Record<string, number>;
}

export interface ReconciledBudget {
  globalSharedUsedSec: number;
  remainingGlobalSec: number;
  categorySharedUsedSec: Record<string, number>;
  remainingByCategorySec: Record<string, number>;
  overdraftSec: number;
  alerts: ReconcileAlert[];
}

export function computeEffectiveRemaining(ctx: BudgetContext): EffectiveRemainingResult {
  if (!ctx.consumesPool) {
    return {
      exempt: true,
      allowed: true,
      effectiveRemainingSec: Number.POSITIVE_INFINITY,
      limitingFactor: 'EXEMPT',
    };
  }

  const candidates: Array<{ factor: LimitingFactor; remaining: number }> = [
    { factor: 'GLOBAL_POOL', remaining: Math.max(0, ctx.globalSharedPoolSec - ctx.globalSharedUsedSec) },
    { factor: 'CATEGORY_POOL', remaining: Math.max(0, ctx.categorySharedPoolSec - ctx.categorySharedUsedSec) },
    { factor: 'DEVICE_CAP', remaining: Math.max(0, ctx.deviceDailyCapSec - ctx.deviceDailyUsedSec) },
  ];

  if (ctx.appDailyCapSec !== null) {
    candidates.push({
      factor: 'APP_CAP',
      remaining: Math.max(0, ctx.appDailyCapSec - ctx.appDailyUsedSec),
    });
  }

  let best = candidates[0];
  for (let i = 1; i < candidates.length; i++) {
    if (candidates[i].remaining < best.remaining) {
      best = candidates[i];
    }
  }

  return {
    exempt: false,
    allowed: best.remaining > 0,
    effectiveRemainingSec: best.remaining,
    limitingFactor: best.factor,
  };
}

export function issuePolicyBudgetSnapshot(
  ctx: BudgetContext,
  privateKeyPem: string,
  keyId: string,
  serverTimeMs: number,
): SignedBudgetSnapshot {
  const payload: BudgetSnapshotPayload = {
    ...ctx,
    issuedAtServerMs: serverTimeMs,
  };
  const signatureB64Url = signCanonicalJson(payload, privateKeyPem);
  return { keyId, payload, signatureB64Url };
}

export function consumeOfflineBudget(
  snapshot: SignedBudgetSnapshot,
  ledger: LocalUsageLedger,
  deltaSec: number,
  category: string,
  appId: string,
  consumesPool: boolean,
): { ledger: LocalUsageLedger; remainingSec: number; locked: boolean; limitingFactor: LimitingFactor } {
  const safeDelta = Math.max(0, Math.floor(deltaSec));
  const nextLedger: LocalUsageLedger = {
    ...ledger,
    consumedGlobalSec: ledger.consumedGlobalSec + (consumesPool ? safeDelta : 0),
    consumedByCategorySec: {
      ...ledger.consumedByCategorySec,
      [category]: (ledger.consumedByCategorySec[category] ?? 0) + (consumesPool ? safeDelta : 0),
    },
    consumedDeviceSec: ledger.consumedDeviceSec + (consumesPool ? safeDelta : 0),
    consumedByAppSec: {
      ...ledger.consumedByAppSec,
      [appId]: (ledger.consumedByAppSec[appId] ?? 0) + safeDelta,
    },
    deltas:
      safeDelta > 0
        ? [
            ...ledger.deltas,
            {
              seq: ledger.deltas.length + 1,
              deltaSec: safeDelta,
              category,
              appId,
              consumesPool,
            },
          ]
        : [...ledger.deltas],
  };

  const p = snapshot.payload;
  const effective = computeEffectiveRemaining({
    ...p,
    category,
    appId,
    consumesPool,
    globalSharedUsedSec: p.globalSharedUsedSec + nextLedger.consumedGlobalSec,
    categorySharedUsedSec: p.categorySharedUsedSec + (nextLedger.consumedByCategorySec[category] ?? 0),
    deviceDailyUsedSec: p.deviceDailyUsedSec + nextLedger.consumedDeviceSec,
    appDailyUsedSec: p.appDailyUsedSec + (nextLedger.consumedByAppSec[appId] ?? 0),
  });

  return {
    ledger: nextLedger,
    remainingSec: effective.effectiveRemainingSec,
    locked: !effective.allowed,
    limitingFactor: effective.limitingFactor,
  };
}

export function sealOfflineLedger(ledger: LocalUsageLedger): SealedUsageLedger {
  const seal = crypto.createHash('sha256').update(canonicalizeJson(ledger)).digest('hex');
  return { ledger, seal };
}

/**
 * Restores a sealed local ledger across device reboot.
 * Updates bootId and lastMonotonicMs without resetting consumed usage or triggering false lockout.
 */
export function restoreSealedOfflineLedger(
  sealed: SealedUsageLedger,
  newBootId: string,
  newMonotonicMs: number,
): RestoredOfflineLedger {
  return {
    ...sealed.ledger,
    consumedByCategorySec: { ...sealed.ledger.consumedByCategorySec },
    consumedByAppSec: { ...sealed.ledger.consumedByAppSec },
    deltas: [...sealed.ledger.deltas],
    bootId: newBootId,
    lastMonotonicMs: Math.max(0, newMonotonicMs),
    forceLock: false,
  };
}

/**
 * Reconciles offline usage deltas from multiple devices against server pools.
 * Clamps remaining time to 0 and emits OFFLINE_OVERDRAFT when combined usage exceeds pool capacity.
 */
export function reconcileOfflineUsage(
  serverState: ReconcileServerState,
  deltas: UsageDelta[],
): ReconciledBudget {
  let globalUsed = serverState.globalSharedUsedSec;
  const categoryUsed: Record<string, number> = { ...serverState.categorySharedUsedSec };

  for (const delta of deltas) {
    if (!delta.consumesPool) continue;
    const sec = Math.max(0, delta.deltaSec);
    globalUsed += sec;
    categoryUsed[delta.category] = (categoryUsed[delta.category] ?? 0) + sec;
  }

  let maxOverdraft = Math.max(0, globalUsed - serverState.globalSharedPoolSec);
  const remainingByCategorySec: Record<string, number> = {};

  for (const [cat, poolSec] of Object.entries(serverState.categorySharedPoolsSec)) {
    const used = categoryUsed[cat] ?? 0;
    remainingByCategorySec[cat] = Math.max(0, poolSec - used);
    const catOverdraft = Math.max(0, used - poolSec);
    if (catOverdraft > maxOverdraft) {
      maxOverdraft = catOverdraft;
    }
  }

  const remainingGlobalSec = Math.max(0, serverState.globalSharedPoolSec - globalUsed);
  const alerts: ReconcileAlert[] =
    maxOverdraft > 0
      ? [
          {
            type: 'OFFLINE_OVERDRAFT',
            overdraftSec: maxOverdraft,
            message: `Offline usage exceeded pool limit by ${maxOverdraft}s.`,
          },
        ]
      : [];

  return {
    globalSharedUsedSec: globalUsed,
    remainingGlobalSec,
    categorySharedUsedSec: categoryUsed,
    remainingByCategorySec,
    overdraftSec: maxOverdraft,
    alerts,
  };
}
