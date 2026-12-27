import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  applyQuestReward,
  generateEs256KeyPair,
  redeemShopItem,
  type ChildRpgProfile,
  type ShopItem,
} from '@aegisquest/shared-core';
import type { BindingMode } from './schema.js';
import type { HolidayEntry, HolidayMatchRule } from '../lib/holiday-calendar.js';
import type { HeroAvatarConfig } from '../lib/habitica-and-self-limits.js';
import { generateTotpSecretBase32 } from '../lib/totp.js';

export interface ParentAuditEntry {
  id: string;
  actorEmail: string;
  childId?: string;
  childName?: string;
  actionType: string;
  summarySk: string;
  authMethod: 'GOOGLE' | 'TOTP' | 'PIN' | 'TOKEN' | 'SYSTEM';
  timestamp: string;
}

export interface FamilyRecord {
  familyId: string;
  familyName: string;
  signingPublicKeyPem: string;
  signingPrivateKeyPem: string;
  totpSecret?: string;
  auditLog?: ParentAuditEntry[];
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
  cosmeticGems?: number;
  avatar?: HeroAvatarConfig;
  childSelfDailyLimitMinutes?: number | null;
  heroEnergy?: number;
  miniGamePlaysToday?: number;
  lastMiniGameDate?: string;
  createdAt: string;
}

export type AppCategory =
  | 'VIDEO_GAMES'
  | 'EDUCATIONAL'
  | 'SOCIAL'
  | 'VIDEO_MEDIA'
  | 'BROWSERS'
  | 'TOOLS_CREATIVITY'
  | 'OTHER';

export interface InstalledAppRecord {
  packageName: string;
  label: string;
  category: string;
  appCategory?: AppCategory;
  tags?: string[];
  isSystemApp?: boolean;
  usedMinutesToday?: number;
  lastDetectedAt: string;
}

export interface AppLimitRuleRecord {
  packageName: string;
  label: string;
  category?: string;
  appCategory?: AppCategory;
  tags?: string[];
  blocked: boolean;
  dailyLimitMinutes: number;
  childSelfCapMinutes?: number | null;
  updatedAt: string;
}

export type HabitTrackingMode = 'SIMPLE_CHECK' | 'COUNTER' | 'TIMER_MINUTES';
export type ValuationStatus =
  | 'PENDING_PARENT_VALUATION'
  | 'VALUED_WITH_COINS'
  | 'TRACKING_ONLY'
  | 'REJECTED';
export type HabitWeightTier = 'NONE' | 'LIGHT' | 'MEDIUM' | 'HEAVY';

export interface GoalMilestone {
  id: string;
  title: string;
  done: boolean;
}

export interface HabitGoalRecord {
  habitId: string;
  familyId: string;
  childId: string;
  title: string;
  icon: string;
  kind: 'HABIT' | 'GOAL';
  targetPerWeek: number;
  completedDates: string[];
  streakDays: number;
  createdBy: 'CHILD' | 'PARENT';
  parentNote?: string;
  rewardXp: number;
  rewardCoins: number;
  trackingMode?: HabitTrackingMode;
  targetCount?: number;
  progressToday?: number;
  unitLabel?: string;
  scheduleDays?: number[];
  milestones?: GoalMilestone[];
  currentValue?: number;
  targetValue?: number;
  deadlineIso?: string;
  valuationStatus?: ValuationStatus;
  weightTier?: HabitWeightTier;
  active: boolean;
  createdAt: string;
}

export interface ParentMessageRecord {
  messageId: string;
  familyId: string;
  childId: string;
  text: string;
  createdAt: string;
  acknowledgedAt?: string;
}

export interface CategoryLimitRecord {
  category: AppCategory;
  labelSk: string;
  /** `-1` = unlimited, `0` = blocked, `>0` = daily minute cap */
  dailyLimitMinutes: number;
  blocked: boolean;
  updatedAt: string;
}

