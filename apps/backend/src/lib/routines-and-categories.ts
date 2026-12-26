import type {
  AppCategory,
  AppLimitRuleRecord,
  CategoryLimitRecord,
  GeofenceZoneRecord,
  InstalledAppRecord,
  RoutineCondition,
  RoutineRecord,
  WebFilterPolicyRecord,
} from '../db/store.js';

import {
  isDateMatchingHolidayKind,
  type HolidayEntry,
} from './holiday-calendar.js';
import { resolveEffectiveAppCap } from './habitica-and-self-limits.js';

export const CATEGORY_LABELS_SK: Record<AppCategory, string> = {
  VIDEO_GAMES: 'Videohry',
  EDUCATIONAL: 'Edukatívne',
  SOCIAL: 'Sociálne siete',
  VIDEO_MEDIA: 'Video a médiá',
  BROWSERS: 'Prehliadače',
  TOOLS_CREATIVITY: 'Nástroje a tvorba',
  OTHER: 'Ostatné',
};

const EDUCATIONAL_KEYWORDS = [
  'duolingo',
  'khan',
  'scratch',
  'photomath',
  'geogebra',
  'quizlet',
  'kahoot',
  'wikipedia',
  'anki',
  'brilliant',
  'edu',
  'classroom',
  'moodle',
  'slovnik',
  'dictionary',
  'matika',
  'math',
  'learn',
  'study',
  'school',
  'skola',
  'coursera',
  'codecademy',
  'sololearn',
  'read',
  'ebook',
  'kindle',
];

const VIDEO_GAME_KEYWORDS = [
  'roblox',
  'minecraft',
  'brawlstars',
  'brawl stars',
  'clash',
  'fortnite',
  'amongus',
  'among us',
  'subway',
  'steam',
  'epicgames',
  'mojang',
  'supercell',
  'garena',
  'freefire',
  'pubg',
  'callofduty',
  'genshin',
  'pokemon',
  'candycrush',
  'game',
  'games',
  'play.',
  'arcade',
  'puzzle',
  'racing',
  'shooter',
  'rpg',
];

const SOCIAL_KEYWORDS = [
  'tiktok',
  'musically',
  'instagram',
  'snapchat',
  'facebook',
  'messenger',
  'whatsapp',
  'discord',
  'telegram',
  'signal',
  'twitter',
  'x.com',
  'reddit',
  'threads',
  'viber',
  'pinterest',
  'wechat',
];

const VIDEO_MEDIA_KEYWORDS = [
  'youtube',
  'netflix',
  'disney',
  'hbomax',
  'twitch',
  'spotify',
  'primevideo',
  'apple.music',
  'soundcloud',
  'vimeo',
  'voyo',
  'plex',
  'vlc',
  'media',
  'video',
  'music',
  'podcast',
];

const BROWSER_KEYWORDS = [
  'chrome',
  'firefox',
  'opera',
  'brave',
  'edge',
  'safari',
  'duckduckgo',
  'samsung.android.app.sbrowser',
  'browser',
  'kiwi',
  'vivaldi',
];

const TOOLS_CREATIVITY_KEYWORDS = [
  'camera',
  'photo',
  'gallery',
  'canva',
  'figma',
  'sketch',
  'paint',
  'procreate',
  'notes',
  'notion',
  'docs',
  'sheets',
  'calendar',
  'clock',
  'calculator',
  'maps',
  'drive',
  'office',
  'word',
  'excel',
  'pdf',
  'file',
  'translate',
];

function matchesAny(haystack: string, keywords: string[]): string[] {
  const hits: string[] = [];
  for (const kw of keywords) {
    if (haystack.includes(kw)) hits.push(kw);
  }
  return hits;
}

/**
 * Categorizes an installed app into one of the 7 AegisQuest categories with Slovak/EN
 * tags, explicitly distinguishing educational apps from video games even when the OS
 * reports them under a generic bucket.
 */
