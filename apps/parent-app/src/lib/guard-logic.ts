import {
  matchDomainOrSni,
  type NetworkFilterPolicy,
  type DomainMatchResult,
} from '@shared-core/services';
import { t, type Locale } from '@shared-core/i18n';

export type ApprovalStatus = 'pending' | 'approved' | 'denied';

export interface PoolUsage {
  usedMinutes: number;
  limitMinutes: number;
}

export interface DeviceInfo {
  id: string;
  name: string;
  platform: 'android' | 'windows' | 'linux' | 'apple' | 'smart-tv';
  online: boolean;
  lastSeen: string;
  devicePool: PoolUsage;
  offlineOverdraftMinutes: number;
}

export interface ParentAuditEntry {
  id: string;
  actorEmail: string;
  childId?: string;
  childName?: string;
  actionType: string;
  summarySk: string;
  authMethod: 'PASSWORD' | 'GOOGLE' | 'OFFLINE_TOTP' | 'WEB_SESSION';
  timestampMs: number;
}

export interface ChildAvatarConfig {
  baseClass?: string;
  equippedHat?: string | null;
  equippedOutfit?: string | null;
  equippedPet?: string | null;
  equippedAura?: string | null;
  ownedCosmeticIds?: string[];
}

export interface ChildProfile {
  id: string;
  name: string;
  age: number;
  zone: string;
  sharedPool: PoolUsage;
  usedSecondsToday?: number;
  devices: DeviceInfo[];
  coins?: number;
  cosmeticGems?: number;
  childSelfDailyLimitMinutes?: number | null;
  avatarClass?: string;
  avatar?: ChildAvatarConfig;
  appOverrides?: AppLimitRule[];
}

export interface QuestProofItem {
  id: string;
  questId?: string;
  submissionId?: string;
  childName: string;
  title: string;
  questType: 'CHORE' | 'READING' | 'EDUCATION';
  rewardCoins: number;
  rewardMinutes: number;
  proofCaption: string;
  proofDataUrl?: string;
  requiresPhotoProof?: boolean;
  submittedAt: string;
  status: ApprovalStatus;
  parentComment: string;
}

export interface AskParentItem {
  id: string;
  childName: string;
  appName: string;
  requestedMinutes: number;
  reason: string;
  submittedAt: string;
  status: ApprovalStatus;
  parentComment: string;
}

export interface RuleGate {
  id: string;
  label: string;
  detail: string;
  type: 'TIME_WINDOW' | 'GEOFENCE' | 'QUEST_GATE';
  enabled: boolean;
}

export interface TamperEvent {
  id: string;
  deviceName: string;
  severity: 'HIGH' | 'MEDIUM';
  message: string;
  timestamp: string;
}

export interface GeofenceZone {
  id: string;
  name: string;
  radiusMeters: number;
  cx: number;
  cy: number;
  lat?: number;
  lng?: number;
  zoneType?: 'HOME' | 'SCHOOL' | 'RESTRICTED';
  activeChildren: string[];
}

export type AppCategory =
  | 'VIDEO_GAMES'
  | 'EDUCATIONAL'
  | 'SOCIAL'
  | 'VIDEO_MEDIA'
  | 'BROWSERS'
  | 'TOOLS_CREATIVITY'
  | 'OTHER';

export interface CategoryLimit {
  category: AppCategory;
  labelSk: string;
  labelEn: string;
  dailyLimitMinutes: number; // -1 = unlimited, 0 = blocked
  blocked: boolean;
  updatedAt?: string;
}

export interface WebFilterPolicy {
  enabled: boolean;
  safeSearch: boolean;
  blockedServices: string[];
  blockedDomains: string[];
  allowlistDomains: string[];
  browserMode: 'BLOCKLIST_PLUS_SERVICES' | 'ALLOWLIST_ONLY';
}

export type HolidayKind = 'PUBLIC_HOLIDAY' | 'SCHOOL_HOLIDAY' | 'FAMILY_VACATION';
export type HolidayMatchRule = 'IGNORE' | 'ONLY_ON' | 'SKIP_ON';

export interface HolidayEntry {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  kind: HolidayKind;
  countryCode: string;
}

