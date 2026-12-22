import crypto from 'node:crypto';
import {
  applyQuestReward,
  generateEs256KeyPair,
  redeemShopItem,
  type ChildRpgProfile,
  type ShopItem,
} from '@aegisquest/shared-core';
import type { BindingMode } from './schema.js';

export interface FamilyRecord {
  familyId: string;
  familyName: string;
  signingPublicKeyPem: string;
  signingPrivateKeyPem: string;
  createdAt: string;
}

export interface UserRecord {
  userId: string;
  familyId: string;
  email: string;
  passwordHash: string;
  role: 'PARENT' | 'CHILD';
  pushToken?: string;
  createdAt: string;
}

export interface ChildRecord extends ChildRpgProfile {
  familyId: string;
  name: string;
  age: number;
  createdAt: string;
}

export interface DeviceRecord {
  deviceId: string;
  familyId: string;
  childId: string;
  platform: 'ANDROID' | 'IOS' | 'WINDOWS' | 'MACOS' | 'LINUX' | 'CHROMEOS' | 'TV';
  bindingMode: BindingMode;
  osSubjectId?: string;
  displayName: string;
  publicKeyPem?: string;
  lastSyncAt?: string;
  createdAt: string;
}

export interface QuestRecord {
  questId: string;
  familyId: string;
  childId: string;
  title: string;
  type: 'CHORE' | 'HOMEWORK' | 'READING' | 'EXERCISE' | 'HABIT';
  xpReward: number;
  coinsReward: number;
  active: boolean;
  createdAt: string;
}

export type SubmissionStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface QuestSubmissionRecord {
  submissionId: string;
  familyId: string;
  questId: string;
  childId: string;
  status: SubmissionStatus;
  note?: string;
  proofStorageKey?: string;
  proofMime?: string;
  proofCreatedAt?: string;
  reviewerUserId?: string;
  reviewComment?: string;
  submittedAt: string;
  reviewedAt?: string;
}

export interface RewardItemRecord extends ShopItem {
  familyId: string;
}

export interface RewardLedgerRecord {
  ledgerId: string;
  familyId: string;
  childId: string;
  itemId: string;
  status: 'APPLIED' | 'PENDING_PARENT' | 'REJECTED';
  coinsSpent: number;
  redeemedAt: string;
}

export interface LocationPingRecord {
  pingId: string;
  familyId: string;
  childId: string;
  lat: number;
  lng: number;
  accuracyMeters?: number;
  recordedAt: string;
}

export interface UsageLogRecord {
  entryId: string;
  familyId: string;
  childId: string;
  deviceId: string;
  category: string;
  minutesDelta: number;
  recordedAt: string;
}

export interface TamperEventRecord {
  eventId: string;
  familyId: string;
  deviceId: string;
  eventType: string;
  severity: 'INFO' | 'WARN' | 'CRITICAL';
  details: Record<string, unknown>;
  recordedAt: string;
}

export interface ExceptionRequestRecord {
  exceptionId: string;
  familyId: string;
  childId: string;
  deviceId?: string;
  reason: string;
  requestedMinutes: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  reviewedAt?: string;
}

export interface ProofBlobRecord {
  storageKey: string;
  familyId: string;
  submissionId: string;
  mime: string;
  createdAt: string;
}

export class AegisStore {
  public readonly families = new Map<string, FamilyRecord>();
  public readonly users = new Map<string, UserRecord>();
  public readonly usersByEmail = new Map<string, string>();
  public readonly children = new Map<string, ChildRecord>();
  public readonly devices = new Map<string, DeviceRecord>();
  public readonly quests = new Map<string, QuestRecord>();
  public readonly submissions = new Map<string, QuestSubmissionRecord>();
  public readonly rewardItems = new Map<string, RewardItemRecord>();
  public readonly rewardLedger: RewardLedgerRecord[] = [];
  public readonly locationPings: LocationPingRecord[] = [];
  public readonly usageLogs: UsageLogRecord[] = [];
  public readonly tamperEvents: TamperEventRecord[] = [];
  public readonly proofBlobs = new Map<string, ProofBlobRecord>();
  public readonly exceptionRequests = new Map<string, ExceptionRequestRecord>();

  createFamily(familyName: string): FamilyRecord {
    const keys = generateEs256KeyPair();
    const family: FamilyRecord = {
      familyId: crypto.randomUUID(),
      familyName,
      signingPublicKeyPem: keys.publicKeyPem,
      signingPrivateKeyPem: keys.privateKeyPem,
      createdAt: new Date().toISOString(),
    };
    this.families.set(family.familyId, family);
    return family;
  }