export type RoutineCondition =
  | { type: 'TIME_WINDOW'; start: string; end: string }
  | { type: 'DAYS_OF_WEEK'; days: number[] }
  | { type: 'LOCATION_GEOFENCE'; zoneId?: string; zoneName?: string; mode?: 'INSIDE' | 'OUTSIDE' }
  | { type: 'QUEST_OR_REWARD'; minQuestsCompleted?: number; minCoins?: number }
  | { type: 'CALENDAR_DAY'; publicHolidayRule: HolidayMatchRule; schoolHolidayRule: HolidayMatchRule };

export type RoutineAction =
  | { type: 'BLOCK_CATEGORIES'; categories: AppCategory[] }
  | { type: 'ALLOW_ONLY_CATEGORIES'; categories: AppCategory[] }
  | {
      type: 'OVERRIDE_APP_LIMIT';
      packageName: string;
      label?: string;
      blocked: boolean;
      dailyLimitMinutes: number;
    }
  | { type: 'OVERRIDE_CATEGORY_LIMIT'; category: AppCategory; dailyLimitMinutes: number }
  | { type: 'BLOCK_APP_PACKAGES'; packages: string[] }
  | { type: 'ENABLE_SAFE_WEB'; safeSearch?: boolean }
  | { type: 'BLOCK_WEB_DOMAINS'; domains: string[] }
  | { type: 'GRANT_REWARD'; bonusMinutes?: number; coins?: number };

export interface RoutineRecord {
  routineId: string;
  familyId: string;
  name: string;
  icon: string;
  enabled: boolean;
  priority: number;
  conditions: RoutineCondition[];
  actions: RoutineAction[];
  createdAt: string;
  updatedAt: string;
}

export interface WebFilterPolicyRecord {
  enabled: boolean;
  safeSearch: boolean;
  blockedServices: string[];
  blockedDomains: string[];
  allowlistDomains: string[];
  browserMode: BrowserMode;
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
  installedApps?: InstalledAppRecord[];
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
  requiresPhotoProof?: boolean;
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
  proofUrl?: string;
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

export type BrowserMode = 'BLOCKLIST_PLUS_SERVICES' | 'ALLOWLIST_ONLY';

export interface FamilyRulesRecord {
  familyId: string;
  blockedServices: string[];
  browserMode: BrowserMode;
  allowlist: string[];
  allowedApps: string[];
  lockedApps: string[];
  appLimits: AppLimitRuleRecord[];
  categoryLimits?: CategoryLimitRecord[];
  webFilter?: WebFilterPolicyRecord;
  countryCode?: string;
  holidays?: HolidayEntry[];
  updatedAt: string;
}

export interface TimePoolRecord {
  poolId: string;
  familyId: string;
  childId: string;
  category: string;
  dailyLimitMinutes: number;
  weekendLimitMinutes: number;
  bonusMinutesToday: number;
  usedMinutesToday: number;
  updatedAt: string;
}

export interface GeofenceZoneRecord {
  zoneId: string;
  familyId: string;
  name: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  createdAt: string;
}

export interface EnrollTokenRecord {
  code: string;
  familyId: string;
  childId: string;
  platform?: DeviceRecord['platform'];
  bindingMode: BindingMode;
  osSubjectId?: string;
  displayName?: string;
  expiresAt: string;
  usedAt?: string;
  createdAt: string;
}

export interface StoreSnapshot {
  version: 1;
  families: FamilyRecord[];
  users: UserRecord[];
  children: ChildRecord[];
  devices: DeviceRecord[];
  quests: QuestRecord[];
  submissions: QuestSubmissionRecord[];
  rewardItems: RewardItemRecord[];
  rewardLedger: RewardLedgerRecord[];
  locationPings: LocationPingRecord[];
  usageLogs: UsageLogRecord[];
  tamperEvents: TamperEventRecord[];
  proofBlobs: ProofBlobRecord[];
  exceptionRequests: ExceptionRequestRecord[];
  familyRules: FamilyRulesRecord[];
  timePools: TimePoolRecord[];
  geofenceZones: GeofenceZoneRecord[];
  enrollTokens: EnrollTokenRecord[];
  routines?: RoutineRecord[];
  habits?: HabitGoalRecord[];
  parentMessages?: ParentMessageRecord[];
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
  public readonly familyRules = new Map<string, FamilyRulesRecord>();
  public readonly timePools = new Map<string, TimePoolRecord>();
  public readonly geofenceZones = new Map<string, GeofenceZoneRecord>();
  public readonly enrollTokens = new Map<string, EnrollTokenRecord>();
  public readonly routines = new Map<string, RoutineRecord>();
  public readonly habits = new Map<string, HabitGoalRecord>();
  public readonly parentMessages = new Map<string, ParentMessageRecord>();