export const SUPPORTED_COUNTRIES: Array<{ code: string; labelSk: string; labelEn: string }> = [
  { code: 'SK', labelSk: 'Slovensko', labelEn: 'Slovakia' },
  { code: 'CZ', labelSk: 'Česko', labelEn: 'Czechia' },
  { code: 'AT', labelSk: 'Rakúsko', labelEn: 'Austria' },
  { code: 'DE', labelSk: 'Nemecko', labelEn: 'Germany' },
  { code: 'PL', labelSk: 'Poľsko', labelEn: 'Poland' },
  { code: 'HU', labelSk: 'Maďarsko', labelEn: 'Hungary' },
  { code: 'GB', labelSk: 'Spojené kráľovstvo', labelEn: 'United Kingdom' },
  { code: 'US', labelSk: 'USA', labelEn: 'United States' },
  { code: 'FR', labelSk: 'Francúzsko', labelEn: 'France' },
  { code: 'IT', labelSk: 'Taliansko', labelEn: 'Italy' },
  { code: 'ES', labelSk: 'Španielsko', labelEn: 'Spain' },
  { code: 'NL', labelSk: 'Holandsko', labelEn: 'Netherlands' },
  { code: 'CH', labelSk: 'Švajčiarsko', labelEn: 'Switzerland' },
  { code: 'HR', labelSk: 'Chorvátsko', labelEn: 'Croatia' },
  { code: 'SI', labelSk: 'Slovinsko', labelEn: 'Slovenia' },
  { code: 'UA', labelSk: 'Ukrajina', labelEn: 'Ukraine' },
];

export type RoutineCondition =
  | { type: 'TIME_WINDOW'; start: string; end: string }
  | { type: 'DAYS_OF_WEEK'; days: number[] }
  | { type: 'CALENDAR_DAY'; publicHolidayRule: HolidayMatchRule; schoolHolidayRule: HolidayMatchRule }
  | { type: 'LOCATION_GEOFENCE'; zoneName: string; zoneId?: string; radiusMeters?: number; triggerOnEnter?: boolean }
  | { type: 'QUEST_OR_REWARD'; label: string; minCompletedQuests?: number; minCoins?: number };

export type RoutineAction =
  | { type: 'BLOCK_CATEGORIES'; categories: AppCategory[] }
  | { type: 'ALLOW_ONLY_CATEGORIES'; categories: AppCategory[] }
  | { type: 'OVERRIDE_APP_LIMIT'; category: AppCategory; dailyLimitMinutes: number }
  | { type: 'OVERRIDE_CATEGORY_LIMIT'; category: AppCategory; dailyLimitMinutes: number }
  | { type: 'BLOCK_APP_PACKAGES'; packages: string[] }
  | { type: 'ENABLE_SAFE_WEB'; enabled: boolean }
  | { type: 'BLOCK_WEB_DOMAINS'; domains: string[] }
  | { type: 'GRANT_REWARD'; minutes: number; coins?: number };

export interface Routine {
  routineId: string;
  name: string;
  icon: string;
  enabled: boolean;
  priority: number;
  childIds?: string[];
  conditions: RoutineCondition[];
  actions: RoutineAction[];
  createdAt?: string;
  updatedAt?: string;
}

export type TimeColorTier = 'green' | 'amber' | 'red';

export function remainingTimeColorTier(
  remainingMinutes: number,
  limitMinutes: number,
): TimeColorTier {
  if (limitMinutes < 0) return 'green';
  if (limitMinutes === 0 || remainingMinutes <= 0) return 'red';
  const ratio = remainingMinutes / limitMinutes;
  if (ratio > 0.5) return 'green';
  if (ratio >= 0.2) return 'amber';
  return 'red';
}