export function categorizeApp(
  packageName: string,
  label: string,
  osCategory?: string,
): { category: AppCategory; tags: string[] } {
  const pkg = packageName.trim().toLowerCase();
  const lbl = label.trim().toLowerCase();
  const os = (osCategory ?? '').trim().toLowerCase();
  const haystack = `${pkg} ${lbl}`;

  // Educational takes precedence (e.g. "Duolingo: Learn Languages" or math games).
  const eduHits = matchesAny(haystack, EDUCATIONAL_KEYWORDS);
  if (eduHits.length > 0 || os.includes('educat') || os.includes('vzdel')) {
    return {
      category: 'EDUCATIONAL',
      tags: ['education', 'learning', ...eduHits.slice(0, 3)],
    };
  }

  const gameHits = matchesAny(haystack, VIDEO_GAME_KEYWORDS);
  if (gameHits.length > 0 || os === 'game' || os === 'games' || os.includes('hry') || os.includes('hra')) {
    return {
      category: 'VIDEO_GAMES',
      tags: ['gaming', ...gameHits.slice(0, 3)],
    };
  }

  const socialHits = matchesAny(haystack, SOCIAL_KEYWORDS);
  if (socialHits.length > 0 || os.includes('social') || os.includes('sociál') || os.includes('chat')) {
    return {
      category: 'SOCIAL',
      tags: ['social', ...socialHits.slice(0, 3)],
    };
  }

  const mediaHits = matchesAny(haystack, VIDEO_MEDIA_KEYWORDS);
  if (mediaHits.length > 0 || os.includes('video') || os.includes('audio') || os.includes('hudb')) {
    return {
      category: 'VIDEO_MEDIA',
      tags: ['media', ...mediaHits.slice(0, 3)],
    };
  }

  const browserHits = matchesAny(haystack, BROWSER_KEYWORDS);
  if (browserHits.length > 0 || os.includes('browser') || os.includes('prehliad')) {
    return {
      category: 'BROWSERS',
      tags: ['browser', 'web', ...browserHits.slice(0, 3)],
    };
  }

  const toolHits = matchesAny(haystack, TOOLS_CREATIVITY_KEYWORDS);
  if (
    toolHits.length > 0 ||
    os.includes('productiv') ||
    os.includes('nástroj') ||
    os.includes('map') ||
    os.includes('tool')
  ) {
    return {
      category: 'TOOLS_CREATIVITY',
      tags: ['tools', ...toolHits.slice(0, 3)],
    };
  }

  return {
    category: 'OTHER',
    tags: ['other'],
  };
}

/**
 * Default category limits (`-1` = unlimited, `0` = blocked).
 */
export function buildDefaultCategoryLimits(nowIso = new Date().toISOString()): CategoryLimitRecord[] {
  return [
    { category: 'VIDEO_GAMES', labelSk: CATEGORY_LABELS_SK.VIDEO_GAMES, dailyLimitMinutes: 45, blocked: false, updatedAt: nowIso },
    { category: 'SOCIAL', labelSk: CATEGORY_LABELS_SK.SOCIAL, dailyLimitMinutes: 30, blocked: false, updatedAt: nowIso },
    { category: 'VIDEO_MEDIA', labelSk: CATEGORY_LABELS_SK.VIDEO_MEDIA, dailyLimitMinutes: 60, blocked: false, updatedAt: nowIso },
    { category: 'BROWSERS', labelSk: CATEGORY_LABELS_SK.BROWSERS, dailyLimitMinutes: 60, blocked: false, updatedAt: nowIso },
    { category: 'EDUCATIONAL', labelSk: CATEGORY_LABELS_SK.EDUCATIONAL, dailyLimitMinutes: -1, blocked: false, updatedAt: nowIso },
    { category: 'TOOLS_CREATIVITY', labelSk: CATEGORY_LABELS_SK.TOOLS_CREATIVITY, dailyLimitMinutes: -1, blocked: false, updatedAt: nowIso },
    { category: 'OTHER', labelSk: CATEGORY_LABELS_SK.OTHER, dailyLimitMinutes: 60, blocked: false, updatedAt: nowIso },
  ];
}

export function buildDefaultWebFilterPolicy(): WebFilterPolicyRecord {
  return {
    enabled: true,
    safeSearch: true,
    blockedServices: ['tiktok', 'roblox'],
    blockedDomains: [],
    allowlistDomains: ['wikipedia.org', 'khanacademy.org', 'scratch.mit.edu'],
    browserMode: 'BLOCKLIST_PLUS_SERVICES',
  };
}

