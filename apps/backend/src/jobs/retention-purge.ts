import type { IBlobStorage } from '../ports/index.js';
import type { AegisStore } from '../db/store.js';

export const RETENTION_DAYS = 30;
const DAY_MS = 86_400_000;

export interface RetentionPurgeContext {
  store: AegisStore;
  storage: IBlobStorage;
}

export interface RetentionPurgeResult {
  deletedLocationPings: number;
  deletedProofBlobs: number;
  deletedUsageLogs: number;
  deletedTamperEvents: number;
}

/**
 * Purges privacy-sensitive telemetry older than 30 days:
 * - location_pings
 * - quest proof blobs (from object storage + metadata)
 * - usage_ledger detailed logs
 * - tamper_events
 *
 * Preserves child profiles, XP, levels, coins, streaks, badges, and rules.
 */
export async function runRetentionPurge(
  ctx: RetentionPurgeContext,
  now: Date = new Date(),
): Promise<RetentionPurgeResult> {
  const cutoffMs = now.getTime() - RETENTION_DAYS * DAY_MS;
  const { store, storage } = ctx;

  let deletedLocationPings = 0;
  for (let i = store.locationPings.length - 1; i >= 0; i--) {
    if (Date.parse(store.locationPings[i].recordedAt) < cutoffMs) {
      store.locationPings.splice(i, 1);
      deletedLocationPings += 1;
    }
  }

  let deletedUsageLogs = 0;
  for (let i = store.usageLogs.length - 1; i >= 0; i--) {
    if (Date.parse(store.usageLogs[i].recordedAt) < cutoffMs) {
      store.usageLogs.splice(i, 1);
      deletedUsageLogs += 1;
    }
  }

  let deletedTamperEvents = 0;
  for (let i = store.tamperEvents.length - 1; i >= 0; i--) {
    if (Date.parse(store.tamperEvents[i].recordedAt) < cutoffMs) {
      store.tamperEvents.splice(i, 1);
      deletedTamperEvents += 1;
    }
  }

  let deletedProofBlobs = 0;
  for (const [key, blob] of store.proofBlobs.entries()) {
    if (Date.parse(blob.createdAt) < cutoffMs) {
      await storage.delete(key);
      store.proofBlobs.delete(key);
      const sub = store.submissions.get(blob.submissionId);
      if (sub && sub.proofStorageKey === key) {
        sub.proofStorageKey = undefined;
        sub.proofMime = undefined;
      }
      deletedProofBlobs += 1;
    }
  }

  return {
    deletedLocationPings,
    deletedProofBlobs,
    deletedUsageLogs,
    deletedTamperEvents,
  };
}