export function buildDefaultCategoryLimits(): CategoryLimit[] {
  return [
    { category: 'VIDEO_GAMES', labelSk: 'Videohry', labelEn: 'Video Games', dailyLimitMinutes: 45, blocked: false },
    { category: 'SOCIAL', labelSk: 'Sociálne siete', labelEn: 'Social', dailyLimitMinutes: 30, blocked: false },
    { category: 'VIDEO_MEDIA', labelSk: 'Video a hudba', labelEn: 'Video & Media', dailyLimitMinutes: 60, blocked: false },
    { category: 'BROWSERS', labelSk: 'Prehliadače', labelEn: 'Browsers', dailyLimitMinutes: 60, blocked: false },
    { category: 'EDUCATIONAL', labelSk: 'Edukatívne', labelEn: 'Educational', dailyLimitMinutes: -1, blocked: false },
    { category: 'TOOLS_CREATIVITY', labelSk: 'Nástroje a tvorba', labelEn: 'Tools & Creativity', dailyLimitMinutes: -1, blocked: false },
    { category: 'OTHER', labelSk: 'Ostatné', labelEn: 'Other', dailyLimitMinutes: 60, blocked: false },
  ];
}

export function buildRoutineTemplates(): Routine[] {
  return [
    {
      routineId: 'tpl-school',
      name: 'Škola / School Focus',
      icon: '🎓',
      enabled: false,
      priority: 90,
      conditions: [
        { type: 'TIME_WINDOW', start: '08:00', end: '14:00' },
        { type: 'DAYS_OF_WEEK', days: [1, 2, 3, 4, 5] },
        { type: 'CALENDAR_DAY', publicHolidayRule: 'SKIP_ON', schoolHolidayRule: 'SKIP_ON' },
        { type: 'LOCATION_GEOFENCE', zoneName: 'Škola', radiusMeters: 180, triggerOnEnter: true },
      ],
      actions: [
        { type: 'BLOCK_CATEGORIES', categories: ['VIDEO_GAMES', 'SOCIAL', 'VIDEO_MEDIA'] },
        { type: 'ENABLE_SAFE_WEB', enabled: true },
      ],
    },
    {
      routineId: 'tpl-bedtime',
      name: 'Večierka / Bedtime',
      icon: '🌙',
      enabled: false,
      priority: 100,
      conditions: [
        { type: 'TIME_WINDOW', start: '21:00', end: '07:00' },
        { type: 'DAYS_OF_WEEK', days: [1, 2, 3, 4, 5, 6, 7] },
      ],
      actions: [
        { type: 'ALLOW_ONLY_CATEGORIES', categories: ['TOOLS_CREATIVITY'] },
        { type: 'ENABLE_SAFE_WEB', enabled: true },
      ],
    },
    {
      routineId: 'tpl-homework',
      name: 'Domáce úlohy / Homework First',
      icon: '📚',
      enabled: false,
      priority: 80,
      conditions: [
        { type: 'TIME_WINDOW', start: '15:00', end: '17:00' },
        { type: 'DAYS_OF_WEEK', days: [1, 2, 3, 4, 5] },
        { type: 'CALENDAR_DAY', publicHolidayRule: 'SKIP_ON', schoolHolidayRule: 'SKIP_ON' },
        { type: 'QUEST_OR_REWARD', label: 'Splnená 1 úloha', minCompletedQuests: 1, minCoins: 0 },
      ],
      actions: [
        { type: 'BLOCK_CATEGORIES', categories: ['VIDEO_GAMES', 'SOCIAL'] },
        { type: 'GRANT_REWARD', minutes: 20, coins: 0 },
      ],
    },
    {
      routineId: 'tpl-holidays',
      name: 'Prázdniny / School Break',
      icon: '🏖️',
      enabled: false,
      priority: 70,
      conditions: [
        { type: 'DAYS_OF_WEEK', days: [1, 2, 3, 4, 5, 6, 7] },
        { type: 'CALENDAR_DAY', publicHolidayRule: 'IGNORE', schoolHolidayRule: 'ONLY_ON' },
      ],
      actions: [
        { type: 'OVERRIDE_CATEGORY_LIMIT', category: 'VIDEO_GAMES', dailyLimitMinutes: 90 },
        { type: 'GRANT_REWARD', minutes: 30, coins: 0 },
      ],
    },
    {
      routineId: 'tpl-weekend',
      name: 'Víkend / Weekend',
      icon: '☀️',
      enabled: false,
      priority: 60,
      conditions: [{ type: 'DAYS_OF_WEEK', days: [6, 7] }],
      actions: [
        { type: 'OVERRIDE_CATEGORY_LIMIT', category: 'VIDEO_GAMES', dailyLimitMinutes: 90 },
        { type: 'GRANT_REWARD', minutes: 30, coins: 0 },
      ],
    },
  ];
}

