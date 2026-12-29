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
  type RewardShopItem,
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

function generateChildId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `child-${globalThis.crypto.randomUUID()}`;
  }
  return `child-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export function createInitialAndroidFamily(
  uid: string,
  email: string,
  familyName: string,
  childName?: string,
  childAge = 10,
): RawAndroidFamilyState {
  const now = Date.now();
  const childId = childName?.trim() ? generateChildId() : '';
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
      usedSecondsToday:
        typeof c.usedSecondsToday === 'number' && Number.isFinite(c.usedSecondsToday)
          ? Math.max(0, Math.floor(c.usedSecondsToday))
          : Math.max(0, Math.floor(used * 60)),
      childSelfDailyLimitMinutes:
        typeof c.childSelfDailyLimitMinutes === 'number' ? c.childSelfDailyLimitMinutes : null,
      avatarClass: typeof avatar.baseClass === 'string' ? avatar.baseClass : undefined,
      avatar: {
        baseClass: typeof avatar.baseClass === 'string' ? avatar.baseClass : 'EXPLORER',
        equippedHat: typeof avatar.equippedHat === 'string' ? avatar.equippedHat : null,
        equippedOutfit: typeof avatar.equippedOutfit === 'string' ? avatar.equippedOutfit : null,
        equippedPet: typeof avatar.equippedPet === 'string' ? avatar.equippedPet : null,
        equippedAura: typeof avatar.equippedAura === 'string' ? avatar.equippedAura : null,
        ownedCosmeticIds: Array.isArray(avatar.ownedCosmeticIds)
          ? avatar.ownedCosmeticIds.map(String)
          : undefined,
      },
      appOverrides: asArr(c.appOverrides).map((r) => {
        const rawCap = Number(r.dailyCapMinutes ?? r.dailyLimitMinutes ?? 60);
        const isUnlimited = r.unlimited === true || rawCap < 0;
        const usedMin = Number(r.usedMinutesToday ?? 0);
        return {
          packageName: String(r.packageName ?? ''),
          label: String(r.label ?? r.packageName ?? ''),
          category: String(r.category ?? r.appCategory ?? 'App'),
          appCategory: (typeof r.appCategory === 'string' ? r.appCategory : undefined) as AppLimitRule['appCategory'],
          tags: Array.isArray(r.tags) ? r.tags.map(String) : undefined,
          unlimited: isUnlimited,
          blocked: Boolean(r.blocked),
          dailyLimitMinutes: isUnlimited ? -1 : rawCap,
          usedSecondsToday:
            typeof r.usedSecondsToday === 'number' && Number.isFinite(r.usedSecondsToday)
              ? Math.max(0, Math.floor(r.usedSecondsToday))
              : Math.max(0, Math.floor(usedMin * 60)),
          childSelfCapMinutes: typeof r.childSelfCapMinutes === 'number' ? r.childSelfCapMinutes : null,
        };
      }).filter((r) => r.packageName.length > 0),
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
  const appLimits: AppLimitRule[] = rawAppRules.map((r) => {
    const rawCap = Number(r.dailyCapMinutes ?? r.dailyLimitMinutes ?? 60);
    const isUnlimited = r.unlimited === true || rawCap < 0;
    const usedMin = Number(r.usedMinutesToday ?? 0);
    return {
      packageName: String(r.packageName ?? ''),
      label: String(r.label ?? r.packageName ?? ''),
      category: String(r.category ?? r.appCategory ?? 'App'),
      appCategory: (typeof r.appCategory === 'string' ? r.appCategory : undefined) as AppLimitRule['appCategory'],
      tags: Array.isArray(r.tags) ? r.tags.map(String) : undefined,
      unlimited: isUnlimited,
      blocked: Boolean(r.blocked),
      dailyLimitMinutes: isUnlimited ? -1 : rawCap,
      usedSecondsToday:
        typeof r.usedSecondsToday === 'number' && Number.isFinite(r.usedSecondsToday)
          ? Math.max(0, Math.floor(r.usedSecondsToday))
          : Math.max(0, Math.floor(usedMin * 60)),
      childSelfCapMinutes: typeof r.childSelfCapMinutes === 'number' ? r.childSelfCapMinutes : null,
    };
  });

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
    .filter((a) => {
      const k = String(a.kind ?? a.type ?? '').toUpperCase();
      return k === 'TIME_REQUEST' && !a.resolved;
    })
    .map((a, idx) => {
      const ts =
        typeof a.timestampMs === 'number'
          ? new Date(a.timestampMs).toISOString()
          : String(a.createdAt ?? 'Now');
      return {
        id: String(a.id ?? `tr-${idx}`),
        childName: childrenById.get(String(a.childId ?? '')) ?? 'Child',
        appName: String(a.targetAppLabel ?? a.targetPackageName ?? 'Denný limit'),
        requestedMinutes: Number(a.requestedMinutes ?? 15),
        reason: String(a.message ?? ''),
        submittedAt: ts.slice(0, 16),
        status: 'pending',
        parentComment: '',
      };
    });

  const rewards: RewardShopItem[] = asArr(raw.rewards).map((r, idx) => ({
    id: String(r.id ?? `rw-${idx}`),
    title: String(r.title ?? 'Reward'),
    description: String(r.description ?? ''),
    costCoins: Math.max(0, Number(r.costCoins ?? 20)),
    bonusMinutes: Math.max(0, Number(r.bonusMinutes ?? 0)),
    redeemedCount: Math.max(0, Number(r.redeemedCount ?? 0)),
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
    routines: Array.isArray(raw.routines)
      ? (raw.routines as Routine[]).map((rt) => ({
          ...rt,
          childIds: Array.isArray(rt.childIds) ? rt.childIds.map(String) : [],
        }))
      : [],
    habits,
    parentMessages,
    rewards,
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
    stateUpdatedAtMs: typeof raw.updatedAtMs === 'number' ? raw.updatedAtMs : undefined,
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
    const isUnlimited = Boolean(l.unlimited || l.dailyLimitMinutes < 0);
    return {
      ...prev,
      packageName: l.packageName,
      label: l.label,
      category: l.category ?? prev.category ?? 'App',
      appCategory: l.appCategory ?? prev.appCategory,
      tags: l.tags ?? prev.tags,
      isInstalled: prev.isInstalled ?? true,
      isSystemApp: prev.isSystemApp ?? false,
      usedMinutesToday: prev.usedMinutesToday ?? 0,
      childSelfCapMinutes:
        l.childSelfCapMinutes !== undefined ? l.childSelfCapMinutes : (prev.childSelfCapMinutes ?? null),
      blocked: Boolean(l.blocked),
      dailyCapMinutes: isUnlimited ? 0 : l.dailyLimitMinutes,
      unlimited: isUnlimited,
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

function resolveAppCategoryForRecommended(r: Record<string, unknown>): CategoryLimit['category'] {
  const rawCat = String(r.appCategory ?? '').toUpperCase();
  if (
    rawCat === 'VIDEO_GAMES' ||
    rawCat === 'SOCIAL' ||
    rawCat === 'VIDEO_MEDIA' ||
    rawCat === 'BROWSERS' ||
    rawCat === 'EDUCATIONAL' ||
    rawCat === 'TOOLS_CREATIVITY' ||
    rawCat === 'OTHER'
  ) {
    return rawCat;
  }
  const label = String(r.category ?? '').toLowerCase();
  if (label.includes('game') || label.includes('hr') || label.includes('videohry')) return 'VIDEO_GAMES';
  if (label.includes('social') || label.includes('sociál') || label.includes('chat')) return 'SOCIAL';
  if (label.includes('video') || label.includes('hudb') || label.includes('media') || label.includes('stream')) return 'VIDEO_MEDIA';
  if (label.includes('browser') || label.includes('prehliad')) return 'BROWSERS';
  if (label.includes('edu') || label.includes('škol') || label.includes('vzdel')) return 'EDUCATIONAL';
  if (label.includes('tool') || label.includes('nástroj') || label.includes('tvorb') || label.includes('creativ')) return 'TOOLS_CREATIVITY';
  return 'OTHER';
}

export function applyRecommendedCategoryLimits(
  raw: RawAndroidFamilyState,
  actorEmail: string,
): RawAndroidFamilyState {
  const categoryLimits = buildDefaultCategoryLimits();
  const limitByCat = new Map<CategoryLimit['category'], number>(
    categoryLimits.map((cl) => [cl.category, cl.dailyLimitMinutes]),
  );
  const nextAppRules = asArr(raw.appRules).map((r) => {
    const cat = resolveAppCategoryForRecommended(r);
    const cap = limitByCat.get(cat) ?? 60;
    const isUnlimited = cap < 0;
    return {
      ...r,
      appCategory: r.appCategory ?? cat,
      unlimited: isUnlimited,
      dailyCapMinutes: isUnlimited ? 0 : cap,
      blocked: Boolean(r.blocked),
    };
  });
  return withAudit(
    { ...raw, categoryLimits, appRules: nextAppRules },
    actorEmail,
    'CATEGORY_LIMITS_RECOMMENDED',
    `Použité odporúčané limity kategórií (${nextAppRules.length} aplikácií)`,
  );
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
  const normalized = routines.map((rt) => ({
    ...rt,
    childIds: Array.isArray(rt.childIds) ? rt.childIds.map(String) : [],
  }));
  return withAudit({ ...raw, routines: normalized }, actorEmail, 'ROUTINES', `Upravené rutiny (${normalized.length})`);
}

export function applyRoutineToAllChildren(
  raw: RawAndroidFamilyState,
  routineId: string,
  actorEmail = 'parent',
): RawAndroidFamilyState {
  const nextRoutines = asArr(raw.routines).map((rt) =>
    String(rt.routineId ?? rt.id) === routineId ? { ...rt, childIds: [] } : rt,
  );
  return withAudit(
    { ...raw, routines: nextRoutines },
    actorEmail,
    'ROUTINE_ALL_CHILDREN',
    'Rutina nastavená pre všetky deti',
  );
}

export function applySingleAppLimitToAllChildren(
  raw: RawAndroidFamilyState,
  rule: AppLimitRule,
  actorEmail = 'parent',
): RawAndroidFamilyState {
  const baseAppRules = asArr(raw.appRules);
  const baseRule = baseAppRules.find((r) => String(r.packageName) === rule.packageName) ?? {};
  const isUnlimited = Boolean(rule.unlimited || rule.dailyLimitMinutes < 0);
  const normalizedRule = {
    ...baseRule,
    packageName: rule.packageName,
    label: rule.label || String(baseRule.label ?? rule.packageName),
    category: rule.category ?? baseRule.category ?? 'App',
    appCategory: rule.appCategory ?? baseRule.appCategory,
    tags: rule.tags ?? baseRule.tags,
    isInstalled: baseRule.isInstalled ?? true,
    isSystemApp: baseRule.isSystemApp ?? false,
    usedMinutesToday: baseRule.usedMinutesToday ?? 0,
    childSelfCapMinutes:
      rule.childSelfCapMinutes !== undefined
        ? rule.childSelfCapMinutes
        : (baseRule.childSelfCapMinutes ?? null),
    blocked: Boolean(rule.blocked),
    dailyCapMinutes: isUnlimited ? 0 : rule.dailyLimitMinutes,
    unlimited: isUnlimited,
  };

  const idx = baseAppRules.findIndex((r) => String(r.packageName) === rule.packageName);
  const nextAppRules = [...baseAppRules];
  if (idx >= 0) nextAppRules[idx] = { ...baseAppRules[idx], ...normalizedRule };
  else nextAppRules.push(normalizedRule);

  const nextChildren = asArr(raw.children).map((c) => {
    const prevOverrides = asArr(c.appOverrides).filter(
      (o) => String(o.packageName ?? '') !== rule.packageName,
    );
    return { ...c, appOverrides: [...prevOverrides, { ...normalizedRule }] };
  });

  return withAudit(
    { ...raw, appRules: nextAppRules, children: nextChildren },
    actorEmail,
    'APP_LIMIT_ALL_CHILDREN',
    `Pravidlo appky (${normalizedRule.label}) pre všetky deti`,
  );
}

export function addQuestForAllChildren(
  raw: RawAndroidFamilyState,
  quest: Record<string, unknown>,
  actorEmail = 'parent',
): RawAndroidFamilyState {
  const children = asArr(raw.children);
  const stamp = Date.now();
  const additions = children.map((c, idx) => ({
    id: `q-${stamp}-${idx}`,
    status: 'ACTIVE',
    ...quest,
    childId: String(c.id ?? c.childId ?? `child-${idx}`),
  }));
  return withAudit(
    { ...raw, quests: [...asArr(raw.quests), ...additions] },
    actorEmail,
    'QUEST_CREATED_ALL',
    `Nová úloha pre všetky deti: ${String(quest.title ?? '')}`,
  );
}

export function applyParentMessageToAllChildren(
  raw: RawAndroidFamilyState,
  text: string,
  actorEmail = 'parent',
): RawAndroidFamilyState {
  const children = asArr(raw.children);
  const stamp = Date.now();
  const createdAt = new Date().toISOString();
  const additions = children.map((c, idx) => ({
    messageId: `pm-${stamp}-${idx}`,
    childId: String(c.id ?? c.childId ?? `child-${idx}`),
    text,
    createdAt,
  }));
  return withAudit(
    { ...raw, parentMessages: [...additions, ...asArr(raw.parentMessages)] },
    actorEmail,
    'PARENT_MESSAGE_ALL',
    `Odkaz pre všetky deti: ${text.slice(0, 40)}`,
  );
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
  return withAudit({ ...raw, habits }, actorEmail, 'HABIT_VALUATED', `Návyk ohodnotený (${trackingOnly ? 0 : rewardCoins} Time Gems)`);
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
  return withAudit({ ...raw, children }, actorEmail, 'GRANT_COINS', `Pridané Time Gems: +${amount}`, childId);
}

export function applyCoParentUpdate(
  raw: RawAndroidFamilyState,
  coParentEmails: string[],
  actorEmail: string,
): RawAndroidFamilyState {
  return withAudit({ ...raw, coParentEmails }, actorEmail, 'COPARENT_UPDATE', `Aktualizovaní spolurodičia (${coParentEmails.length})`);
}

export function applyAddChild(
  raw: RawAndroidFamilyState,
  name: string,
  age: number,
  actorEmail: string,
): RawAndroidFamilyState {
  const child = {
    id: generateChildId(),
    name: name.trim(),
    age: Math.max(1, Math.min(21, age)),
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
  };
  return withAudit(
    { ...raw, children: [...asArr(raw.children), child] },
    actorEmail,
    'ADD_CHILD',
    `Pridané dieťa: ${child.name}`,
    child.id,
  );
}

export function buildShopStarterPack(locale: Locale = 'sk'): RewardShopItem[] {
  if (locale === 'en') {
    return [
      { id: 'sp-15m', title: '+15 min extra screen time', description: 'Short bonus for today.', costCoins: 20, bonusMinutes: 15, redeemedCount: 0 },
      { id: 'sp-30m', title: '+30 min weekend bonus', description: 'Extra play time for the weekend.', costCoins: 35, bonusMinutes: 30, redeemedCount: 0 },
      { id: 'sp-movie', title: 'Family movie night pick', description: 'You choose the movie tonight.', costCoins: 50, bonusMinutes: 0, redeemedCount: 0 },
      { id: 'sp-dinner', title: 'Favorite dinner choice', description: 'Pick what we cook or order.', costCoins: 60, bonusMinutes: 0, redeemedCount: 0 },
      { id: 'sp-1h-game', title: '1 hour unlimited favorite game', description: 'One full hour of your favorite game.', costCoins: 75, bonusMinutes: 60, redeemedCount: 0 },
    ];
  }
  return [
    { id: 'sp-15m', title: '+15 min času navyše', description: 'Krátky bonus na dnešný deň.', costCoins: 20, bonusMinutes: 15, redeemedCount: 0 },
    { id: 'sp-30m', title: '+30 min víkendový bonus', description: 'Extra čas na hranie cez víkend.', costCoins: 35, bonusMinutes: 30, redeemedCount: 0 },
    { id: 'sp-movie', title: 'Výber filmu na rodinný večer', description: 'Dnes vyberáš film ty.', costCoins: 50, bonusMinutes: 0, redeemedCount: 0 },
    { id: 'sp-dinner', title: 'Obľúbená večera podľa výberu', description: 'Vyber si, čo dnes uvaríme alebo objednáme.', costCoins: 60, bonusMinutes: 0, redeemedCount: 0 },
    { id: 'sp-1h-game', title: '1 hodina bez limitu na obľúbenú hru', description: 'Celá hodina na tvoju obľúbenú hru.', costCoins: 75, bonusMinutes: 60, redeemedCount: 0 },
  ];
}

export function applyAddStarterPack(
  raw: RawAndroidFamilyState,
  locale: Locale,
  actorEmail: string,
): RawAndroidFamilyState {
  const existing = asArr(raw.rewards);
  const existingTitles = new Set(existing.map((r) => String(r.title ?? '').trim().toLowerCase()));
  const additions = buildShopStarterPack(locale).filter(
    (item) => !existingTitles.has(item.title.trim().toLowerCase()),
  );
  if (additions.length === 0) return raw;
  return withAudit(
    { ...raw, rewards: [...existing, ...additions] },
    actorEmail,
    'SHOP_STARTER_PACK',
    `Pridaný Starter Pack (${additions.length} odmien)`,
  );
}

export function applyUpsertShopReward(
  raw: RawAndroidFamilyState,
  reward: RewardShopItem,
  actorEmail: string,
): RawAndroidFamilyState {
  const existing = asArr(raw.rewards);
  const idx = existing.findIndex((r) => String(r.id) === reward.id);
  const next = [...existing];
  if (idx >= 0) next[idx] = { ...existing[idx], ...reward };
  else next.push({ ...reward });
  return withAudit(
    { ...raw, rewards: next },
    actorEmail,
    idx >= 0 ? 'SHOP_EDIT' : 'SHOP_ADD',
    `${idx >= 0 ? 'Upravená' : 'Pridaná'} odmena: ${reward.title} (${reward.costCoins} Time Gems)`,
  );
}

export function applyDeleteShopReward(
  raw: RawAndroidFamilyState,
  rewardId: string,
  actorEmail: string,
): RawAndroidFamilyState {
  const next = asArr(raw.rewards).filter((r) => String(r.id) !== rewardId);
  return withAudit({ ...raw, rewards: next }, actorEmail, 'SHOP_DELETE', 'Odmena zmazaná z obchodu');
}

export function applyDailyLimitToAllChildren(
  raw: RawAndroidFamilyState,
  dailyLimitMinutes: number,
  actorEmail: string,
): RawAndroidFamilyState {
  const clamped = Math.max(15, Math.round(dailyLimitMinutes));
  const children = asArr(raw.children).map((c) => ({
    ...c,
    dailyLimitMinutes: clamped,
  }));
  return withAudit(
    { ...raw, children },
    actorEmail,
    'BULK_LIMIT_UPDATE',
    `Spoločný denný limit pre všetky deti: ${clamped} min`,
  );
}

export function adjustDailyLimitForAllChildren(
  raw: RawAndroidFamilyState,
  deltaMinutes: number,
  actorEmail: string,
): RawAndroidFamilyState {
  const children = asArr(raw.children).map((c) => {
    const prev = Number(c.dailyLimitMinutes ?? 120);
    return {
      ...c,
      dailyLimitMinutes: Math.max(15, Math.round(prev + deltaMinutes)),
    };
  });
  return withAudit(
    { ...raw, children },
    actorEmail,
    'BULK_LIMIT_ADJUST',
    `Úprava denného limitu pre všetky deti: ${deltaMinutes >= 0 ? '+' : ''}${deltaMinutes} min`,
  );
}

export function applyGrantTimeGemsToAllChildren(
  raw: RawAndroidFamilyState,
  amount: number,
  actorEmail: string,
): RawAndroidFamilyState {
  const delta = Math.round(amount);
  const children = asArr(raw.children).map((c) => ({
    ...c,
    coins: Math.max(0, Number(c.coins ?? 0) + delta),
  }));
  return withAudit(
    { ...raw, children },
    actorEmail,
    'BULK_GRANT_TIME_GEMS',
    `Pridané Time Gems pre všetky deti: +${delta}`,
  );
}

export function applyChildAppOverride(
  raw: RawAndroidFamilyState,
  childId: string,
  rule: AppLimitRule,
  actorEmail: string,
): RawAndroidFamilyState {
  const allChildren = asArr(raw.children);
  const baseAppRules = asArr(raw.appRules);
  const baseRule = baseAppRules.find((r) => String(r.packageName) === rule.packageName) ?? {};

  const isUnlimited = Boolean(rule.unlimited || rule.dailyLimitMinutes < 0);
  const normalizedRule = {
    ...baseRule,
    packageName: rule.packageName,
    label: rule.label || String(baseRule.label ?? rule.packageName),
    category: rule.category ?? baseRule.category ?? 'App',
    appCategory: rule.appCategory ?? baseRule.appCategory,
    tags: rule.tags ?? baseRule.tags,
    isInstalled: baseRule.isInstalled ?? true,
    isSystemApp: baseRule.isSystemApp ?? false,
    usedMinutesToday: baseRule.usedMinutesToday ?? 0,
    childSelfCapMinutes:
      rule.childSelfCapMinutes !== undefined
        ? rule.childSelfCapMinutes
        : (baseRule.childSelfCapMinutes ?? null),
    blocked: Boolean(rule.blocked),
    dailyCapMinutes: isUnlimited ? 0 : rule.dailyLimitMinutes,
    unlimited: isUnlimited,
  };

  const nextChildren = allChildren.map((c) => {
    const id = String(c.id ?? c.childId);
    if (id !== childId) return c;
    const prevOverrides = asArr(c.appOverrides);
    const idx = prevOverrides.findIndex((o) => String(o.packageName) === rule.packageName);
    const nextOverrides = [...prevOverrides];
    if (idx >= 0) nextOverrides[idx] = { ...prevOverrides[idx], ...normalizedRule };
    else nextOverrides.push(normalizedRule);
    return { ...c, appOverrides: nextOverrides };
  });

  const shouldMirrorToGlobal =
    allChildren.length <= 1 || String(raw.selectedChildId ?? '') === childId;
  let nextAppRules = baseAppRules;
  if (shouldMirrorToGlobal) {
    const idx = baseAppRules.findIndex((r) => String(r.packageName) === rule.packageName);
    nextAppRules = [...baseAppRules];
    if (idx >= 0) nextAppRules[idx] = { ...baseAppRules[idx], ...normalizedRule };
    else nextAppRules.push(normalizedRule);
  }

  return withAudit(
    { ...raw, children: nextChildren, appRules: nextAppRules },
    actorEmail,
    'CHILD_APP_OVERRIDE',
    `Pravidlo appky (${rule.label}): ${rule.blocked ? 'Blokovaná' : `${rule.dailyLimitMinutes} min`}`,
    childId,
  );
}

export function applyAppLimitsToAllChildren(
  raw: RawAndroidFamilyState,
  limits: AppLimitRule[],
  actorEmail: string,
): RawAndroidFamilyState {
  const existingByPkg = new Map<string, Record<string, unknown>>();
  for (const r of asArr(raw.appRules)) {
    existingByPkg.set(String(r.packageName ?? ''), r);
  }
  const normalizedRules = limits.map((l) => {
    const prev = existingByPkg.get(l.packageName) ?? {};
    const isUnlimited = Boolean(l.unlimited || l.dailyLimitMinutes < 0);
    return {
      ...prev,
      packageName: l.packageName,
      label: l.label,
      category: l.category ?? prev.category ?? 'App',
      appCategory: l.appCategory ?? prev.appCategory,
      tags: l.tags ?? prev.tags,
      isInstalled: prev.isInstalled ?? true,
      isSystemApp: prev.isSystemApp ?? false,
      usedMinutesToday: prev.usedMinutesToday ?? 0,
      childSelfCapMinutes:
        l.childSelfCapMinutes !== undefined
          ? l.childSelfCapMinutes
          : (prev.childSelfCapMinutes ?? null),
      blocked: Boolean(l.blocked),
      dailyCapMinutes: isUnlimited ? 0 : l.dailyLimitMinutes,
      unlimited: isUnlimited,
    };
  });

  const nextChildren = asArr(raw.children).map((c) => {
    const prevOverrides = asArr(c.appOverrides);
    const mergedByPkg = new Map<string, Record<string, unknown>>();
    for (const o of prevOverrides) {
      mergedByPkg.set(String(o.packageName ?? ''), o);
    }
    for (const nr of normalizedRules) {
      const prev = mergedByPkg.get(String(nr.packageName)) ?? {};
      mergedByPkg.set(String(nr.packageName), { ...prev, ...nr });
    }
    return { ...c, appOverrides: [...mergedByPkg.values()] };
  });

  return withAudit(
    { ...raw, appRules: normalizedRules, children: nextChildren },
    actorEmail,
    'BULK_APP_LIMITS',
    `Spoločné pravidlá aplikácií (${normalizedRules.length}) pre všetky deti`,
  );
}

export function applyUpdateChildProfile(
  raw: RawAndroidFamilyState,
  childId: string,
  name: string,
  age: number,
  actorEmail: string,
): RawAndroidFamilyState {
  const cleanName = name.trim();
  const cleanAge = Math.max(1, Math.min(21, Math.round(age)));
  const children = asArr(raw.children).map((c) =>
    String(c.id ?? c.childId) === childId
      ? { ...c, name: cleanName || String(c.name ?? 'Child'), age: cleanAge }
      : c,
  );
  return withAudit(
    { ...raw, children },
    actorEmail,
    'UPDATE_CHILD',
    `Upravený profil dieťaťa: ${cleanName} (${cleanAge}r)`,
    childId,
  );
}

export function applyRemoveChild(
  raw: RawAndroidFamilyState,
  childId: string,
  actorEmail: string,
): RawAndroidFamilyState {
  const prev = asArr(raw.children);
  const target = prev.find((c) => String(c.id ?? c.childId) === childId);
  const children = prev.filter((c) => String(c.id ?? c.childId) !== childId);
  return withAudit(
    { ...raw, children },
    actorEmail,
    'REMOVE_CHILD',
    `Odstránené dieťa: ${String(target?.name ?? childId)}`,
    childId,
  );
}
