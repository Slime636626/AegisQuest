/**
 * Bidirectional adapter between Android's AegisLocalStore `stateJson` schema
 * (stored in Firestore `families/{familyId}`) and Web `GuardState`.
 *
 * Every mutation preserves ALL Android-only fields (`avatar`, `cosmeticGems`,
 * `heroEnergy`, `miniGamePlaysToday`, `holidays`, `schedules`, `geofences`,
 * `totpSecret`, `auditLog`, `alerts`, `pairedChildUids`, etc.).
 */

import type { Locale } from '@shared-core/i18n';
import {
  type AppLimitRule,
  type AskParentItem,
  type CategoryLimit,
  type ChildProfile,
  type GuardState,
  type HabitGoalItem,
  type HabitWeightTier,
  type InstalledAppInfo,
  type ParentAuditEntry,
  type ParentMessageItem,
  type QuestProofItem,
  type Routine,
  type WebFilterPolicy,
  buildDefaultCategoryLimits,
} from './guard-logic';
import { generateTotpSecretBase32 } from './totp';

export type RawAndroidFamilyState = Record<string, unknown>;

function asArr(v: unknown): Record<string, unknown>[] {
  return Array.isArray(v) ? (v as Record<string, unknown>[]) : [];
}

function asObj(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

export function createInitialAndroidFamily(
  uid: string,
  email: string,
  familyName: string,
  childName?: string,
  childAge = 10,
): RawAndroidFamilyState {
  const now = Date.now();
  const childId = childName?.trim() ? `child-${now}` : '';
  const children = childName?.trim()
    ? [
        {
          id: childId,
          name: childName.trim(),
          age: Math.max(1, Math.min(21, childAge)),
          dailyLimitMinutes: 120,
          usedMinutesToday: 0,
          usedSecondsToday: 0,
          coins: 0,
          cosmeticGems: 50,
          xp: 0,
          level: 1,
          streakDays: 0,
          heroEnergy: 2,
          miniGamePlaysToday: 0,
          avatar: {
            baseClass: 'EXPLORER',
            equippedOutfit: 'outfit_explorer',
            equippedPet: 'pet_fox',
            ownedCosmeticIds: ['outfit_explorer', 'pet_fox'],
          },
        },
      ]
    : [];

  return {
    familyId: uid,
    ownerUid: uid,
    familyName: familyName.trim() || 'Family',
    parentEmail: email.trim().toLowerCase(),
    coParentEmails: [],
    pairedChildUids: [],
    totpSecret: generateTotpSecretBase32(),
    children,
    appRules: [],
    categoryLimits: buildDefaultCategoryLimits(),
    webFilter: {
      enabled: true,
      safeSearch: true,
      blockedServices: [],
      blockedDomains: [],
      allowlistDomains: [],
      browserMode: 'BLOCKLIST_PLUS_SERVICES',
    },
    routines: [],
    quests: [],
    habits: [],
    alerts: [],
    parentMessages: [],
    auditLog: [],
    geofences: [],
    holidays: [],
    schedules: [],
    countryCode: 'SK',
    updatedAtMs: now,
  };
}

export function androidStateToGuardState(
  raw: RawAndroidFamilyState,
  locale: Locale = 'sk',
): GuardState {
  const rawChildren = asArr(raw.children);
  const children: ChildProfile[] = rawChildren.map((c, idx) => {
    const id = String(c.id ?? c.childId ?? `child-${idx}`);
    const limit = Number(c.dailyLimitMinutes ?? 120);
    const used = Number(c.usedMinutesToday ?? 0);
    const avatar = asObj(c.avatar);
    return {
      id,
      name: String(c.name ?? 'Child'),
      age: Number(c.age ?? 10),
      zone: String(c.zone ?? '—'),
      sharedPool: { usedMinutes: used, limitMinutes: limit > 0 ? limit : 120 },
      devices: asArr(c.devices).map((d, di) => ({
        id: String(d.deviceId ?? d.id ?? `dev-${idx}-${di}`),
        name: String(d.name ?? 'Android Device'),
        platform: 'android',
        online: Boolean(d.online ?? true),
        lastSeen: String(d.lastSeen ?? '—'),
        devicePool: {
          usedMinutes: Number(d.usedMinutesToday ?? 0),
          limitMinutes: Number(d.dailyLimitMinutes ?? limit),
        },
        offlineOverdraftMinutes: 0,
      })),
      coins: typeof c.coins === 'number' ? c.coins : 0,
      cosmeticGems: typeof c.cosmeticGems === 'number' ? c.cosmeticGems : 50,
      childSelfDailyLimitMinutes:
        typeof c.childSelfDailyLimitMinutes === 'number' ? c.childSelfDailyLimitMinutes : null,
      avatarClass: typeof avatar.baseClass === 'string' ? avatar.baseClass : undefined,
    };
  });

  const childrenById = new Map<string, string>(children.map((c) => [c.id, c.name]));

  const rawAppRules = asArr(raw.appRules);
  const installedApps: InstalledAppInfo[] = rawAppRules.map((r) => ({
    packageName: String(r.packageName ?? ''),
    label: String(r.label ?? r.packageName ?? ''),
    category: String(r.category ?? r.appCategory ?? 'App'),
    usedMinutesToday: Number(r.usedMinutesToday ?? 0),
    isSystemApp: Boolean(r.isSystemApp ?? false),
  }));
  const appLimits: AppLimitRule[] = rawAppRules.map((r) => ({
    packageName: String(r.packageName ?? ''),
    label: String(r.label ?? r.packageName ?? ''),
    category: String(r.category ?? r.appCategory ?? 'App'),
    blocked: Boolean(r.blocked),
    dailyLimitMinutes: Number(r.dailyCapMinutes ?? r.dailyLimitMinutes ?? 60),
    childSelfCapMinutes: typeof r.childSelfCapMinutes === 'number' ? r.childSelfCapMinutes : null,
  }));

  const wf = asObj(raw.webFilter);
  const webFilter: WebFilterPolicy = {
    enabled: wf.enabled !== false,
    safeSearch: wf.safeSearch !== false,
    blockedServices: Array.isArray(wf.blockedServices) ? wf.blockedServices.map(String) : [],
    blockedDomains: Array.isArray(wf.blockedDomains) ? wf.blockedDomains.map(String) : [],
    allowlistDomains: Array.isArray(wf.allowlistDomains) ? wf.allowlistDomains.map(String) : [],
    browserMode:
      wf.browserMode === 'ALLOWLIST_ONLY' ? 'ALLOWLIST_ONLY' : 'BLOCKLIST_PLUS_SERVICES',
  };

  const defaults = buildDefaultCategoryLimits();
  const categoryLimits: CategoryLimit[] = Array.isArray(raw.categoryLimits) && raw.categoryLimits.length > 0
    ? asArr(raw.categoryLimits).map((cl) => {
        const def = defaults.find((d) => d.category === String(cl.category));
        return {
          category: String(cl.category ?? 'OTHER') as CategoryLimit['category'],
          labelSk: String(cl.labelSk ?? def?.labelSk ?? 'Ostatné'),
          labelEn: String(def?.labelEn ?? 'Other'),
          dailyLimitMinutes: Number(cl.dailyLimitMinutes ?? 60),
          blocked: Boolean(cl.blocked),
        };
      })
    : defaults;

  const questProofs: QuestProofItem[] = asArr(raw.quests)
    .filter((q) => String(q.status ?? '').toUpperCase() === 'PENDING_APPROVAL')
    .map((q, idx) => ({
      id: String(q.id ?? q.questId ?? `q-${idx}`),
      questId: String(q.id ?? q.questId ?? `q-${idx}`),
      childName: childrenById.get(String(q.childId ?? '')) ?? 'Child',
      title: String(q.title ?? 'Quest'),
      questType: 'CHORE',
      rewardCoins: Number(q.rewardCoins ?? q.coinsReward ?? 0),
      rewardMinutes: Number(q.rewardMinutes ?? 0),
      proofCaption: String(q.note ?? ''),
      proofDataUrl:
        typeof q.proofDataUrl === 'string'
          ? q.proofDataUrl
          : typeof q.proofBase64 === 'string' && q.proofBase64.length > 0
            ? q.proofBase64.startsWith('data:')
              ? q.proofBase64
              : `data:image/jpeg;base64,${q.proofBase64}`
            : undefined,
      requiresPhotoProof: q.requiresPhotoProof !== false,
      submittedAt: String(q.submittedAt ?? 'Now').slice(0, 16),
      status: 'pending',
      parentComment: '',
    }));

  const askRequests: AskParentItem[] = asArr(raw.alerts)
    .filter((a) => String(a.type ?? '').toUpperCase() === 'TIME_REQUEST' && !a.resolved)
    .map((a, idx) => ({
      id: String(a.id ?? `tr-${idx}`),
      childName: childrenById.get(String(a.childId ?? '')) ?? 'Child',
      appName: String(a.targetAppLabel ?? a.targetPackageName ?? 'Screen Time'),
      requestedMinutes: Number(a.requestedMinutes ?? 15),
      reason: String(a.message ?? ''),
      submittedAt: String(a.createdAt ?? 'Now').slice(0, 16),
      status: 'pending',
      parentComment: '',
    }));

  const habits: HabitGoalItem[] = asArr(raw.habits).map((h, idx) => ({
    habitId: String(h.habitId ?? h.id ?? `h-${idx}`),
    childId: String(h.childId ?? ''),
    title: String(h.title ?? 'Habit'),
    icon: String(h.icon ?? '⭐'),
    kind: String(h.kind ?? 'HABIT').toUpperCase() === 'GOAL' ? 'GOAL' : 'HABIT',
    trackingMode: (String(h.trackingMode ?? 'SIMPLE_CHECK') as HabitGoalItem['trackingMode']),
    targetPerWeek: Number(h.targetPerWeek ?? 5),
    completedDates: Array.isArray(h.completedDates) ? h.completedDates.map(String) : [],
    streakDays: Number(h.streakDays ?? 0),
    createdBy: String(h.createdBy ?? 'CHILD').toUpperCase() === 'PARENT' ? 'PARENT' : 'CHILD',
    parentNote: typeof h.parentNote === 'string' ? h.parentNote : undefined,
    rewardXp: Number(h.rewardXp ?? 20),
    rewardCoins: Number(h.rewardCoins ?? 0),
    valuationStatus: typeof h.valuationStatus === 'string'
      ? (h.valuationStatus as HabitGoalItem['valuationStatus'])
      : undefined,
    weightTier: typeof h.weightTier === 'string'
      ? (h.weightTier as HabitWeightTier)
      : undefined,
    active: h.active !== false,
  }));

  const parentMessages: ParentMessageItem[] = asArr(raw.parentMessages).map((m, idx) => ({
    messageId: String(m.messageId ?? m.id ?? `pm-${idx}`),
    childId: String(m.childId ?? ''),
    text: String(m.text ?? ''),
    createdAt: String(m.createdAt ?? ''),
    acknowledgedAt: typeof m.acknowledgedAt === 'string' ? m.acknowledgedAt : undefined,
  }));

  const auditLog: ParentAuditEntry[] = asArr(raw.auditLog).map((a, idx) => ({
    id: String(a.id ?? `aud-${idx}`),
    actorEmail: String(a.actorEmail ?? ''),
    childId: typeof a.childId === 'string' ? a.childId : undefined,
    childName: typeof a.childName === 'string' ? a.childName : undefined,
    actionType: String(a.actionType ?? ''),
    summarySk: String(a.summarySk ?? ''),
    authMethod: (String(a.authMethod ?? 'WEB_SESSION') as ParentAuditEntry['authMethod']),
    timestampMs: Number(a.timestampMs ?? Date.now()),
  }));

  return {
    locale,
    activeTab: 'overview',
    children,
    questProofs,
    askRequests,
    rules: [],
    networkPolicy: {
      browserMode: webFilter.browserMode,
      blockedServices: webFilter.blockedServices,
      blockedDomains: webFilter.blockedDomains,
      allowlistDomains: webFilter.allowlistDomains,
      blockDoh: true,
      blockQuic: true,
    },
    installedApps,
    appLimits,
    categoryLimits,
    webFilter,
    routines: Array.isArray(raw.routines) ? (raw.routines as Routine[]) : [],
    habits,
    parentMessages,
    totpSecret: typeof raw.totpSecret === 'string' ? raw.totpSecret : '',
    coParentEmails: Array.isArray(raw.coParentEmails) ? raw.coParentEmails.map(String) : [],
    auditLog,
    countryCode: typeof raw.countryCode === 'string' ? raw.countryCode : 'SK',
    holidays: Array.isArray(raw.holidays) ? (raw.holidays as GuardState['holidays']) : [],
    domainTestInput: '',
    domainTestResult: null,
    zones: asArr(raw.geofences).map((z, idx) => ({
      id: String(z.id ?? `z-${idx}`),
      name: String(z.name ?? 'Zone'),
      radiusMeters: Number(z.radiusMeters ?? 150),
      cx: 0,
      cy: 0,
      lat: Number(z.lat ?? 48.1486),
      lng: Number(z.lng ?? 17.1077),
      zoneType: (String(z.zoneType ?? 'HOME').toUpperCase() as 'HOME' | 'SCHOOL' | 'RESTRICTED'),
      activeChildren: [],
    })),
    enrollmentPlatform: 'android',
    selectedDeviceForBreakGlass: '',
    breakGlassToken: null,
    tamperLog: asArr(raw.tamperEvents).map((ev, idx) => ({
      id: String(ev.id ?? `t-${idx}`),
      deviceName: String(ev.deviceName ?? 'Android'),
      severity: String(ev.severity ?? 'MEDIUM').toUpperCase() === 'HIGH' ? 'HIGH' : 'MEDIUM',
      message: String(ev.message ?? ''),
      timestamp: String(ev.timestamp ?? '').slice(11, 16) || 'Now',
    })),
    gdprModalOpen: false,
    gdprEraseCompleted: false,
    toast: null,
  };
}

function withAudit(
  raw: RawAndroidFamilyState,
  actorEmail: string,
  actionType: string,
  summarySk: string,
  childId?: string,
): RawAndroidFamilyState {
  const prev = asArr(raw.auditLog);
  return {
    ...raw,
    updatedAtMs: Date.now(),
    auditLog: [
      {
        id: `aud-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        actorEmail,
        childId,
        actionType,
        summarySk,
        authMethod: 'WEB_SESSION',
        timestampMs: Date.now(),
      },
      ...prev,
    ].slice(0, 100),
  };
}

export function applyChildDailyLimit(
  raw: RawAndroidFamilyState,
  childId: string,
  dailyLimitMinutes: number,
  actorEmail: string,
): RawAndroidFamilyState {
  const children = asArr(raw.children).map((c) =>
    String(c.id ?? c.childId) === childId
      ? { ...c, dailyLimitMinutes: Math.max(0, Math.round(dailyLimitMinutes)) }
      : c,
  );
  return withAudit({ ...raw, children }, actorEmail, 'LIMIT_UPDATE', `Denný limit: ${dailyLimitMinutes} min`, childId);
}

export function applyAppLimits(
  raw: RawAndroidFamilyState,
  limits: AppLimitRule[],
  actorEmail: string,
): RawAndroidFamilyState {
  const existingByPkg = new Map<string, Record<string, unknown>>();
  for (const r of asArr(raw.appRules)) {
    existingByPkg.set(String(r.packageName ?? ''), r);
  }
  const nextRules = limits.map((l) => {
    const prev = existingByPkg.get(l.packageName) ?? {};
    return {
      ...prev,
      packageName: l.packageName,
      label: l.label,
      category: l.category ?? prev.category ?? 'App',
      blocked: l.blocked,
      dailyCapMinutes: l.dailyLimitMinutes,
      unlimited: l.dailyLimitMinutes < 0,
    };
  });
  return withAudit({ ...raw, appRules: nextRules }, actorEmail, 'APP_LIMITS', `Upravené limity aplikácií (${nextRules.length})`);
}

export function applyCategoryLimits(
  raw: RawAndroidFamilyState,
  categoryLimits: CategoryLimit[],
  actorEmail: string,
): RawAndroidFamilyState {
  return withAudit({ ...raw, categoryLimits }, actorEmail, 'CATEGORY_LIMITS', 'Upravené limity kategórií');
}

export function applyWebFilter(
  raw: RawAndroidFamilyState,
  webFilter: WebFilterPolicy,
  actorEmail: string,
): RawAndroidFamilyState {
  return withAudit({ ...raw, webFilter }, actorEmail, 'WEB_FILTER', 'Upravené webové filtre');
}

export function applyRoutines(
  raw: RawAndroidFamilyState,
  routines: Routine[],
  actorEmail: string,
): RawAndroidFamilyState {
  return withAudit({ ...raw, routines }, actorEmail, 'ROUTINES', `Upravené rutiny (${routines.length})`);
}

export function applyTimeRequestDecision(
  raw: RawAndroidFamilyState,
  requestId: string,
  approved: boolean,
  actorEmail: string,
): RawAndroidFamilyState {
  const alerts = asArr(raw.alerts);
  const target = alerts.find((a) => String(a.id) === requestId);
  if (!target) return raw;
  const requestedMinutes = Math.max(0, Number(target.requestedMinutes ?? 15));
  const targetPkg = typeof target.targetPackageName === 'string' ? target.targetPackageName : '';
  const childId = String(target.childId ?? '');

  const nextAlerts = alerts.map((a) =>
    String(a.id) === requestId ? { ...a, resolved: true, approved } : a,
  );

  let nextChildren = asArr(raw.children);
  let nextAppRules = asArr(raw.appRules);

  if (approved && requestedMinutes > 0) {
    if (targetPkg) {
      nextAppRules = nextAppRules.map((r) =>
        String(r.packageName) === targetPkg
          ? {
              ...r,
              blocked: false,
              dailyCapMinutes: Math.max(0, Number(r.dailyCapMinutes ?? 0)) + requestedMinutes,
            }
          : r,
      );
    } else {
      nextChildren = nextChildren.map((c) =>
        String(c.id ?? c.childId) === childId
          ? { ...c, dailyLimitMinutes: Number(c.dailyLimitMinutes ?? 120) + requestedMinutes }
          : c,
      );
    }
  }

  return withAudit(
    { ...raw, alerts: nextAlerts, children: nextChildren, appRules: nextAppRules },
    actorEmail,
    approved ? 'TIME_REQUEST_APPROVED' : 'TIME_REQUEST_REJECTED',
    approved ? `Povolených +${requestedMinutes} min` : 'Žiadosť o čas zamietnutá',
    childId,
  );
}

export function applyQuestDecision(
  raw: RawAndroidFamilyState,
  questId: string,
  approved: boolean,
  actorEmail: string,
): RawAndroidFamilyState {
  const quests = asArr(raw.quests).map((q) =>
    String(q.id ?? q.questId) === questId
      ? { ...q, status: approved ? 'APPROVED' : 'REJECTED' }
      : q,
  );
  return withAudit({ ...raw, quests }, actorEmail, approved ? 'QUEST_APPROVED' : 'QUEST_REJECTED', approved ? 'Úloha schválená' : 'Úloha zamietnutá');
}

export function addQuest(
  raw: RawAndroidFamilyState,
  quest: Record<string, unknown>,
  actorEmail: string,
): RawAndroidFamilyState {
  return withAudit(
    { ...raw, quests: [...asArr(raw.quests), { id: `q-${Date.now()}`, status: 'ACTIVE', ...quest }] },
    actorEmail,
    'QUEST_CREATED',
    `Nová úloha: ${String(quest.title ?? '')}`,
  );
}

export function applyHabitValuation(
  raw: RawAndroidFamilyState,
  habitId: string,
  rewardCoins: number,
  trackingOnly: boolean,
  weightTier: HabitWeightTier,
  actorEmail: string,
): RawAndroidFamilyState {
  const habits = asArr(raw.habits).map((h) =>
    String(h.habitId ?? h.id) === habitId
      ? {
          ...h,
          rewardCoins: trackingOnly ? 0 : Math.max(0, rewardCoins),
          weightTier,
          valuationStatus: trackingOnly ? 'TRACKING_ONLY' : 'VALUED_WITH_COINS',
        }
      : h,
  );
  return withAudit({ ...raw, habits }, actorEmail, 'HABIT_VALUATED', `Návyk ohodnotený (${trackingOnly ? 0 : rewardCoins} mincí)`);
}

export function applyParentMessage(
  raw: RawAndroidFamilyState,
  childId: string,
  text: string,
  actorEmail: string,
): RawAndroidFamilyState {
  const msg = {
    messageId: `pm-${Date.now()}`,
    childId,
    text,
    createdAt: new Date().toISOString(),
  };
  return withAudit(
    { ...raw, parentMessages: [msg, ...asArr(raw.parentMessages)] },
    actorEmail,
    'PARENT_MESSAGE',
    `Odkaz pre dieťa: ${text.slice(0, 40)}`,
    childId,
  );
}

export function applyGrantCoins(
  raw: RawAndroidFamilyState,
  childId: string,
  amount: number,
  actorEmail: string,
): RawAndroidFamilyState {
  const children = asArr(raw.children).map((c) =>
    String(c.id ?? c.childId) === childId
      ? { ...c, coins: Math.max(0, Number(c.coins ?? 0) + amount) }
      : c,
  );
  return withAudit({ ...raw, children }, actorEmail, 'GRANT_COINS', `Pridané mince: +${amount}`, childId);
}

export function applyCoParentUpdate(
  raw: RawAndroidFamilyState,
  coParentEmails: string[],
  actorEmail: string,
): RawAndroidFamilyState {
  return withAudit({ ...raw, coParentEmails }, actorEmail, 'COPARENT_UPDATE', `Aktualizovaní spolurodičia (${coParentEmails.length})`);
}