export function isDateMatchingHolidayKind(
  isoDate: string,
  entries: HolidayEntry[],
  kind: HolidayKind,
): boolean {
  const date = isoDate.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  return entries.some((entry) => {
    const kindMatch =
      entry.kind === kind || (kind === 'SCHOOL_HOLIDAY' && entry.kind === 'FAMILY_VACATION');
    return kindMatch && date >= entry.startDate.slice(0, 10) && date <= entry.endDate.slice(0, 10);
  });
}

export function upsertRoutine(list: Routine[], routine: Routine): Routine[] {
  const idx = list.findIndex((r) => r.routineId === routine.routineId);
  const stamped: Routine = { ...routine, updatedAt: new Date().toISOString() };
  if (idx >= 0) {
    const next = [...list];
    next[idx] = { ...stamped, createdAt: list[idx].createdAt ?? stamped.updatedAt };
    return next;
  }
  return [...list, { ...stamped, createdAt: stamped.createdAt ?? stamped.updatedAt }];
}

export const WEB_FILTER_PRESETS: Array<{ id: string; labelSk: string; labelEn: string }> = [
  { id: 'tiktok', labelSk: 'TikTok', labelEn: 'TikTok' },
  { id: 'youtube', labelSk: 'YouTube', labelEn: 'YouTube' },
  { id: 'instagram', labelSk: 'Instagram', labelEn: 'Instagram' },
  { id: 'roblox', labelSk: 'Roblox', labelEn: 'Roblox' },
  { id: 'discord', labelSk: 'Discord', labelEn: 'Discord' },
  { id: 'gaming_web', labelSk: 'Webové hry', labelEn: 'Web Games' },
  { id: 'adult_18', labelSk: '18+ obsah', labelEn: '18+ Content' },
];