  createUser(params: {
    familyId: string;
    email: string;
    passwordHash: string;
    role: 'PARENT' | 'CHILD';
    pushToken?: string;
  }): UserRecord {
    const normalizedEmail = params.email.trim().toLowerCase();
    const user: UserRecord = {
      userId: crypto.randomUUID(),
      familyId: params.familyId,
      email: normalizedEmail,
      passwordHash: params.passwordHash,
      role: params.role,
      pushToken: params.pushToken,
      createdAt: new Date().toISOString(),
    };
    this.users.set(user.userId, user);
    this.usersByEmail.set(normalizedEmail, user.userId);
    return user;
  }

  findUserByEmail(email: string): UserRecord | undefined {
    const id = this.usersByEmail.get(email.trim().toLowerCase());
    return id ? this.users.get(id) : undefined;
  }

  listParents(familyId: string): UserRecord[] {
    const out: UserRecord[] = [];
    for (const u of this.users.values()) {
      if (u.familyId === familyId && u.role === 'PARENT') out.push(u);
    }
    return out;
  }

  createChild(params: { familyId: string; name: string; age: number }): ChildRecord {
    const child: ChildRecord = {
      childId: crypto.randomUUID(),
      familyId: params.familyId,
      name: params.name,
      age: params.age,
      xp: 0,
      level: 1,
      coins: 0,
      streakDays: 0,
      lastQuestDate: null,
      badges: [],
      createdAt: new Date().toISOString(),
    };
    this.children.set(child.childId, child);
    return child;
  }

  /**
   * Atomically transitions a quest submission from PENDING -> APPROVED/REJECTED.
   * Because the check-and-set executes synchronously with zero await points,
   * concurrent Promise.all requests from co-parents yield exactly one ok:true
   * and all subsequent callers receive conflict:true (HTTP 409).
   */
  reviewSubmissionAtomic(params: {
    familyId: string;
    questId: string;
    submissionId: string;
    reviewerUserId: string;
    decision: 'APPROVE' | 'REJECT';
    comment?: string;
    nowIso?: string;
  }):
    | { ok: true; submission: QuestSubmissionRecord; child: ChildRecord; leveledUp: boolean }
    | { ok: false; code: 'NOT_FOUND' | 'CONFLICT'; status?: SubmissionStatus } {
    const sub = this.submissions.get(params.submissionId);
    if (!sub || sub.familyId !== params.familyId || sub.questId !== params.questId) {
      return { ok: false, code: 'NOT_FOUND' };
    }
    if (sub.status !== 'PENDING') {
      return { ok: false, code: 'CONFLICT', status: sub.status };
    }

    const nowIso = params.nowIso ?? new Date().toISOString();
    sub.status = params.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    sub.reviewerUserId = params.reviewerUserId;
    sub.reviewComment = params.comment;
    sub.reviewedAt = nowIso;

    const child = this.children.get(sub.childId);
    const quest = this.quests.get(sub.questId);
    if (!child || !quest) {
      return { ok: false, code: 'NOT_FOUND' };
    }

    let leveledUp = false;
    if (params.decision === 'APPROVE') {
      const reward = applyQuestReward(child, {
        xpDelta: quest.xpReward,
        coinsDelta: quest.coinsReward,
        completedAtIso: nowIso,
      });
      child.xp = reward.profile.xp;
      child.level = reward.profile.level;
      child.coins = reward.profile.coins;
      child.streakDays = reward.profile.streakDays;
      child.lastQuestDate = reward.profile.lastQuestDate;
      child.badges = reward.profile.badges;
      leveledUp = reward.leveledUp;
    }

    return { ok: true, submission: sub, child, leveledUp };
  }