  createFamily(familyName: string): FamilyRecord {
    const keys = generateEs256KeyPair();
    const family: FamilyRecord = {
      familyId: crypto.randomUUID(),
      familyName,
      signingPublicKeyPem: keys.publicKeyPem,
      signingPrivateKeyPem: keys.privateKeyPem,
      totpSecret: generateTotpSecretBase32(),
      auditLog: [],
      createdAt: new Date().toISOString(),
    };
    this.families.set(family.familyId, family);
    return family;
  }

  appendAuditEntry(
    familyId: string,
    entry: Omit<ParentAuditEntry, 'id' | 'timestamp'>,
  ): ParentAuditEntry | null {
    const family = this.families.get(familyId);
    if (!family) return null;
    if (!Array.isArray(family.auditLog)) family.auditLog = [];
    const created: ParentAuditEntry = {
      id: crypto.randomUUID(),
      ...entry,
      timestamp: new Date().toISOString(),
    };
    family.auditLog.push(created);
    if (family.auditLog.length > 500) {
      family.auditLog.splice(0, family.auditLog.length - 500);
    }
    return created;
  }

  getOrCreateFamilyRules(familyId: string): FamilyRulesRecord {
    let rules = this.familyRules.get(familyId);
    if (!rules) {
      rules = {
        familyId,
        blockedServices: [],
        browserMode: 'BLOCKLIST_PLUS_SERVICES',
        allowlist: [],
        allowedApps: ['Khan Academy', 'Duolingo', 'Scratch', 'Wikipedia'],
        lockedApps: ['TikTok', 'Roblox', 'YouTube Shorts'],
        appLimits: [],
        updatedAt: new Date().toISOString(),
      };
      this.familyRules.set(familyId, rules);
    } else if (!Array.isArray(rules.appLimits)) {
      rules.appLimits = [];
    }
    return rules;
  }

  listTimePoolsForChild(familyId: string, childId: string): TimePoolRecord[] {
    const out: TimePoolRecord[] = [];
    for (const pool of this.timePools.values()) {
      if (pool.familyId === familyId && pool.childId === childId) {
        out.push(pool);
      }
    }
    return out;
  }