export interface InstalledAppInfo {
  packageName: string;
  label: string;
  category: string;
  appCategory?: AppCategory;
  tags?: string[];
  isSystemApp?: boolean;
  usedMinutesToday?: number;
  lastDetectedAt?: string;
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

export interface HabitGoalItem {
  habitId: string;
  childId: string;
  title: string;
  icon: string;
  kind: 'HABIT' | 'GOAL';
  trackingMode?: HabitTrackingMode;
  targetPerWeek: number;
  completedDates: string[];
  streakDays: number;
  createdBy: 'CHILD' | 'PARENT';
  parentNote?: string;
  rewardXp: number;
  rewardCoins: number;
  valuationStatus?: ValuationStatus;
  weightTier?: HabitWeightTier;
  milestones?: GoalMilestone[];
  active: boolean;
}

export interface ParentMessageItem {
  messageId: string;
  childId: string;
  text: string;
  createdAt: string;
  acknowledgedAt?: string;
}

export interface AppLimitRule {
  packageName: string;
  label: string;
  category?: string;
  appCategory?: AppCategory;
  tags?: string[];
  unlimited?: boolean;
  blocked: boolean;
  dailyLimitMinutes: number;
  usedSecondsToday?: number;
  childSelfCapMinutes?: number | null;
  updatedAt?: string;
}

export interface RewardShopItem {
  id: string;
  title: string;
  description: string;
  costCoins: number; // cost in Time Gems
  bonusMinutes: number;
  redeemedCount: number;
}

export interface GuardState {
  locale: Locale;
  activeTab: 'overview' | 'children' | 'inbox' | 'rules' | 'location' | 'shop' | 'devices' | 'settings';
  children: ChildProfile[];
  questProofs: QuestProofItem[];
  askRequests: AskParentItem[];
  rules: RuleGate[];
  networkPolicy: NetworkFilterPolicy;
  installedApps?: InstalledAppInfo[];
  appLimits?: AppLimitRule[];
  categoryLimits?: CategoryLimit[];
  webFilter?: WebFilterPolicy;
  routines?: Routine[];
  habits?: HabitGoalItem[];
  parentMessages?: ParentMessageItem[];
  rewards?: RewardShopItem[];
  totpSecret?: string;
  coParentEmails?: string[];
  auditLog?: ParentAuditEntry[];
  countryCode?: string;
  holidays?: HolidayEntry[];
  domainTestInput: string;
  domainTestResult: DomainMatchResult | null;
  zones: GeofenceZone[];
  enrollmentPlatform: 'android' | 'windows' | 'linux' | 'apple' | 'smart-tv';
  selectedDeviceForBreakGlass: string;
  breakGlassToken: string | null;
  tamperLog: TamperEvent[];
  gdprModalOpen: boolean;
  gdprEraseCompleted: boolean;
  stateUpdatedAtMs?: number;
  toast: string | null;
}

export function formatLiveCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad2 = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}h ${pad2(minutes)}m ${pad2(seconds)}s`;
  }
  return `${pad2(minutes)}:${pad2(seconds)}`;
}

export function poolPercent(pool: PoolUsage): number {
  if (pool.limitMinutes <= 0) return 100;
  return Math.min(100, Math.round((pool.usedMinutes / pool.limitMinutes) * 100));
}

export function totalOverdraftMinutes(children: ChildProfile[]): number {
  return children.reduce(
    (sum, child) =>
      sum + child.devices.reduce((dSum, d) => dSum + Math.max(0, d.offlineOverdraftMinutes), 0),
    0,
  );
}

export function formatOverdraftAlert(locale: Locale, minutes: number): string {
  return t(locale, 'parent.offlineOverdraftAlert', { minutes });
}

export function reviewQuestProof(
  items: QuestProofItem[],
  id: string,
  status: 'approved' | 'denied',
  comment: string,
): QuestProofItem[] {
  return items.map((item) =>
    item.id === id ? { ...item, status, parentComment: comment.trim() } : item,
  );
}

export function reviewAskRequest(
  items: AskParentItem[],
  id: string,
  status: 'approved' | 'denied',
  comment: string,
): AskParentItem[] {
  return items.map((item) =>
    item.id === id ? { ...item, status, parentComment: comment.trim() } : item,
  );
}

export function testDomainPolicy(domain: string, policy: NetworkFilterPolicy): DomainMatchResult {
  return matchDomainOrSni(domain, policy);
}

export function mergeInstalledAppsWithLimits(
  installedApps: InstalledAppInfo[],
  existingLimits: AppLimitRule[],
): AppLimitRule[] {
  const byPkg = new Map<string, AppLimitRule>();
  for (const rule of existingLimits) {
    byPkg.set(rule.packageName, { ...rule });
  }
  for (const app of installedApps) {
    const existing = byPkg.get(app.packageName);
    if (existing) {
      byPkg.set(app.packageName, {
        ...existing,
        label: existing.label || app.label,
        category: existing.category || app.category,
      });
    } else {
      byPkg.set(app.packageName, {
        packageName: app.packageName,
        label: app.label,
        category: app.category,
        blocked: false,
        dailyLimitMinutes: 60,
      });
    }
  }
  return [...byPkg.values()].sort((a, b) => a.label.localeCompare(b.label));
}

export function upsertAppLimitRule(
  limits: AppLimitRule[],
  patch: Pick<AppLimitRule, 'packageName' | 'label'> &
    Partial<Pick<AppLimitRule, 'category' | 'blocked' | 'dailyLimitMinutes' | 'unlimited'>>,
): AppLimitRule[] {
  const idx = limits.findIndex((r) => r.packageName === patch.packageName);
  const patchUnlimited =
    typeof patch.unlimited === 'boolean'
      ? patch.unlimited
      : typeof patch.dailyLimitMinutes === 'number' && patch.dailyLimitMinutes < 0
        ? true
        : undefined;
  const nextDaily =
    patchUnlimited === true
      ? -1
      : typeof patch.dailyLimitMinutes === 'number' && Number.isFinite(patch.dailyLimitMinutes)
        ? Math.max(0, Math.round(patch.dailyLimitMinutes))
        : undefined;

  if (idx >= 0) {
    const prev = limits[idx];
    const unlimited =
      patchUnlimited !== undefined
        ? patchUnlimited
        : nextDaily !== undefined
          ? nextDaily < 0
          : Boolean(prev.unlimited || prev.dailyLimitMinutes < 0);
    const dailyLimitMinutes = unlimited ? -1 : (nextDaily ?? (prev.dailyLimitMinutes < 0 ? 60 : prev.dailyLimitMinutes));
    const blocked =
      typeof patch.blocked === 'boolean'
        ? patch.blocked
        : !unlimited && dailyLimitMinutes === 0
          ? true
          : prev.blocked;
    const next = [...limits];
    next[idx] = {
      ...prev,
      label: patch.label || prev.label,
      category: patch.category ?? prev.category,
      unlimited,
      dailyLimitMinutes,
      blocked,
    };
    return next;
  }

  const unlimited = patchUnlimited === true;
  const dailyLimitMinutes = unlimited ? -1 : (nextDaily ?? 60);
  return [
    ...limits,
    {
      packageName: patch.packageName,
      label: patch.label,
      category: patch.category,
      unlimited,
      dailyLimitMinutes,
      blocked: typeof patch.blocked === 'boolean' ? patch.blocked : (!unlimited && dailyLimitMinutes === 0),
    },
  ];
}

export function buildGdprExportPayload(state: GuardState): string {
  const payload = {
    schema: 'aegisquest.gdpr-export.v1',
    endpoint: '/api/gdpr/export',
    exportedAt: new Date().toISOString(),
    children: state.children,
    rules: state.rules,
    networkPolicy: state.networkPolicy,
    tamperLog: state.tamperLog,
    coParentEndpoint: '/api/families/co-parent',
  };
  return JSON.stringify(payload, null, 2);
}

export function buildBreakGlassSignature(deviceId: string): {
  endpoint: string;
  token: string;
} {
  const stamp = Math.floor(Date.now() / 1000);
  const nonce = Math.random().toString(16).slice(2, 10);
  return {
    endpoint: '/break-glass/sign',
    token: `AQ-BG-ES256.${deviceId}.${stamp}.${nonce}`,
  };
}

export const GITHUB_RELEASES_BASE =
  'https://github.com/Slime636626/AegisQuest/releases/latest/download';
export const ANDROID_APK_URL = `${GITHUB_RELEASES_BASE}/AegisQuest-android.apk`;
export const WINDOWS_ZIP_URL = `${GITHUB_RELEASES_BASE}/AegisQuest-windows-x64.zip`;
export const LINUX_TAR_URL = `${GITHUB_RELEASES_BASE}/AegisQuest-linux-x64.tar.gz`;
export const GITHUB_RELEASES_PAGE =
  'https://github.com/Slime636626/AegisQuest/releases/latest';

export function getEnrollmentCommand(
  platform: GuardState['enrollmentPlatform'],
): { title: string; command: string; hint: string } {
  switch (platform) {
    case 'android':
      return {
        title: 'Android All-in-One APK (Standard Guard + Optional Fortress)',
        command: ANDROID_APK_URL,
        hint: 'Stiahni APK súbor, nainštaluj, prihlás sa rodičovským účtom a vyber Rodičovské / Detské zariadenie.',
      };
    case 'windows':
      return {
        title: 'Windows All-in-One (x64 ZIP)',
        command: WINDOWS_ZIP_URL,
        hint: 'Stiahni ZIP, rozbaľ, spusti AegisQuest.Desktop.exe a prihlás sa rodičovským účtom.',
      };
    case 'linux':
      return {
        title: 'Linux All-in-One (x64 tar.gz)',
        command: LINUX_TAR_URL,
        hint: 'Stiahni archív, rozbaľ, spusti AegisQuest.Desktop a prihlás sa rodičovským účtom.',
      };
    case 'apple':
      return {
        title: 'Apple iOS / macOS (Prepared)',
        command: GITHUB_RELEASES_PAGE,
        hint: 'Apple verzia je pripravená na GitHub Releases.',
      };
    case 'smart-tv':
      return {
        title: 'Smart TV / Android TV APK',
        command: ANDROID_APK_URL,
        hint: 'Použi rovnaké Android APK s vstavaným TV bannerom.',
      };
  }
}