  redeemRewardAtomic(params: {
    familyId: string;
    childId: string;
    itemId: string;
    nowIso?: string;
  }):
    | { ok: true; status: 'APPLIED' | 'PENDING_PARENT'; remainingCoins: number; ledger: RewardLedgerRecord }
    | { ok: false; code: 'NOT_FOUND' | 'INSUFFICIENT_COINS' | 'DAILY_CAP_REACHED'; remainingCoins?: number } {
    const child = this.children.get(params.childId);
    const item = this.rewardItems.get(params.itemId);
    if (!child || child.familyId !== params.familyId || !item || item.familyId !== params.familyId) {
      return { ok: false, code: 'NOT_FOUND' };
    }

    const nowIso = params.nowIso ?? new Date().toISOString();
    const today = nowIso.slice(0, 10);
    const redeemedTodayCount = this.rewardLedger.filter(
      (l) =>
        l.familyId === params.familyId &&
        l.childId === params.childId &&
        l.itemId === params.itemId &&
        l.redeemedAt.slice(0, 10) === today &&
        l.status !== 'REJECTED',
    ).length;

    const result = redeemShopItem({
      coins: child.coins,
      redeemedTodayCount,
      item,
    });

    if (!result.ok || !result.status) {
      return {
        ok: false,
        code: result.reason ?? 'INSUFFICIENT_COINS',
        remainingCoins: result.remainingCoins,
      };
    }

    child.coins = result.remainingCoins;
    const ledger: RewardLedgerRecord = {
      ledgerId: crypto.randomUUID(),
      familyId: params.familyId,
      childId: params.childId,
      itemId: params.itemId,
      status: result.status,
      coinsSpent: item.costCoins,
      redeemedAt: nowIso,
    };
    this.rewardLedger.push(ledger);

    return { ok: true, status: result.status, remainingCoins: result.remainingCoins, ledger };
  }

  exportFamilyData(familyId: string): Record<string, unknown> {
    return {
      family: (() => {
        const f = this.families.get(familyId);
        if (!f) return null;
        return {
          familyId: f.familyId,
          familyName: f.familyName,
          signingPublicKeyPem: f.signingPublicKeyPem,
          createdAt: f.createdAt,
        };
      })(),
      users: [...this.users.values()]
        .filter((u) => u.familyId === familyId)
        .map(({ passwordHash: _pw, ...rest }) => rest),
      children: [...this.children.values()].filter((c) => c.familyId === familyId),
      devices: [...this.devices.values()].filter((d) => d.familyId === familyId),
      quests: [...this.quests.values()].filter((q) => q.familyId === familyId),
      questSubmissions: [...this.submissions.values()].filter((s) => s.familyId === familyId),
      rewardItems: [...this.rewardItems.values()].filter((i) => i.familyId === familyId),
      rewardLedger: this.rewardLedger.filter((l) => l.familyId === familyId),
      locationPings: this.locationPings.filter((p) => p.familyId === familyId),
      usageLogs: this.usageLogs.filter((u) => u.familyId === familyId),
      tamperEvents: this.tamperEvents.filter((t) => t.familyId === familyId),
      exceptionRequests: [...this.exceptionRequests.values()].filter((e) => e.familyId === familyId),
    };
  }

  eraseFamilyData(familyId: string): string[] {
    const proofKeysToDelete: string[] = [];

    for (const [k, blob] of this.proofBlobs.entries()) {
      if (blob.familyId === familyId) {
        proofKeysToDelete.push(k);
        this.proofBlobs.delete(k);
      }
    }

    for (const [id, u] of this.users.entries()) {
      if (u.familyId === familyId) {
        this.usersByEmail.delete(u.email);
        this.users.delete(id);
      }
    }
    for (const [id, c] of this.children.entries()) {
      if (c.familyId === familyId) this.children.delete(id);
    }
    for (const [id, d] of this.devices.entries()) {
      if (d.familyId === familyId) this.devices.delete(id);
    }
    for (const [id, q] of this.quests.entries()) {
      if (q.familyId === familyId) this.quests.delete(id);
    }
    for (const [id, s] of this.submissions.entries()) {
      if (s.familyId === familyId) this.submissions.delete(id);
    }
    for (const [id, i] of this.rewardItems.entries()) {
      if (i.familyId === familyId) this.rewardItems.delete(id);
    }
    for (const [id, e] of this.exceptionRequests.entries()) {
      if (e.familyId === familyId) this.exceptionRequests.delete(id);
    }

    this.pruneArray(this.rewardLedger, (r) => r.familyId === familyId);
    this.pruneArray(this.locationPings, (r) => r.familyId === familyId);
    this.pruneArray(this.usageLogs, (r) => r.familyId === familyId);
    this.pruneArray(this.tamperEvents, (r) => r.familyId === familyId);

    this.families.delete(familyId);
    return proofKeysToDelete;
  }

  private pruneArray<T>(arr: T[], shouldRemove: (item: T) => boolean): number {
    let removed = 0;
    for (let i = arr.length - 1; i >= 0; i--) {
      if (shouldRemove(arr[i])) {
        arr.splice(i, 1);
        removed += 1;
      }
    }
    return removed;
  }
}