  upsertTimePool(params: {
    familyId: string;
    childId: string;
    category: string;
    dailyLimitMinutes?: number;
    weekendLimitMinutes?: number;
    bonusMinutesToday?: number;
    usedMinutesToday?: number;
  }): TimePoolRecord {
    const normalizedCategory = params.category.trim().toUpperCase();
    for (const existing of this.timePools.values()) {
      if (
        existing.familyId === params.familyId &&
        existing.childId === params.childId &&
        existing.category === normalizedCategory
      ) {
        if (typeof params.dailyLimitMinutes === 'number') {
          existing.dailyLimitMinutes = Math.max(0, Math.round(params.dailyLimitMinutes));
        }
        if (typeof params.weekendLimitMinutes === 'number') {
          existing.weekendLimitMinutes = Math.max(0, Math.round(params.weekendLimitMinutes));
        }
        if (typeof params.bonusMinutesToday === 'number') {
          existing.bonusMinutesToday = Math.max(0, Math.round(params.bonusMinutesToday));
        }
        if (typeof params.usedMinutesToday === 'number') {
          existing.usedMinutesToday = Math.max(0, Math.round(params.usedMinutesToday));
        }
        existing.updatedAt = new Date().toISOString();
        return existing;
      }
    }

    const pool: TimePoolRecord = {
      poolId: crypto.randomUUID(),
      familyId: params.familyId,
      childId: params.childId,
      category: normalizedCategory,
      dailyLimitMinutes: Math.max(0, Math.round(params.dailyLimitMinutes ?? 120)),
      weekendLimitMinutes: Math.max(0, Math.round(params.weekendLimitMinutes ?? 180)),
      bonusMinutesToday: Math.max(0, Math.round(params.bonusMinutesToday ?? 0)),
      usedMinutesToday: Math.max(0, Math.round(params.usedMinutesToday ?? 0)),
      updatedAt: new Date().toISOString(),
    };
    this.timePools.set(pool.poolId, pool);
    return pool;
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
      cosmeticGems: 50,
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

    // Automatically credit bonus minutes to SHARED pool when system bonus is applied
    if (result.status === 'APPLIED' && item.kind === 'SYSTEM_BONUS_MINUTES' && item.minutesDelta) {
      const pool = this.upsertTimePool({
        familyId: params.familyId,
        childId: params.childId,
        category: 'SHARED',
      });
      pool.bonusMinutesToday += Math.max(0, Math.round(item.minutesDelta));
      pool.updatedAt = nowIso;
    }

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
      rules: this.familyRules.get(familyId) ?? null,
      timePools: [...this.timePools.values()].filter((p) => p.familyId === familyId),
      geofenceZones: [...this.geofenceZones.values()].filter((z) => z.familyId === familyId),
      routines: [...this.routines.values()].filter((r) => r.familyId === familyId),
      habits: [...this.habits.values()].filter((h) => h.familyId === familyId),
      parentMessages: [...this.parentMessages.values()].filter((m) => m.familyId === familyId),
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
    for (const [id, p] of this.timePools.entries()) {
      if (p.familyId === familyId) this.timePools.delete(id);
    }
    for (const [id, z] of this.geofenceZones.entries()) {
      if (z.familyId === familyId) this.geofenceZones.delete(id);
    }
    for (const [code, t] of this.enrollTokens.entries()) {
      if (t.familyId === familyId) this.enrollTokens.delete(code);
    }
    for (const [id, r] of this.routines.entries()) {
      if (r.familyId === familyId) this.routines.delete(id);
    }
    for (const [id, h] of this.habits.entries()) {
      if (h.familyId === familyId) this.habits.delete(id);
    }
    for (const [id, m] of this.parentMessages.entries()) {
      if (m.familyId === familyId) this.parentMessages.delete(id);
    }
    this.familyRules.delete(familyId);

    this.pruneArray(this.rewardLedger, (r) => r.familyId === familyId);
    this.pruneArray(this.locationPings, (r) => r.familyId === familyId);
    this.pruneArray(this.usageLogs, (r) => r.familyId === familyId);
    this.pruneArray(this.tamperEvents, (r) => r.familyId === familyId);

    this.families.delete(familyId);
    return proofKeysToDelete;
  }

  toSnapshot(): StoreSnapshot {
    return {
      version: 1,
      families: [...this.families.values()],
      users: [...this.users.values()],
      children: [...this.children.values()],
      devices: [...this.devices.values()],
      quests: [...this.quests.values()],
      submissions: [...this.submissions.values()],
      rewardItems: [...this.rewardItems.values()],
      rewardLedger: [...this.rewardLedger],
      locationPings: [...this.locationPings],
      usageLogs: [...this.usageLogs],
      tamperEvents: [...this.tamperEvents],
      proofBlobs: [...this.proofBlobs.values()],
      exceptionRequests: [...this.exceptionRequests.values()],
      familyRules: [...this.familyRules.values()],
      timePools: [...this.timePools.values()],
      geofenceZones: [...this.geofenceZones.values()],
      enrollTokens: [...this.enrollTokens.values()],
      routines: [...this.routines.values()],
      habits: [...this.habits.values()],
      parentMessages: [...this.parentMessages.values()],
    };
  }