function parseMinutesOfDay(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

/**
 * Checks whether `nowMinutes` falls inside `[start, end)`, supporting overnight wrap
 * such as `21:00 -> 07:00`.
 */
export function isInTimeWindow(startHHMM: string, endHHMM: string, now: Date): boolean {
  const start = parseMinutesOfDay(startHHMM);
  const end = parseMinutesOfDay(endHHMM);
  if (start === null || end === null) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  if (start === end) return true;
  if (start < end) {
    return cur >= start && cur < end;
  }
  // Overnight wrap (e.g. 21:00..07:00)
  return cur >= start || cur < end;
}

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export interface RoutineEvalContext {
  now: Date;
  location?: { lat: number; lng: number } | null;
  geofenceZones?: GeofenceZoneRecord[];
  holidays?: HolidayEntry[];
  completedQuestsToday?: number;
  coinsBalance?: number;
  baseAppLimits: AppLimitRuleRecord[];
  baseCategoryLimits: CategoryLimitRecord[];
  installedApps?: InstalledAppRecord[];
  baseWebFilter?: WebFilterPolicyRecord;
}

export interface RoutineEvalResult {
  activeRoutineIds: string[];
  blockedCategories: AppCategory[];
  allowOnlyCategories: AppCategory[] | null;
  blockedPackages: string[];
  effectiveAppLimits: AppLimitRuleRecord[];
  effectiveCategoryLimits: CategoryLimitRecord[];
  blockedWebDomains: string[];
  safeWebForced: boolean;
  bonusMinutesGranted: number;
  bonusCoinsGranted: number;
}

function toLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isConditionMet(cond: RoutineCondition, ctx: RoutineEvalContext): boolean {
  switch (cond.type) {
    case 'TIME_WINDOW':
      return isInTimeWindow(cond.start, cond.end, ctx.now);
    case 'DAYS_OF_WEEK': {
      // Exact ISO weekday 1=Mon..7=Sun (JS getDay(): 0=Sun..6=Sat -> 7 for Sun)
      const jsDay = ctx.now.getDay();
      const isoDay = jsDay === 0 ? 7 : jsDay;
      return cond.days.includes(isoDay);
    }
    case 'LOCATION_GEOFENCE': {
      if (!ctx.location) return false;
      const zones = ctx.geofenceZones ?? [];
      const zone = cond.zoneId
        ? zones.find((z) => z.zoneId === cond.zoneId)
        : zones.find((z) => z.name.toLowerCase() === (cond.zoneName ?? '').toLowerCase());
      if (!zone) return false;
      const dist = haversineDistanceMeters(ctx.location.lat, ctx.location.lng, zone.lat, zone.lng);
      const inside = dist <= zone.radiusMeters;
      return cond.mode === 'OUTSIDE' ? !inside : inside;
    }
    case 'QUEST_OR_REWARD': {
      const questsOk =
        cond.minQuestsCompleted === undefined ||
        (ctx.completedQuestsToday ?? 0) >= cond.minQuestsCompleted;
      const coinsOk =
        cond.minCoins === undefined || (ctx.coinsBalance ?? 0) >= cond.minCoins;
      return questsOk && coinsOk;
    }
    case 'CALENDAR_DAY': {
      const isoDate = toLocalIsoDate(ctx.now);
      const entries = ctx.holidays ?? [];
      const isPublic = isDateMatchingHolidayKind(isoDate, entries, 'PUBLIC_HOLIDAY');
      const isSchool = isDateMatchingHolidayKind(isoDate, entries, 'SCHOOL_HOLIDAY');
      if (cond.publicHolidayRule === 'SKIP_ON' && isPublic) return false;
      if (cond.publicHolidayRule === 'ONLY_ON' && !isPublic) return false;
      if (cond.schoolHolidayRule === 'SKIP_ON' && isSchool) return false;
      if (cond.schoolHolidayRule === 'ONLY_ON' && !isSchool) return false;
      return true;
    }
    default:
      return false;
  }
}

/**
 * Evaluates all enabled routines (lowest-to-highest priority so higher priority overrides)
 * on top of general app/category/web limits.
 */
export function evaluateRoutines(
  routines: RoutineRecord[],
  ctx: RoutineEvalContext,
): RoutineEvalResult {
  const sorted = routines
    .filter((r) => r.enabled)
    .slice()
    .sort((a, b) => a.priority - b.priority);

  const activeRoutineIds: string[] = [];
  const blockedCategoriesSet = new Set<AppCategory>();
  const forcedBlockedPackages = new Set<string>();
  let allowOnlyCategories: Set<AppCategory> | null = null;
  const blockedDomainsSet = new Set<string>(ctx.baseWebFilter?.blockedDomains ?? []);
  let safeWebForced = Boolean(ctx.baseWebFilter?.safeSearch);
  let bonusMinutesGranted = 0;
  let bonusCoinsGranted = 0;

  const appLimitMap = new Map<string, AppLimitRuleRecord>();
  for (const r of ctx.baseAppLimits) {
    appLimitMap.set(r.packageName, { ...r });
  }

  const categoryLimitMap = new Map<AppCategory, CategoryLimitRecord>();
  for (const cat of ctx.baseCategoryLimits) {
    categoryLimitMap.set(cat.category, { ...cat });
    if (cat.blocked || cat.dailyLimitMinutes === 0) {
      blockedCategoriesSet.add(cat.category);
    }
  }

  for (const routine of sorted) {
    const allMatch =
      routine.conditions.length === 0 ||
      routine.conditions.every((cond) => isConditionMet(cond, ctx));
    if (!allMatch) continue;

    activeRoutineIds.push(routine.routineId);

    for (const action of routine.actions) {
      switch (action.type) {
        case 'BLOCK_CATEGORIES':
          for (const cat of action.categories) blockedCategoriesSet.add(cat);
          break;
        case 'ALLOW_ONLY_CATEGORIES':
          allowOnlyCategories = new Set(action.categories);
          break;
        case 'OVERRIDE_APP_LIMIT': {
          const existing = appLimitMap.get(action.packageName);
          appLimitMap.set(action.packageName, {
            packageName: action.packageName,
            label: existing?.label ?? action.label ?? action.packageName,
            category: existing?.category,
            appCategory: existing?.appCategory,
            tags: existing?.tags,
            blocked: action.blocked,
            dailyLimitMinutes: action.dailyLimitMinutes,
            updatedAt: ctx.now.toISOString(),
          });
          if (action.blocked || action.dailyLimitMinutes === 0) {
            forcedBlockedPackages.add(action.packageName);
          } else {
            forcedBlockedPackages.delete(action.packageName);
          }
          break;
        }
        case 'OVERRIDE_CATEGORY_LIMIT': {
          const existing = categoryLimitMap.get(action.category);
          const minutes = Math.max(-1, Math.round(action.dailyLimitMinutes));
          categoryLimitMap.set(action.category, {
            category: action.category,
            labelSk: existing?.labelSk ?? CATEGORY_LABELS_SK[action.category],
            dailyLimitMinutes: minutes,
            blocked: minutes === 0,
            updatedAt: ctx.now.toISOString(),
          });
          if (minutes === 0) blockedCategoriesSet.add(action.category);
          else blockedCategoriesSet.delete(action.category);
          break;
        }
        case 'BLOCK_APP_PACKAGES':
          for (const pkg of action.packages) {
            const cleaned = pkg.trim();
            if (cleaned) forcedBlockedPackages.add(cleaned);
          }
          break;
        case 'ENABLE_SAFE_WEB':
          if (action.safeSearch !== false) safeWebForced = true;
          break;
        case 'BLOCK_WEB_DOMAINS':
          for (const d of action.domains) {
            const cleaned = d.trim().toLowerCase();
            if (cleaned) blockedDomainsSet.add(cleaned);
          }
          break;
        case 'GRANT_REWARD':
          bonusMinutesGranted += Math.max(0, Math.round(action.bonusMinutes ?? 0));
          bonusCoinsGranted += Math.max(0, Math.round(action.coins ?? 0));
          break;
      }
    }
  }

  const blockedPackagesSet = new Set<string>(forcedBlockedPackages);
  for (const rule of appLimitMap.values()) {
    const resolved = resolveEffectiveAppCap(
      rule.blocked,
      rule.dailyLimitMinutes,
      rule.childSelfCapMinutes,
    );
    rule.blocked = resolved.blocked;
    rule.dailyLimitMinutes = resolved.effectiveCapMinutes;
    if (resolved.blocked || resolved.effectiveCapMinutes === 0) {
      blockedPackagesSet.add(rule.packageName);
    }
  }

  // Apply category blocks & allow-only whitelist to known installed apps
  for (const app of ctx.installedApps ?? []) {
    const appCat = app.appCategory ?? categorizeApp(app.packageName, app.label, app.category).category;
    const isBlockedByCategory = blockedCategoriesSet.has(appCat);
    const isDeniedByAllowOnly = allowOnlyCategories !== null && !allowOnlyCategories.has(appCat);
    if (isBlockedByCategory || isDeniedByAllowOnly) {
      // Explicit positive override from a routine can still be respected if dailyLimitMinutes > 0 & !blocked
      const explicitRule = appLimitMap.get(app.packageName);
      if (explicitRule && !explicitRule.blocked && explicitRule.dailyLimitMinutes > 0 && !forcedBlockedPackages.has(app.packageName)) {
        continue;
      }
      blockedPackagesSet.add(app.packageName);
    }
  }

  return {
    activeRoutineIds,
    blockedCategories: [...blockedCategoriesSet],
    allowOnlyCategories: allowOnlyCategories ? [...allowOnlyCategories] : null,
    blockedPackages: [...blockedPackagesSet],
    effectiveAppLimits: [...appLimitMap.values()],
    effectiveCategoryLimits: [...categoryLimitMap.values()],
    blockedWebDomains: [...blockedDomainsSet],
    safeWebForced,
    bonusMinutesGranted,
    bonusCoinsGranted,
  };
}