  loadSnapshot(snap: Partial<StoreSnapshot>): void {
    this.families.clear();
    this.users.clear();
    this.usersByEmail.clear();
    this.children.clear();
    this.devices.clear();
    this.quests.clear();
    this.submissions.clear();
    this.rewardItems.clear();
    this.rewardLedger.length = 0;
    this.locationPings.length = 0;
    this.usageLogs.length = 0;
    this.tamperEvents.length = 0;
    this.proofBlobs.clear();
    this.exceptionRequests.clear();
    this.familyRules.clear();
    this.timePools.clear();
    this.geofenceZones.clear();
    this.enrollTokens.clear();
    this.routines.clear();
    this.habits.clear();
    this.parentMessages.clear();

    for (const f of snap.families ?? []) this.families.set(f.familyId, f);
    for (const u of snap.users ?? []) {
      this.users.set(u.userId, u);
      this.usersByEmail.set(u.email.trim().toLowerCase(), u.userId);
    }
    for (const c of snap.children ?? []) this.children.set(c.childId, c);
    for (const d of snap.devices ?? []) this.devices.set(d.deviceId, d);
    for (const q of snap.quests ?? []) this.quests.set(q.questId, q);
    for (const s of snap.submissions ?? []) this.submissions.set(s.submissionId, s);
    for (const i of snap.rewardItems ?? []) this.rewardItems.set(i.id, i);
    for (const l of snap.rewardLedger ?? []) this.rewardLedger.push(l);
    for (const p of snap.locationPings ?? []) this.locationPings.push(p);
    for (const u of snap.usageLogs ?? []) this.usageLogs.push(u);
    for (const t of snap.tamperEvents ?? []) this.tamperEvents.push(t);
    for (const b of snap.proofBlobs ?? []) this.proofBlobs.set(b.storageKey, b);
    for (const e of snap.exceptionRequests ?? []) this.exceptionRequests.set(e.exceptionId, e);
    for (const r of snap.familyRules ?? []) {
      this.familyRules.set(r.familyId, {
        ...r,
        appLimits: Array.isArray(r.appLimits) ? r.appLimits : [],
      });
    }
    for (const tp of snap.timePools ?? []) this.timePools.set(tp.poolId, tp);
    for (const z of snap.geofenceZones ?? []) this.geofenceZones.set(z.zoneId, z);
    for (const et of snap.enrollTokens ?? []) this.enrollTokens.set(et.code, et);
    for (const rt of snap.routines ?? []) this.routines.set(rt.routineId, rt);
    for (const hb of snap.habits ?? []) this.habits.set(hb.habitId, hb);
    for (const pm of snap.parentMessages ?? []) this.parentMessages.set(pm.messageId, pm);
  }

  save(): void {
    // No-op for pure in-memory store; overridden by LocalFileStore.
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

/**
 * Atomic JSON file-backed store. Writes to a temporary sibling file and renames
 * over the target path so crashes never leave a half-written JSON database.
 */
export class LocalFileStore extends AegisStore {
  public readonly filePath: string;

  constructor(filePath: string) {
    super();
    this.filePath = path.resolve(filePath);
    this.load();
  }

  load(): boolean {
    try {
      if (!fs.existsSync(this.filePath)) return false;
      const raw = fs.readFileSync(this.filePath, 'utf8');
      if (!raw.trim()) return false;
      const parsed = JSON.parse(raw) as Partial<StoreSnapshot>;
      this.loadSnapshot(parsed);
      return true;
    } catch {
      return false;
    }
  }

  override save(): void {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.filePath}.${process.pid}.${crypto.randomUUID()}.tmp`;
    const serialized = JSON.stringify(this.toSnapshot(), null, 2);
    fs.writeFileSync(tmpPath, serialized, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, this.filePath);
  }
}
