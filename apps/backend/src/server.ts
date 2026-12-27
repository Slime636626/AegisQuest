import http from 'node:http';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { applyQuestReward, signBreakGlassChallenge, signCanonicalJson } from '@aegisquest/shared-core';
import type {
  AuthPrincipal,
  IAuthProvider,
  IBlobStorage,
  IPushProvider,
  IRealtimeBus,
} from './ports/index.js';
import {
  InMemoryBlobStorage,
  LocalAuthAdapter,
  LocalDiskBlobStorage,
  LocalPushAdapter,
  LocalRealtimeBus,
} from './adapters/local/index.js';
import { loadFirebaseRuntimeConfig } from './adapters/firebase/index.js';
import {
  AegisStore,
  LocalFileStore,
  type AppCategory,
  type AppLimitRuleRecord,
  type BrowserMode,
  type CategoryLimitRecord,
  type DeviceRecord,
  type EnrollTokenRecord,
  type GoalMilestone,
  type HabitGoalRecord,
  type HabitTrackingMode,
  type HabitWeightTier,
  type InstalledAppRecord,
  type ParentMessageRecord,
  type RoutineAction,
  type RoutineCondition,
  type RoutineRecord,
  type TimePoolRecord,
  type ValuationStatus,
  type WebFilterPolicyRecord,
} from './db/store.js';
import {
  buildDefaultCategoryLimits,
  buildDefaultWebFilterPolicy,
  categorizeApp,
  CATEGORY_LABELS_SK,
  evaluateRoutines,
} from './lib/routines-and-categories.js';
import {
  fetchCountryHolidays,
  type HolidayEntry,
  type HolidayFetchResult,
} from './lib/holiday-calendar.js';
import {
  computeAvatarBonusMultipliers,
  COSMETIC_CATALOG,
  createDefaultHeroAvatar,
  findCosmeticItem,
  validateChildSelfLimit,
  type HeroBaseClass,
} from './lib/habitica-and-self-limits.js';
import {
  buildOtpAuthUri,
  generateTotpSecretBase32,
  verifyTotpCode,
} from './lib/totp.js';
import type { BindingMode } from './db/schema.js';
import type { PgStore } from './db/pg-store.js';

export interface AegisContext {
  store: AegisStore;
  auth: IAuthProvider;
  push: IPushProvider;
  storage: IBlobStorage;
  bus: IRealtimeBus;
  pgStore?: PgStore;
}

export interface BuildServerOptions {
  useInMemoryDb?: boolean;
  dataFilePath?: string;
  storageDir?: string;
  authProvider?: IAuthProvider;
  pushProvider?: IPushProvider;
  storageProvider?: IBlobStorage;
  realtimeBus?: IRealtimeBus;
  pgStore?: PgStore;
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
  corsOrigins?: string[];
  verifyGoogleIdToken?: (
    idToken: string,
  ) => Promise<{ email: string; emailVerified?: boolean; name?: string } | null>;
}

export interface InjectRequest {
  method: string;
  url: string;
  headers?: Record<string, string | undefined>;
  payload?: unknown;
}

export interface InjectResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
  json: <T = any>() => T;
}

export interface AegisServer {
  aegisCtx: AegisContext;
  ready: () => Promise<void>;
  close: () => Promise<void>;
  listen: (opts: { port: number; host?: string }) => Promise<string>;
  address: () => AddressInfo | string | null;
  inject: (req: InjectRequest) => Promise<InjectResponse>;
}

interface HttpResult {
  statusCode: number;
  body: unknown;
  headers?: Record<string, string>;
  rawBody?: Buffer;
}

const VALID_PLATFORMS = new Set<DeviceRecord['platform']>([
  'ANDROID',
  'IOS',
  'WINDOWS',
  'MACOS',
  'LINUX',
  'CHROMEOS',
  'TV',
]);

const VALID_BINDING_MODES = new Set<BindingMode>(['DEVICE_1_TO_1', 'OS_USER_SID', 'OS_USER_UID']);
const DEMO_PARENT_EMAIL = 'parent@novakovci.demo';
const DEMO_PARENT_PASSWORD = 'AegisDemo123!';

function normalizeHeaders(headers?: Record<string, string | string[] | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  if (!headers) return out;
  for (const [k, v] of Object.entries(headers)) {
    if (typeof v === 'string') out[k.toLowerCase()] = v;
    else if (Array.isArray(v) && v.length > 0) out[k.toLowerCase()] = v[0];
  }
  return out;
}

function matchPath(pattern: string, pathname: string): Record<string, string> | null {
  const pParts = pattern.split('/').filter(Boolean);
  const aParts = pathname.split('/').filter(Boolean);
  if (pParts.length !== aParts.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < pParts.length; i++) {
    if (pParts[i].startsWith(':')) {
      params[pParts[i].slice(1)] = decodeURIComponent(aParts[i]);
    } else if (pParts[i] !== aParts[i]) {
      return null;
    }
  }
  return params;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function generateEnrollCode(): string {
  const bytes = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `AEG-${bytes}`;
}

function buildCorsHeaders(origin?: string, allowedOrigins?: string[]): Record<string, string> {
  const allowOrigin =
    allowedOrigins && allowedOrigins.length > 0
      ? origin && allowedOrigins.includes(origin)
        ? origin
        : allowedOrigins[0]
      : origin || '*';
  return {
    'access-control-allow-origin': allowOrigin,
    'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'access-control-allow-headers': 'Authorization, Content-Type, Accept',
    'access-control-max-age': '86400',
  };
}

function normalizeInstalledApps(rawApps: unknown, nowIso: string): InstalledAppRecord[] {
  if (!Array.isArray(rawApps)) return [];
  const byPkg = new Map<string, InstalledAppRecord>();
  for (const raw of rawApps) {
    const rec = asRecord(raw);
    const packageName = String(rec.packageName ?? '').trim();
    if (!packageName) continue;
    const label = String(rec.label ?? packageName).trim() || packageName;
    const category = String(rec.category ?? 'Aplikácia').trim() || 'Aplikácia';
    const isSystemApp = typeof rec.isSystemApp === 'boolean' ? rec.isSystemApp : false;
    const usedRaw = Number(rec.usedMinutesToday ?? 0);
    const usedMinutesToday = Number.isFinite(usedRaw) ? Math.max(0, Math.round(usedRaw)) : 0;
    const lastDetectedAt =
      typeof rec.lastDetectedAt === 'string' && rec.lastDetectedAt.trim()
        ? rec.lastDetectedAt.trim()
        : nowIso;
    const categorized = categorizeApp(packageName, label, category);
    const appCategory =
      typeof rec.appCategory === 'string' && rec.appCategory in CATEGORY_LABELS_SK
        ? (rec.appCategory as AppCategory)
        : categorized.category;
    const tags = Array.isArray(rec.tags)
      ? rec.tags.map((t) => String(t).trim()).filter(Boolean)
      : categorized.tags;
    byPkg.set(packageName, {
      packageName,
      label,
      category,
      appCategory,
      tags,
      isSystemApp,
      usedMinutesToday,
      lastDetectedAt,
    });
  }
  return [...byPkg.values()];
}

function normalizeAppLimit(raw: unknown, nowIso: string): AppLimitRuleRecord | null {
  const rec = asRecord(raw);
  const packageName = String(rec.packageName ?? '').trim();
  if (!packageName) return null;
  const label = String(rec.label ?? packageName).trim() || packageName;
  const category =
    typeof rec.category === 'string' && rec.category.trim() ? rec.category.trim() : undefined;
  const blocked = Boolean(rec.blocked);
  const limitRaw = Number(rec.dailyLimitMinutes ?? (blocked ? 0 : 60));
  const dailyLimitMinutes = Number.isFinite(limitRaw) ? Math.max(0, Math.round(limitRaw)) : 60;
  return {
    packageName,
    label,
    category,
    blocked,
    dailyLimitMinutes,
    updatedAt: nowIso,
  };
}

function computeBlockedPackages(appLimits: AppLimitRuleRecord[]): string[] {
  return appLimits
    .filter((rule) => rule.blocked === true || rule.dailyLimitMinutes <= 0)
    .map((rule) => rule.packageName);
}

async function defaultVerifyGoogleIdToken(
  idToken: string,
): Promise<{ email: string; emailVerified?: boolean; name?: string } | null> {
  const apiKey = (process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY || '').trim();
  if (apiKey) {
    try {
      const res = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ idToken }),
        },
      );
      if (!res.ok) return null;
      const data = asRecord(await res.json());
      const users = Array.isArray(data.users) ? data.users : [];
      const first = asRecord(users[0]);
      const email = String(first.email ?? '').trim().toLowerCase();
      if (!email) return null;
      return {
        email,
        emailVerified: Boolean(first.emailVerified),
        name: typeof first.displayName === 'string' ? first.displayName : undefined,
      };
    } catch {
      return null;
    }
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as Record<
      string,
      unknown
    >;
    const email = String(payload.email ?? '').trim().toLowerCase();
    const emailVerified = payload.email_verified === true;
    const exp = typeof payload.exp === 'number' ? payload.exp : undefined;
    if (!email || !email.includes('@') || !emailVerified) return null;
    if (exp !== undefined && exp < Math.floor(Date.now() / 1000)) return null;
    return {
      email,
      emailVerified,
      name: typeof payload.name === 'string' ? payload.name : undefined,
    };
  } catch {
    return null;
  }
}

function remainingMinutesForPool(pool: TimePoolRecord, now: Date = new Date()): number {
  const day = now.getDay();
  const isWeekend = day === 0 || day === 6;
  const baseLimit = isWeekend ? pool.weekendLimitMinutes : pool.dailyLimitMinutes;
  return Math.max(0, baseLimit + pool.bonusMinutesToday - pool.usedMinutesToday);
}

export async function buildServer(opts: BuildServerOptions = {}): Promise<AegisServer> {
  const store: AegisStore = opts.useInMemoryDb
    ? new AegisStore()
    : new LocalFileStore(opts.dataFilePath ?? process.env.AEGIS_DATA_FILE ?? './data/aegis-store.json');
  const auth: IAuthProvider = opts.authProvider ?? new LocalAuthAdapter();
  const push: IPushProvider = opts.pushProvider ?? new LocalPushAdapter();
  const storage: IBlobStorage =
    opts.storageProvider ??
    (opts.useInMemoryDb
      ? new InMemoryBlobStorage()
      : new LocalDiskBlobStorage(opts.storageDir ?? './data/blobs'));
  const bus: IRealtimeBus = opts.realtimeBus ?? new LocalRealtimeBus();
  const pgStore = opts.pgStore;
  const firebaseConfig = loadFirebaseRuntimeConfig();

  const rateLimitMax = opts.rateLimitMax ?? 300;
  const rateLimitWindowMs = opts.rateLimitWindowMs ?? 60_000;
  const ipBuckets = new Map<string, { count: number; resetAt: number }>();
  const holidayCache = new Map<string, HolidayFetchResult>();

  const aegisCtx: AegisContext = { store, auth, push, storage, bus, pgStore };
  const localAuth = auth as Partial<LocalAuthAdapter>;

  const activeSseResponses = new Set<http.ServerResponse>();

  function persist(): void {
    store.save();
  }

  function checkRateLimit(clientIp: string): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    const bucket = ipBuckets.get(clientIp);
    if (!bucket || now >= bucket.resetAt) {
      ipBuckets.set(clientIp, { count: 1, resetAt: now + rateLimitWindowMs });
      return { allowed: true, retryAfterSec: 0 };
    }
    bucket.count += 1;
    if (bucket.count > rateLimitMax) {
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  async function broadcast(familyId: string, event: Record<string, unknown>): Promise<void> {
    await bus.publish(`family:${familyId}`, {
      ...event,
      timestamp: new Date().toISOString(),
    });
  }

  function buildSignedPolicy(device: DeviceRecord): {
    snapshot: Record<string, unknown>;
    signature: string;
    serverPublicKeyPem: string;
    timePools: TimePoolRecord[];
  } | null {
    const family = store.families.get(device.familyId);
    if (!family) return null;
    const rules = store.getOrCreateFamilyRules(device.familyId);
    const appLimits = rules.appLimits ?? [];
    const categoryLimits =
      Array.isArray(rules.categoryLimits) && rules.categoryLimits.length > 0
        ? rules.categoryLimits
        : buildDefaultCategoryLimits();
    const webFilter: WebFilterPolicyRecord = rules.webFilter ?? {
      ...buildDefaultWebFilterPolicy(),
      blockedServices: [...rules.blockedServices],
      allowlistDomains: [...rules.allowlist],
      browserMode: rules.browserMode,
    };
    const routines = [...store.routines.values()].filter((r) => r.familyId === device.familyId);
    const child = store.children.get(device.childId);
    const latestPing = store.locationPings
      .filter((p) => p.familyId === device.familyId && p.childId === device.childId)
      .at(-1);
    const geofenceZones = [...store.geofenceZones.values()].filter(
      (z) => z.familyId === device.familyId,
    );
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const completedQuestsToday = [...store.submissions.values()].filter(
      (s) =>
        s.familyId === device.familyId &&
        s.childId === device.childId &&
        s.status === 'APPROVED' &&
        (s.reviewedAt ?? s.submittedAt).slice(0, 10) === todayPrefix,
    ).length;
    const evalResult = evaluateRoutines(routines, {
      now: new Date(),
      location: latestPing ? { lat: latestPing.lat, lng: latestPing.lng } : null,
      geofenceZones,
      holidays: rules.holidays ?? [],
      completedQuestsToday,
      coinsBalance: child?.coins ?? 0,
      baseAppLimits: appLimits,
      baseCategoryLimits: categoryLimits,
      installedApps: device.installedApps ?? [],
      baseWebFilter: webFilter,
    });
    const blockedPackages = [...new Set([...computeBlockedPackages(appLimits), ...evalResult.blockedPackages])];
    const timePools = store.listTimePoolsForChild(device.familyId, device.childId);
    const sharedPool = timePools.find((p) => p.category === 'SHARED');
    const remainingSharedMinutes = sharedPool ? remainingMinutesForPool(sharedPool) : 120;
    const issuedAt = new Date().toISOString();

    const snapshot: Record<string, unknown> = {
      schemaVersion: '1.0.0',
      familyId: device.familyId,
      deviceId: device.deviceId,
      childId: device.childId,
      bindingMode: device.bindingMode,
      issuedAt,
      rules: {
        blockedServices: rules.blockedServices,
        browserMode: rules.browserMode,
        allowlist: rules.allowlist,
        allowedApps: rules.allowedApps,
        lockedApps: rules.lockedApps,
        appLimits: evalResult.effectiveAppLimits,
        categoryLimits: evalResult.effectiveCategoryLimits,
        blockedPackages,
        webFilter,
        routines,
        activeRoutineIds: evalResult.activeRoutineIds,
        countryCode: rules.countryCode ?? 'SK',
        holidays: rules.holidays ?? [],
      },
      remainingSharedMinutes,
      locked: remainingSharedMinutes <= 0,
    };
    const signature = signCanonicalJson(snapshot, family.signingPrivateKeyPem);
    return {
      snapshot,
      signature,
      serverPublicKeyPem: family.signingPublicKeyPem,
      timePools,
    };
  }

  async function requireAuth(
    headers: Record<string, string>,
    queryToken?: string | null,
  ): Promise<AuthPrincipal | null> {
    const raw = headers['authorization'];
    let token = '';
    if (raw && raw.startsWith('Bearer ')) {
      token = raw.slice('Bearer '.length).trim();
    } else if (queryToken) {
      token = queryToken.trim();
    }
    if (!token) return null;
    return auth.verifyToken(token);
  }

  async function issueTokenFor(principal: AuthPrincipal): Promise<string> {
    return localAuth.issueToken ? localAuth.issueToken(principal) : '';
  }

  async function handleRequest(
    methodRaw: string,
    urlRaw: string,
    headersRaw: Record<string, string>,
    rawBody: unknown,
    clientIp = '127.0.0.1',
  ): Promise<HttpResult> {
    const method = methodRaw.toUpperCase();
    const parsedUrl = new URL(urlRaw, 'http://localhost');
    const pathname = parsedUrl.pathname;
    const body = asRecord(rawBody);
    const cors = buildCorsHeaders(headersRaw['origin'], opts.corsOrigins);

    if (method === 'OPTIONS') {
      return { statusCode: 204, body: '', headers: cors };
    }

    const limit = checkRateLimit(clientIp);
    if (!limit.allowed) {
      return {
        statusCode: 429,
        body: { error: 'RATE_LIMITED' },
        headers: { ...cors, 'retry-after': String(limit.retryAfterSec) },
      };
    }

    // Health check
    if (method === 'GET' && pathname === '/api/health') {
      return {
        statusCode: 200,
        headers: cors,
        body: {
          ok: true,
          service: 'aegisquest-backend',
          storage: opts.useInMemoryDb ? 'memory' : pgStore ? 'postgres' : 'local-file',
          firebase: {
            configured: firebaseConfig.configured,
            mode: firebaseConfig.mode,
            projectId: firebaseConfig.projectId ?? null,
            storageProvider: firebaseConfig.storageProvider,
          },
        },
      };
    }

    // Create family (onboarding empty-state flow)
    if (method === 'POST' && pathname === '/api/families/create') {
      const familyName = String(body.familyName ?? '').trim();
      if (!familyName) {
        return { statusCode: 400, headers: cors, body: { error: 'INVALID_FAMILY_NAME' } };
      }
      const existingPrincipal = await requireAuth(headersRaw, parsedUrl.searchParams.get('token'));
      if (existingPrincipal) {
        if (existingPrincipal.role !== 'PARENT') {
          return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
        }
        const family = store.createFamily(familyName);
        store.getOrCreateFamilyRules(family.familyId);
        const existingUser = store.users.get(existingPrincipal.userId);
        if (existingUser) {
          existingUser.familyId = family.familyId;
        }
        if (pgStore) await pgStore.upsertFamily(family);
        persist();
        const token = await issueTokenFor({
          userId: existingPrincipal.userId,
          familyId: family.familyId,
          role: 'PARENT',
          email: existingPrincipal.email,
        });
        return {
          statusCode: 201,
          headers: cors,
          body: {
            token,
            familyId: family.familyId,
            familyName: family.familyName,
            signingPublicKeyPem: family.signingPublicKeyPem,
            createdAt: family.createdAt,
          },
        };
      }

      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');
      if (!email || password.length < 6) {
        return { statusCode: 401, headers: cors, body: { error: 'UNAUTHORIZED' } };
      }
      if (store.findUserByEmail(email)) {
        return { statusCode: 409, headers: cors, body: { error: 'EMAIL_EXISTS' } };
      }
      const passwordHash = localAuth.hashPassword
        ? await localAuth.hashPassword(password)
        : password;
      const family = store.createFamily(familyName);
      store.getOrCreateFamilyRules(family.familyId);
      const user = store.createUser({
        familyId: family.familyId,
        email,
        passwordHash,
        role: 'PARENT',
        pushToken: typeof body.pushToken === 'string' ? body.pushToken : undefined,
      });
      if (pgStore) await pgStore.upsertFamily(family);
      persist();
      const token = await issueTokenFor({
        userId: user.userId,
        familyId: family.familyId,
        role: 'PARENT',
        email: user.email,
      });
      return {
        statusCode: 201,
        headers: cors,
        body: {
          token,
          userId: user.userId,
          familyId: family.familyId,
          familyName: family.familyName,
          signingPublicKeyPem: family.signingPublicKeyPem,
          createdAt: family.createdAt,
        },
      };
    }

    // Auth: register family + primary parent
    if (method === 'POST' && pathname === '/api/auth/register') {
      const familyName = String(body.familyName ?? '').trim();
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');
      if (!familyName || !email || password.length < 6) {
        return { statusCode: 400, headers: cors, body: { error: 'INVALID_REGISTRATION' } };
      }
      if (store.findUserByEmail(email)) {
        return { statusCode: 409, headers: cors, body: { error: 'EMAIL_EXISTS' } };
      }
      const passwordHash = localAuth.hashPassword
        ? await localAuth.hashPassword(password)
        : password;
      const family = store.createFamily(familyName);
      store.getOrCreateFamilyRules(family.familyId);
      const user = store.createUser({
        familyId: family.familyId,
        email,
        passwordHash,
        role: 'PARENT',
        pushToken: typeof body.pushToken === 'string' ? body.pushToken : undefined,
      });
      if (pgStore) await pgStore.upsertFamily(family);
      persist();
      const token = await issueTokenFor({
        userId: user.userId,
        familyId: family.familyId,
        role: 'PARENT',
        email: user.email,
      });
      return {
        statusCode: 201,
        headers: cors,
        body: {
          token,
          userId: user.userId,
          familyId: family.familyId,
          signingPublicKeyPem: family.signingPublicKeyPem,
        },
      };
    }

    // Holidays lookup (public & school holidays via OpenHolidays -> Nager.Date -> offline defaults)
    if (method === 'GET' && pathname === '/api/holidays') {
      const country = (parsedUrl.searchParams.get('country') ?? 'SK').trim().toUpperCase().slice(0, 2) || 'SK';
      const yearNum = Number(parsedUrl.searchParams.get('year') ?? new Date().getFullYear());
      const year = Number.isFinite(yearNum) && yearNum >= 2000 && yearNum <= 2100 ? Math.round(yearNum) : new Date().getFullYear();
      const cacheKey = `${country}:${year}`;
      let result = holidayCache.get(cacheKey);
      if (!result) {
        result = await fetchCountryHolidays(country, year);
        holidayCache.set(cacheKey, result);
      }
      return { statusCode: 200, headers: cors, body: result };
    }

    // Auth: Google Sign-In
    if (method === 'POST' && pathname === '/api/auth/google') {
      const idToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';
      if (!idToken) {
        return { statusCode: 400, headers: cors, body: { error: 'INVALID_GOOGLE_TOKEN' } };
      }
      const verifier = opts.verifyGoogleIdToken ?? defaultVerifyGoogleIdToken;
      const verified = await verifier(idToken);
      if (!verified || !verified.email) {
        return { statusCode: 401, headers: cors, body: { error: 'INVALID_GOOGLE_TOKEN' } };
      }
      const email = verified.email.trim().toLowerCase();
      let user = store.findUserByEmail(email);
      let isNewUser = false;

      if (!user) {
        isNewUser = true;
        const requestedFamilyName =
          typeof body.familyName === 'string' ? body.familyName.trim() : '';
        const displayName =
          (typeof body.displayName === 'string' ? body.displayName.trim() : '') ||
          verified.name?.trim() ||
          email.split('@')[0];
        const familyName = requestedFamilyName || `Rodina ${displayName}`;
        const family = store.createFamily(familyName);
        store.getOrCreateFamilyRules(family.familyId);
        const randomPassword = crypto.randomBytes(24).toString('base64url');
        const passwordHash = localAuth.hashPassword
          ? await localAuth.hashPassword(randomPassword)
          : randomPassword;
        user = store.createUser({
          familyId: family.familyId,
          email,
          passwordHash,
          role: 'PARENT',
        });
        if (pgStore) await pgStore.upsertFamily(family);
        persist();
      }

      const family = store.families.get(user.familyId);
      const token = await issueTokenFor({
        userId: user.userId,
        familyId: user.familyId,
        role: 'PARENT',
        email: user.email,
      });

      return {
        statusCode: isNewUser ? 201 : 200,
        headers: cors,
        body: {
          token,
          userId: user.userId,
          familyId: user.familyId,
          role: 'PARENT',
          email: user.email,
          signingPublicKeyPem: family?.signingPublicKeyPem,
          isNewUser,
        },
      };
    }

    // Auth: login
    if (method === 'POST' && pathname === '/api/auth/login') {
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');
      const user = store.findUserByEmail(email);
      if (!user) return { statusCode: 401, headers: cors, body: { error: 'INVALID_CREDENTIALS' } };
      const ok = localAuth.verifyPassword
        ? await localAuth.verifyPassword(password, user.passwordHash)
        : password === user.passwordHash;
      if (!ok) return { statusCode: 401, headers: cors, body: { error: 'INVALID_CREDENTIALS' } };
      const family = store.families.get(user.familyId);
      const token = await issueTokenFor({
        userId: user.userId,
        familyId: user.familyId,
        role: user.role,
        email: user.email,
      });
      return {
        statusCode: 200,
        headers: cors,
        body: {
          token,
          userId: user.userId,
          familyId: user.familyId,
          role: user.role,
          email: user.email,
          signingPublicKeyPem: family?.signingPublicKeyPem,
        },
      };
    }

    // Demo seed (idempotent)
    if (method === 'POST' && pathname === '/api/demo/seed') {
      let existingParent = store.findUserByEmail(DEMO_PARENT_EMAIL);
      let seeded = false;
      if (!existingParent) {
        seeded = true;
        const family = store.createFamily('Novákovci');
        const rules = store.getOrCreateFamilyRules(family.familyId);
        rules.blockedServices = ['tiktok', 'roblox'];
        rules.browserMode = 'BLOCKLIST_PLUS_SERVICES';
        rules.allowlist = ['wikipedia.org', 'khanacademy.org', 'scratch.mit.edu'];

        const passwordHash = localAuth.hashPassword
          ? await localAuth.hashPassword(DEMO_PARENT_PASSWORD)
          : DEMO_PARENT_PASSWORD;
        existingParent = store.createUser({
          familyId: family.familyId,
          email: DEMO_PARENT_EMAIL,
          passwordHash,
          role: 'PARENT',
        });

        const child = store.createChild({ familyId: family.familyId, name: 'Alex', age: 10 });
        child.level = 3;
        child.xp = 240;
        child.coins = 120;
        child.streakDays = 5;
        child.lastQuestDate = new Date().toISOString().slice(0, 10);
        child.badges = ['FIRST_QUEST', 'STREAK_3'];

        store.upsertTimePool({
          familyId: family.familyId,
          childId: child.childId,
          category: 'SHARED',
          dailyLimitMinutes: 120,
          weekendLimitMinutes: 180,
          usedMinutesToday: 25,
          bonusMinutesToday: 15,
        });
        store.upsertTimePool({
          familyId: family.familyId,
          childId: child.childId,
          category: 'GAMING',
          dailyLimitMinutes: 60,
          weekendLimitMinutes: 90,
          usedMinutesToday: 10,
          bonusMinutesToday: 0,
        });

        const now = new Date().toISOString();
        const q1 = {
          questId: crypto.randomUUID(),
          familyId: family.familyId,
          childId: child.childId,
          title: 'Upratať izbu',
          type: 'CHORE' as const,
          xpReward: 50,
          coinsReward: 40,
          active: true,
          createdAt: now,
        };
        const q2 = {
          questId: crypto.randomUUID(),
          familyId: family.familyId,
          childId: child.childId,
          title: 'Domáca úloha z matematiky',
          type: 'HOMEWORK' as const,
          xpReward: 70,
          coinsReward: 50,
          active: true,
          createdAt: now,
        };
        const q3 = {
          questId: crypto.randomUUID(),
          familyId: family.familyId,
          childId: child.childId,
          title: '20 min čítanie',
          type: 'READING' as const,
          xpReward: 40,
          coinsReward: 30,
          active: true,
          createdAt: now,
        };
        store.quests.set(q1.questId, q1);
        store.quests.set(q2.questId, q2);
        store.quests.set(q3.questId, q3);

        const sub = {
          submissionId: crypto.randomUUID(),
          familyId: family.familyId,
          questId: q1.questId,
          childId: child.childId,
          status: 'PENDING' as const,
          note: 'Izba uprataná, posteľ ustlaná!',
          submittedAt: now,
        };
        store.submissions.set(sub.submissionId, sub);

        const items = [
          {
            id: crypto.randomUUID(),
            familyId: family.familyId,
            title: '+15 min Zábava',
            kind: 'SYSTEM_BONUS_MINUTES' as const,
            costCoins: 40,
            dailyCapPerChild: 2,
            minutesDelta: 15,
          },
          {
            id: crypto.randomUUID(),
            familyId: family.familyId,
            title: '+30 min Večierka',
            kind: 'SYSTEM_BEDTIME_EXTENSION' as const,
            costCoins: 60,
            dailyCapPerChild: 1,
            minutesDelta: 30,
          },
          {
            id: crypto.randomUUID(),
            familyId: family.familyId,
            title: 'Zmrzlina',
            kind: 'REAL_WORLD' as const,
            costCoins: 80,
            dailyCapPerChild: 1,
          },
        ];
        for (const item of items) store.rewardItems.set(item.id, item);

        const androidDevice: DeviceRecord = {
          deviceId: crypto.randomUUID(),
          familyId: family.familyId,
          childId: child.childId,
          platform: 'ANDROID',
          bindingMode: 'DEVICE_1_TO_1',
          displayName: 'Pixel 8 (Alex)',
          lastSyncAt: now,
          createdAt: now,
        };
        const windowsDevice: DeviceRecord = {
          deviceId: crypto.randomUUID(),
          familyId: family.familyId,
          childId: child.childId,
          platform: 'WINDOWS',
          bindingMode: 'OS_USER_SID',
          osSubjectId: 'S-1-5-21-1001',
          displayName: 'Rodinné PC',
          lastSyncAt: now,
          createdAt: now,
        };
        store.devices.set(androidDevice.deviceId, androidDevice);
        store.devices.set(windowsDevice.deviceId, windowsDevice);

        const zone = {
          zoneId: crypto.randomUUID(),
          familyId: family.familyId,
          name: 'Domov',
          lat: 48.1486,
          lng: 17.1077,
          radiusMeters: 150,
          createdAt: now,
        };
        store.geofenceZones.set(zone.zoneId, zone);
        store.locationPings.push({
          pingId: crypto.randomUUID(),
          familyId: family.familyId,
          childId: child.childId,
          lat: 48.1487,
          lng: 17.1078,
          accuracyMeters: 12,
          recordedAt: now,
        });

        persist();
      }

      const family = store.families.get(existingParent.familyId)!;
      const children = [...store.children.values()].filter((c) => c.familyId === family.familyId);
      const child = children[0];
      const devices = [...store.devices.values()].filter((d) => d.familyId === family.familyId);
      const parentToken = await issueTokenFor({
        userId: existingParent.userId,
        familyId: family.familyId,
        role: 'PARENT',
        email: existingParent.email,
      });
      const childToken = child
        ? await issueTokenFor({
            userId: child.childId,
            familyId: family.familyId,
            role: 'CHILD',
            childId: child.childId,
          })
        : '';

      return {
        statusCode: 200,
        headers: cors,
        body: {
          seeded,
          familyId: family.familyId,
          familyName: family.familyName,
          parentEmail: DEMO_PARENT_EMAIL,
          parentPassword: DEMO_PARENT_PASSWORD,
          parentToken,
          childId: child?.childId,
          childName: child?.name,
          childToken,
          signingPublicKeyPem: family.signingPublicKeyPem,
          devices,
        },
      };
    }

    // Device enroll: allow unauthenticated code-based exchange OR authenticated parent enrollment
    if (method === 'POST' && pathname === '/api/devices/enroll') {
      const codeRaw = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
      if (codeRaw) {
        const record = store.enrollTokens.get(codeRaw);
        if (!record) {
          return { statusCode: 404, headers: cors, body: { error: 'INVALID_ENROLL_CODE' } };
        }
        if (record.usedAt) {
          return { statusCode: 409, headers: cors, body: { error: 'ENROLL_CODE_USED' } };
        }
        if (Date.parse(record.expiresAt) < Date.now()) {
          return { statusCode: 410, headers: cors, body: { error: 'ENROLL_CODE_EXPIRED' } };
        }
        const family = store.families.get(record.familyId);
        if (!family) {
          return { statusCode: 404, headers: cors, body: { error: 'FAMILY_NOT_FOUND' } };
        }
        const platformCandidate = String(body.platform ?? record.platform ?? 'ANDROID').toUpperCase() as DeviceRecord['platform'];
        const platform = VALID_PLATFORMS.has(platformCandidate) ? platformCandidate : 'ANDROID';
        const device: DeviceRecord = {
          deviceId: crypto.randomUUID(),
          familyId: record.familyId,
          childId: record.childId,
          platform,
          bindingMode: record.bindingMode,
          osSubjectId: typeof body.osSubjectId === 'string' ? body.osSubjectId : record.osSubjectId,
          displayName: String(body.displayName ?? record.displayName ?? `${platform} Device`).trim(),
          publicKeyPem: typeof body.publicKeyPem === 'string' ? body.publicKeyPem : undefined,
          createdAt: new Date().toISOString(),
        };
        record.usedAt = device.createdAt;
        store.devices.set(device.deviceId, device);
        if (pgStore) await pgStore.upsertDevice(device);
        persist();

        const deviceToken = await issueTokenFor({
          userId: device.deviceId,
          familyId: device.familyId,
          role: 'CHILD',
          childId: device.childId,
          deviceId: device.deviceId,
        });
        const signed = buildSignedPolicy(device);
        await broadcast(device.familyId, {
          type: 'DEVICE_ENROLLED',
          deviceId: device.deviceId,
          childId: device.childId,
          platform: device.platform,
        });

        return {
          statusCode: 201,
          headers: cors,
          body: {
            device,
            deviceToken,
            serverPublicKeyPem: family.signingPublicKeyPem,
            snapshot: signed?.snapshot,
            signature: signed?.signature,
          },
        };
      }
    }

    // Authenticated endpoints below
    const principal = await requireAuth(headersRaw, parsedUrl.searchParams.get('token'));
    if (!principal) {
      return { statusCode: 401, headers: cors, body: { error: 'UNAUTHORIZED' } };
    }

    // Parent live overview
    if (method === 'GET' && pathname === '/api/families/overview') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const family = store.families.get(principal.familyId);
      if (!family) return { statusCode: 404, headers: cors, body: { error: 'FAMILY_NOT_FOUND' } };
      const children = [...store.children.values()].filter((c) => c.familyId === principal.familyId);
      const timePools = [...store.timePools.values()].filter((p) => p.familyId === principal.familyId);
      const devices = [...store.devices.values()].filter((d) => d.familyId === principal.familyId);
      const quests = [...store.quests.values()].filter((q) => q.familyId === principal.familyId);
      const submissions = [...store.submissions.values()].filter((s) => s.familyId === principal.familyId);
      const rewardItems = [...store.rewardItems.values()].filter((i) => i.familyId === principal.familyId);
      const exceptionRequests = [...store.exceptionRequests.values()].filter(
        (e) => e.familyId === principal.familyId,
      );
      const geofenceZones = [...store.geofenceZones.values()].filter(
        (z) => z.familyId === principal.familyId,
      );
      const locationPings = store.locationPings
        .filter((p) => p.familyId === principal.familyId)
        .slice(-50);
      const tamperEvents = store.tamperEvents
        .filter((t) => t.familyId === principal.familyId)
        .slice(-50);
      const rules = store.getOrCreateFamilyRules(principal.familyId);
      const routines = [...store.routines.values()].filter((r) => r.familyId === principal.familyId);
      const habits = [...store.habits.values()].filter((h) => h.familyId === principal.familyId);
      const parentMessages = [...store.parentMessages.values()].filter(
        (m) => m.familyId === principal.familyId,
      );
      const categoryLimits =
        Array.isArray(rules.categoryLimits) && rules.categoryLimits.length > 0
          ? rules.categoryLimits
          : buildDefaultCategoryLimits();
      const webFilter: WebFilterPolicyRecord = rules.webFilter ?? {
        ...buildDefaultWebFilterPolicy(),
        blockedServices: [...rules.blockedServices],
        allowlistDomains: [...rules.allowlist],
        browserMode: rules.browserMode,
      };

      return {
        statusCode: 200,
        headers: cors,
        body: {
          family: {
            familyId: family.familyId,
            familyName: family.familyName,
            signingPublicKeyPem: family.signingPublicKeyPem,
            createdAt: family.createdAt,
          },
          children,
          timePools,
          devices,
          quests,
          submissions,
          pendingSubmissions: submissions.filter((s) => s.status === 'PENDING'),
          rewardItems,
          exceptionRequests,
          pendingExceptions: exceptionRequests.filter((e) => e.status === 'PENDING'),
          rules,
          categoryLimits,
          webFilter,
          routines,
          habits,
          parentMessages,
          geofenceZones,
          locationPings,
          tamperEvents,
        },
      };
    }

    // Child-only RPG profile & active status (strictly NO parent data!)
    if (method === 'GET' && pathname === '/api/child/me') {
      const targetChildId =
        principal.role === 'CHILD' && principal.childId
          ? principal.childId
          : parsedUrl.searchParams.get('childId') ?? '';
      const child = store.children.get(targetChildId);
      if (!child || child.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'CHILD_NOT_FOUND' } };
      }
      if (principal.role === 'CHILD' && principal.childId !== child.childId) {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const timePools = store.listTimePoolsForChild(principal.familyId, child.childId);
      const sharedPool = timePools.find((p) => p.category === 'SHARED');
      const remainingSharedMinutes = sharedPool ? remainingMinutesForPool(sharedPool) : 120;
      const rules = store.getOrCreateFamilyRules(principal.familyId);
      const quests = [...store.quests.values()].filter(
        (q) => q.familyId === principal.familyId && q.childId === child.childId && q.active,
      );
      const submissions = [...store.submissions.values()].filter(
        (s) => s.familyId === principal.familyId && s.childId === child.childId,
      );
      const rewardItems = [...store.rewardItems.values()].filter(
        (i) => i.familyId === principal.familyId,
      );
      const exceptionRequests = [...store.exceptionRequests.values()].filter(
        (e) => e.familyId === principal.familyId && e.childId === child.childId,
      );

      return {
        statusCode: 200,
        headers: cors,
        body: {
          child,
          timePools,
          remainingSharedMinutes,
          rules: {
            browserMode: rules.browserMode,
            blockedServices: rules.blockedServices,
            allowedApps: rules.allowedApps,
            lockedApps: rules.lockedApps,
          },
          quests,
          submissions,
          rewardItems,
          exceptionRequests,
        },
      };
    }

    // Proof blob download (family scoped)
    const proofParams = matchPath('/api/proofs/:storageKey', pathname);
    if (method === 'GET' && proofParams) {
      const meta = store.proofBlobs.get(proofParams.storageKey);
      if (!meta || meta.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'NOT_FOUND' } };
      }
      const data = await storage.get(proofParams.storageKey);
      if (!data) {
        return { statusCode: 404, headers: cors, body: { error: 'NOT_FOUND' } };
      }
      return {
        statusCode: 200,
        headers: { ...cors, 'content-type': meta.mime },
        body: null,
        rawBody: data,
      };
    }

    // Rules & blocked services + browser mode + pool limits
    if (method === 'POST' && pathname === '/api/rules/services') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const rules = store.getOrCreateFamilyRules(principal.familyId);
      if (Array.isArray(body.blockedServices)) {
        rules.blockedServices = body.blockedServices
          .map((s) => String(s).trim().toLowerCase())
          .filter(Boolean);
      }
      if (
        body.browserMode === 'BLOCKLIST_PLUS_SERVICES' ||
        body.browserMode === 'ALLOWLIST_ONLY'
      ) {
        rules.browserMode = body.browserMode as BrowserMode;
      }
      if (Array.isArray(body.allowlist)) {
        rules.allowlist = body.allowlist.map((d) => String(d).trim().toLowerCase()).filter(Boolean);
      }
      if (Array.isArray(body.allowedApps)) {
        rules.allowedApps = body.allowedApps.map((a) => String(a).trim()).filter(Boolean);
      }
      if (Array.isArray(body.lockedApps)) {
        rules.lockedApps = body.lockedApps.map((a) => String(a).trim()).filter(Boolean);
      }
      rules.updatedAt = new Date().toISOString();

      if (Array.isArray(body.poolLimits)) {
        const familyChildren = [...store.children.values()].filter(
          (c) => c.familyId === principal.familyId,
        );
        for (const rawLimit of body.poolLimits) {
          const lim = asRecord(rawLimit);
          const targetChildId =
            typeof lim.childId === 'string' && lim.childId
              ? lim.childId
              : familyChildren[0]?.childId;
          if (!targetChildId) continue;
          const child = store.children.get(targetChildId);
          if (!child || child.familyId !== principal.familyId) continue;
          const category = String(lim.category ?? 'SHARED');
          store.upsertTimePool({
            familyId: principal.familyId,
            childId: targetChildId,
            category,
            dailyLimitMinutes:
              typeof lim.dailyLimitMinutes === 'number' ? lim.dailyLimitMinutes : undefined,
            weekendLimitMinutes:
              typeof lim.weekendLimitMinutes === 'number' ? lim.weekendLimitMinutes : undefined,
            bonusMinutesToday:
              typeof lim.bonusMinutesToday === 'number' ? lim.bonusMinutesToday : undefined,
          });
        }
      }

      persist();
      const timePools = [...store.timePools.values()].filter(
        (p) => p.familyId === principal.familyId,
      );
      await broadcast(principal.familyId, {
        type: 'RULES_UPDATED',
        rules,
        timePools,
      });
      return { statusCode: 200, headers: cors, body: { rules, timePools } };
    }

    // Per-app rules (single upsert OR bulk replace/merge)
    if (method === 'POST' && pathname === '/api/rules/apps') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const rules = store.getOrCreateFamilyRules(principal.familyId);
      const nowIso = new Date().toISOString();

      if (Array.isArray(body.appLimits)) {
        const merged = new Map<string, AppLimitRuleRecord>(
          rules.appLimits.map((r) => [r.packageName, r]),
        );
        const replace = body.replace === true;
        if (replace) merged.clear();
        for (const item of body.appLimits) {
          const normalized = normalizeAppLimit(item, nowIso);
          if (normalized) merged.set(normalized.packageName, normalized);
        }
        rules.appLimits = [...merged.values()];
      } else {
        const single = normalizeAppLimit(body, nowIso);
        if (!single) {
          return { statusCode: 400, headers: cors, body: { error: 'INVALID_APP_RULE' } };
        }
        const idx = rules.appLimits.findIndex((r) => r.packageName === single.packageName);
        if (idx >= 0) rules.appLimits[idx] = single;
        else rules.appLimits.push(single);
      }

      // Sync lockedApps & allowedApps labels cleanly
      const lockedLabels = new Set(
        rules.appLimits
          .filter((r) => r.blocked || r.dailyLimitMinutes <= 0)
          .map((r) => r.label),
      );
      const allowedLabels = new Set(
        rules.appLimits
          .filter((r) => !r.blocked && r.dailyLimitMinutes > 0)
          .map((r) => r.label),
      );
      rules.lockedApps = [...lockedLabels];
      rules.allowedApps = [...allowedLabels];
      rules.updatedAt = nowIso;

      persist();
      store.appendAuditEntry(principal.familyId, {
        actorEmail: principal.email ?? principal.userId,
        actionType: 'APP_RULES_UPDATED',
        summarySk: `Upravené pravidlá aplikácií (${rules.appLimits.length})`,
        authMethod: 'TOKEN',
      });
      await broadcast(principal.familyId, {
        type: 'APP_RULES_UPDATED',
        appLimits: rules.appLimits,
      });
      return {
        statusCode: 200,
        headers: cors,
        body: { ok: true, appLimits: rules.appLimits, rules },
      };
    }

    // Installed apps inventory: upload
    const installedAppsParams = matchPath('/api/devices/:id/installed-apps', pathname);
    if (method === 'POST' && installedAppsParams) {
      const device = store.devices.get(installedAppsParams.id);
      if (!device || device.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'DEVICE_NOT_FOUND' } };
      }
      const nowIso = new Date().toISOString();
      const installedApps = normalizeInstalledApps(body.apps, nowIso);
      device.installedApps = installedApps;
      persist();
      await broadcast(principal.familyId, {
        type: 'INSTALLED_APPS_UPDATED',
        deviceId: device.deviceId,
        count: installedApps.length,
      });
      return {
        statusCode: 200,
        headers: cors,
        body: { ok: true, deviceId: device.deviceId, installedApps },
      };
    }

    // Installed apps inventory: read
    if (method === 'GET' && installedAppsParams) {
      const device = store.devices.get(installedAppsParams.id);
      if (!device || device.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'DEVICE_NOT_FOUND' } };
      }
      const rules = store.getOrCreateFamilyRules(principal.familyId);
      return {
        statusCode: 200,
        headers: cors,
        body: {
          deviceId: device.deviceId,
          installedApps: device.installedApps ?? [],
          appLimits: rules.appLimits ?? [],
        },
      };
    }

    // Category limits (with optional default preset)
    if (method === 'POST' && pathname === '/api/rules/categories') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const rules = store.getOrCreateFamilyRules(principal.familyId);
      const nowIso = new Date().toISOString();

      if (body.applyPreset === true) {
        rules.categoryLimits = buildDefaultCategoryLimits(nowIso);
      } else if (Array.isArray(body.categoryLimits)) {
        const current = new Map<AppCategory, CategoryLimitRecord>(
          (rules.categoryLimits ?? buildDefaultCategoryLimits(nowIso)).map((c) => [c.category, c]),
        );
        for (const raw of body.categoryLimits) {
          const rec = asRecord(raw);
          const category = String(rec.category ?? '').trim().toUpperCase() as AppCategory;
          if (!(category in CATEGORY_LABELS_SK)) continue;
          const limitNum = Number(rec.dailyLimitMinutes ?? -1);
          const dailyLimitMinutes = Number.isFinite(limitNum) ? Math.max(-1, Math.round(limitNum)) : -1;
          const blocked = Boolean(rec.blocked) || dailyLimitMinutes === 0;
          current.set(category, {
            category,
            labelSk:
              typeof rec.labelSk === 'string' && rec.labelSk.trim()
                ? rec.labelSk.trim()
                : CATEGORY_LABELS_SK[category],
            dailyLimitMinutes,
            blocked,
            updatedAt: nowIso,
          });
        }
        rules.categoryLimits = [...current.values()];
      } else {
        return { statusCode: 400, headers: cors, body: { error: 'INVALID_CATEGORY_LIMITS' } };
      }

      rules.updatedAt = nowIso;
      persist();
      await broadcast(principal.familyId, {
        type: 'CATEGORY_RULES_UPDATED',
        categoryLimits: rules.categoryLimits,
      });
      return {
        statusCode: 200,
        headers: cors,
        body: { ok: true, categoryLimits: rules.categoryLimits, rules },
      };
    }

    // Web filter policy (keeps rules.blockedServices, rules.allowlist, rules.browserMode in sync)
    if (method === 'POST' && pathname === '/api/rules/web') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const rules = store.getOrCreateFamilyRules(principal.familyId);
      const nowIso = new Date().toISOString();
      const current: WebFilterPolicyRecord = rules.webFilter ?? {
        ...buildDefaultWebFilterPolicy(),
        blockedServices: [...rules.blockedServices],
        allowlistDomains: [...rules.allowlist],
        browserMode: rules.browserMode,
      };

      const next: WebFilterPolicyRecord = {
        enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
        safeSearch: typeof body.safeSearch === 'boolean' ? body.safeSearch : current.safeSearch,
        blockedServices: Array.isArray(body.blockedServices)
          ? body.blockedServices.map((s) => String(s).trim().toLowerCase()).filter(Boolean)
          : current.blockedServices,
        blockedDomains: Array.isArray(body.blockedDomains)
          ? body.blockedDomains.map((d) => String(d).trim().toLowerCase()).filter(Boolean)
          : current.blockedDomains,
        allowlistDomains: Array.isArray(body.allowlistDomains)
          ? body.allowlistDomains.map((d) => String(d).trim().toLowerCase()).filter(Boolean)
          : current.allowlistDomains,
        browserMode:
          body.browserMode === 'BLOCKLIST_PLUS_SERVICES' || body.browserMode === 'ALLOWLIST_ONLY'
            ? (body.browserMode as BrowserMode)
            : current.browserMode,
      };

      rules.webFilter = next;
      rules.blockedServices = [...next.blockedServices];
      rules.allowlist = [...next.allowlistDomains];
      rules.browserMode = next.browserMode;
      rules.updatedAt = nowIso;

      persist();
      store.appendAuditEntry(principal.familyId, {
        actorEmail: principal.email ?? principal.userId,
        actionType: 'WEB_FILTER_UPDATED',
        summarySk: `Upravený webový filter (${next.browserMode})`,
        authMethod: 'TOKEN',
      });
      await broadcast(principal.familyId, {
        type: 'WEB_FILTER_UPDATED',
        webFilter: next,
      });
      return { statusCode: 200, headers: cors, body: { ok: true, webFilter: next, rules } };
    }

    // Routines: list
    if (method === 'GET' && pathname === '/api/routines') {
      const routines = [...store.routines.values()]
        .filter((r) => r.familyId === principal.familyId)
        .sort((a, b) => b.priority - a.priority);
      return { statusCode: 200, headers: cors, body: { routines } };
    }

    // Routines: create or update
    if (method === 'POST' && pathname === '/api/routines') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const name = String(body.name ?? '').trim();
      if (!name) {
        return { statusCode: 400, headers: cors, body: { error: 'INVALID_ROUTINE' } };
      }
      const nowIso = new Date().toISOString();
      const incomingId =
        typeof body.routineId === 'string' && body.routineId.trim()
          ? body.routineId.trim()
          : crypto.randomUUID();
      const existing = store.routines.get(incomingId);
      if (existing && existing.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'ROUTINE_NOT_FOUND' } };
      }
      const priorityRaw = Number(body.priority ?? existing?.priority ?? 10);
      const routine: RoutineRecord = {
        routineId: incomingId,
        familyId: principal.familyId,
        name,
        icon: typeof body.icon === 'string' && body.icon.trim() ? body.icon.trim() : existing?.icon ?? '⏰',
        enabled: typeof body.enabled === 'boolean' ? body.enabled : existing?.enabled ?? true,
        priority: Number.isFinite(priorityRaw) ? Math.round(priorityRaw) : 10,
        conditions: Array.isArray(body.conditions)
          ? (body.conditions as RoutineCondition[])
          : existing?.conditions ?? [],
        actions: Array.isArray(body.actions)
          ? (body.actions as RoutineAction[])
          : existing?.actions ?? [],
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      store.routines.set(routine.routineId, routine);
      persist();
      store.appendAuditEntry(principal.familyId, {
        actorEmail: principal.email ?? principal.userId,
        actionType: existing ? 'ROUTINE_UPDATED' : 'ROUTINE_CREATED',
        summarySk: `${existing ? 'Upravená' : 'Vytvorená'} rutina: ${routine.name}`,
        authMethod: 'TOKEN',
      });
      await broadcast(principal.familyId, {
        type: existing ? 'ROUTINE_UPDATED' : 'ROUTINE_SAVED',
        routine,
      });
      return { statusCode: existing ? 200 : 201, headers: cors, body: { ok: true, routine, updated: Boolean(existing) } };
    }

    // Family calendar settings (countryCode + custom family vacations)
    if (method === 'POST' && pathname === '/api/families/calendar') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const rules = store.getOrCreateFamilyRules(principal.familyId);
      const nowIso = new Date().toISOString();
      if (typeof body.countryCode === 'string' && body.countryCode.trim()) {
        rules.countryCode = body.countryCode.trim().toUpperCase().slice(0, 2);
      }
      const vacations: HolidayEntry[] = [];
      if (Array.isArray(body.familyVacations)) {
        for (const raw of body.familyVacations) {
          const rec = asRecord(raw);
          const startDate = String(rec.startDate ?? '').slice(0, 10);
          const endDate = String(rec.endDate ?? startDate).slice(0, 10);
          const name = String(rec.name ?? 'Family Vacation').trim() || 'Family Vacation';
          if (!startDate) continue;
          vacations.push({
            id: typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : crypto.randomUUID(),
            name,
            startDate,
            endDate: endDate || startDate,
            kind: 'FAMILY_VACATION',
            countryCode: rules.countryCode ?? 'SK',
          });
        }
      }
      const existingNonVacation = (rules.holidays ?? []).filter((h) => h.kind !== 'FAMILY_VACATION');
      const incomingNonVacation: HolidayEntry[] = [];
      if (Array.isArray(body.holidays)) {
        for (const raw of body.holidays) {
          const rec = asRecord(raw);
          const startDate = String(rec.startDate ?? '').slice(0, 10);
          const endDate = String(rec.endDate ?? startDate).slice(0, 10);
          if (!startDate) continue;
          const kindRaw = String(rec.kind ?? 'PUBLIC_HOLIDAY').toUpperCase();
          const kind =
            kindRaw === 'SCHOOL_HOLIDAY' || kindRaw === 'FAMILY_VACATION'
              ? kindRaw
              : 'PUBLIC_HOLIDAY';
          incomingNonVacation.push({
            id: typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : crypto.randomUUID(),
            name: String(rec.name ?? 'Holiday').trim() || 'Holiday',
            startDate,
            endDate: endDate || startDate,
            kind,
            countryCode: String(rec.countryCode ?? rules.countryCode ?? 'SK').toUpperCase().slice(0, 2),
          });
        }
      }
      rules.holidays = [
        ...(Array.isArray(body.holidays) ? incomingNonVacation : existingNonVacation),
        ...vacations,
      ];
      rules.updatedAt = nowIso;
      persist();
      await broadcast(principal.familyId, {
        type: 'CALENDAR_UPDATED',
        countryCode: rules.countryCode ?? 'SK',
        holidays: rules.holidays,
      });
      return {
        statusCode: 200,
        headers: cors,
        body: { ok: true, countryCode: rules.countryCode ?? 'SK', holidays: rules.holidays, rules },
      };
    }

    // Routines: delete
    const routineParams = matchPath('/api/routines/:id', pathname);
    if (method === 'DELETE' && routineParams) {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const existing = store.routines.get(routineParams.id);
      if (!existing || existing.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'ROUTINE_NOT_FOUND' } };
      }
      store.routines.delete(routineParams.id);
      persist();
      store.appendAuditEntry(principal.familyId, {
        actorEmail: principal.email ?? principal.userId,
        actionType: 'ROUTINE_DELETED',
        summarySk: `Zmazaná rutina: ${existing.name}`,
        authMethod: 'TOKEN',
      });
      await broadcast(principal.familyId, {
        type: 'ROUTINE_DELETED',
        routineId: routineParams.id,
      });
      return { statusCode: 200, headers: cors, body: { ok: true, routineId: routineParams.id } };
    }

    // Multi-parent audit log (parent only)
    if (method === 'GET' && pathname === '/api/families/audit') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const family = store.families.get(principal.familyId);
      if (!family) {
        return { statusCode: 404, headers: cors, body: { error: 'FAMILY_NOT_FOUND' } };
      }
      return {
        statusCode: 200,
        headers: cors,
        body: { auditLog: family.auditLog ?? [] },
      };
    }

    // 5-minute offline RFC 6238 TOTP verification
    if (method === 'POST' && pathname === '/api/families/totp/verify') {
      const family = store.families.get(principal.familyId);
      if (!family) {
        return { statusCode: 404, headers: cors, body: { error: 'FAMILY_NOT_FOUND' } };
      }
      if (!family.totpSecret) {
        family.totpSecret = generateTotpSecretBase32();
        persist();
      }
      const code = String(body.code ?? '').trim();
      const valid = verifyTotpCode(family.totpSecret, code);
      if (valid) {
        store.appendAuditEntry(principal.familyId, {
          actorEmail: principal.email ?? principal.userId,
          actionType: 'TOTP_VERIFIED',
          summarySk: 'Overený 5-minútový TOTP kód rodiča',
          authMethod: 'TOTP',
        });
        persist();
      }
      return {
        statusCode: valid ? 200 : 401,
        headers: cors,
        body: {
          ok: valid,
          valid,
          ...(principal.role === 'PARENT'
            ? { otpAuthUri: buildOtpAuthUri(family.totpSecret, family.familyName) }
            : {}),
        },
      };
    }

    // Cosmetics catalog
    if (method === 'GET' && pathname === '/api/cosmetics/catalog') {
      return { statusCode: 200, headers: cors, body: { items: COSMETIC_CATALOG } };
    }

    // Buy cosmetic item (atomic coin deduction)
    const buyCosmeticParams = matchPath('/api/children/:childId/cosmetics/buy', pathname);
    if (method === 'POST' && buyCosmeticParams) {
      const child = store.children.get(buyCosmeticParams.childId);
      if (!child || child.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'CHILD_NOT_FOUND' } };
      }
      if (principal.role === 'CHILD' && principal.childId !== child.childId) {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const itemId = String(body.itemId ?? '').trim();
      const item = findCosmeticItem(itemId);
      if (!item) {
        return { statusCode: 404, headers: cors, body: { error: 'COSMETIC_NOT_FOUND' } };
      }
      if (!child.avatar) child.avatar = createDefaultHeroAvatar();
      if (child.avatar.ownedCosmeticIds.includes(item.id)) {
        return {
          statusCode: 200,
          headers: cors,
          body: {
            ok: true,
            alreadyOwned: true,
            cosmeticGems: child.cosmeticGems ?? 50,
            coins: child.coins,
            avatar: child.avatar,
          },
        };
      }
      const currentGems = child.cosmeticGems ?? 50;
      if (currentGems < item.costCoins) {
        return {
          statusCode: 400,
          headers: cors,
          body: { error: 'INSUFFICIENT_GEMS', cosmeticGems: currentGems, required: item.costCoins },
        };
      }
      child.cosmeticGems = currentGems - item.costCoins;
      child.avatar.ownedCosmeticIds.push(item.id);
      persist();
      await broadcast(principal.familyId, {
        type: 'COSMETIC_PURCHASED',
        childId: child.childId,
        itemId: item.id,
        cosmeticGems: child.cosmeticGems,
      });
      return {
        statusCode: 200,
        headers: cors,
        body: { ok: true, cosmeticGems: child.cosmeticGems, coins: child.coins, avatar: child.avatar, item },
      };
    }

    // Equip cosmetic items / base class (only if owned)
    const equipCosmeticParams = matchPath('/api/children/:childId/cosmetics/equip', pathname);
    if (method === 'POST' && equipCosmeticParams) {
      const child = store.children.get(equipCosmeticParams.childId);
      if (!child || child.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'CHILD_NOT_FOUND' } };
      }
      if (principal.role === 'CHILD' && principal.childId !== child.childId) {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      if (!child.avatar) child.avatar = createDefaultHeroAvatar();
      const validClasses = new Set<HeroBaseClass>(['EXPLORER', 'KNIGHT', 'MAGE', 'ASTRONAUT']);
      if (typeof body.baseClass === 'string') {
        const bc = body.baseClass.trim().toUpperCase() as HeroBaseClass;
        if (!validClasses.has(bc)) {
          return { statusCode: 400, headers: cors, body: { error: 'INVALID_BASE_CLASS' } };
        }
        child.avatar.baseClass = bc;
      }

      const slotFields: Array<{ key: 'equippedHat' | 'equippedOutfit' | 'equippedPet' | 'equippedAura'; slot: 'HAT' | 'OUTFIT' | 'PET' | 'AURA' }> = [
        { key: 'equippedHat', slot: 'HAT' },
        { key: 'equippedOutfit', slot: 'OUTFIT' },
        { key: 'equippedPet', slot: 'PET' },
        { key: 'equippedAura', slot: 'AURA' },
      ];
      for (const { key, slot } of slotFields) {
        if (!(key in body)) continue;
        const val = body[key];
        if (val === null || val === '') {
          child.avatar[key] = null;
          continue;
        }
        const itemId = String(val).trim();
        const item = findCosmeticItem(itemId);
        if (!item || item.slot !== slot) {
          return { statusCode: 400, headers: cors, body: { error: 'INVALID_COSMETIC_SLOT', itemId } };
        }
        if (!child.avatar.ownedCosmeticIds.includes(itemId)) {
          return { statusCode: 403, headers: cors, body: { error: 'COSMETIC_NOT_OWNED', itemId } };
        }
        child.avatar[key] = itemId;
      }

      persist();
      await broadcast(principal.familyId, {
        type: 'AVATAR_UPDATED',
        childId: child.childId,
        avatar: child.avatar,
      });
      return { statusCode: 200, headers: cors, body: { ok: true, avatar: child.avatar } };
    }

    // Strict Child Self-Limits (NEVER looser than parent limit, NEVER unblocks parent-blocked apps)
    const selfLimitParams = matchPath('/api/children/:childId/self-limits', pathname);
    if (method === 'POST' && selfLimitParams) {
      const child = store.children.get(selfLimitParams.childId);
      if (!child || child.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'CHILD_NOT_FOUND' } };
      }
      if (principal.role === 'CHILD' && principal.childId !== child.childId) {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const rules = store.getOrCreateFamilyRules(principal.familyId);
      const sharedPool = store
        .listTimePoolsForChild(principal.familyId, child.childId)
        .find((p) => p.category === 'SHARED');
      const parentSharedCap = sharedPool ? sharedPool.dailyLimitMinutes : -1;

      if ('dailyLimitMinutes' in body || 'childSelfDailyLimitMinutes' in body) {
        const raw = 'dailyLimitMinutes' in body ? body.dailyLimitMinutes : body.childSelfDailyLimitMinutes;
        const requested = raw === null || raw === '' || raw === undefined ? null : Number(raw);
        const check = validateChildSelfLimit(false, parentSharedCap, requested);
        if (!check.ok) {
          return { statusCode: 400, headers: cors, body: { error: check.error, parentLimit: parentSharedCap } };
        }
        child.childSelfDailyLimitMinutes = check.value;
      }

      if (typeof body.packageName === 'string' && body.packageName.trim()) {
        const pkg = body.packageName.trim();
        const existing = rules.appLimits.find((r) => r.packageName === pkg);
        const parentBlocked = existing?.blocked ?? false;
        const parentCap = existing ? existing.dailyLimitMinutes : -1;
        const raw = body.childSelfCapMinutes;
        const requested = raw === null || raw === '' || raw === undefined ? null : Number(raw);
        const check = validateChildSelfLimit(parentBlocked, parentCap, requested);
        if (!check.ok) {
          return {
            statusCode: 400,
            headers: cors,
            body: { error: check.error, packageName: pkg, parentLimit: parentCap },
          };
        }
        const nowIso = new Date().toISOString();
        if (existing) {
          existing.childSelfCapMinutes = check.value;
          existing.updatedAt = nowIso;
        } else {
          rules.appLimits.push({
            packageName: pkg,
            label: typeof body.label === 'string' && body.label.trim() ? body.label.trim() : pkg,
            blocked: false,
            dailyLimitMinutes: -1,
            childSelfCapMinutes: check.value,
            updatedAt: nowIso,
          });
        }
        rules.updatedAt = nowIso;
      }

      persist();
      await broadcast(principal.familyId, {
        type: 'CHILD_SELF_LIMITS_UPDATED',
        childId: child.childId,
        childSelfDailyLimitMinutes: child.childSelfDailyLimitMinutes ?? null,
      });
      return {
        statusCode: 200,
        headers: cors,
        body: {
          ok: true,
          childId: child.childId,
          childSelfDailyLimitMinutes: child.childSelfDailyLimitMinutes ?? null,
          appLimits: rules.appLimits,
        },
      };
    }

    // Habits / Goals: list
    if (method === 'GET' && pathname === '/api/habits') {
      const habits = [...store.habits.values()].filter(
        (h) =>
          h.familyId === principal.familyId &&
          (principal.role !== 'CHILD' || h.childId === principal.childId),
      );
      return { statusCode: 200, headers: cors, body: { habits } };
    }

    // Habits / Goals: create
    if (method === 'POST' && pathname === '/api/habits') {
      const title = String(body.title ?? '').trim();
      if (!title) {
        return { statusCode: 400, headers: cors, body: { error: 'INVALID_HABIT' } };
      }
      const targetChildId =
        principal.role === 'CHILD' && principal.childId
          ? principal.childId
          : String(body.childId ?? '').trim();
      const child = store.children.get(targetChildId);
      if (!child || child.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'CHILD_NOT_FOUND' } };
      }
      const kind = body.kind === 'GOAL' ? 'GOAL' : 'HABIT';
      const createdBy = principal.role === 'PARENT' ? 'PARENT' : 'CHILD';
      const rawCoins = Math.max(0, Math.round(Number(body.rewardCoins ?? (createdBy === 'PARENT' ? 10 : 0)) || 0));
      const rewardCoins = createdBy === 'CHILD' ? 0 : rawCoins;
      const valuationStatus: ValuationStatus =
        createdBy === 'CHILD'
          ? 'PENDING_PARENT_VALUATION'
          : rewardCoins > 0
            ? 'VALUED_WITH_COINS'
            : 'TRACKING_ONLY';
      const trackingModeRaw = String(body.trackingMode ?? 'SIMPLE_CHECK').toUpperCase();
      const trackingMode: HabitTrackingMode =
        trackingModeRaw === 'COUNTER' || trackingModeRaw === 'TIMER_MINUTES'
          ? trackingModeRaw
          : 'SIMPLE_CHECK';
      const milestones: GoalMilestone[] | undefined = Array.isArray(body.milestones)
        ? body.milestones
            .map((m, idx) => {
              const rec = asRecord(m);
              const mt = String(rec.title ?? '').trim();
              if (!mt) return null;
              return {
                id: typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : `m-${idx + 1}`,
                title: mt,
                done: Boolean(rec.done),
              };
            })
            .filter((x): x is GoalMilestone => x !== null)
        : undefined;
      const habit: HabitGoalRecord = {
        habitId: crypto.randomUUID(),
        familyId: principal.familyId,
        childId: targetChildId,
        title,
        icon: typeof body.icon === 'string' && body.icon.trim() ? body.icon.trim() : '⭐',
        kind,
        targetPerWeek: Math.min(7, Math.max(1, Math.round(Number(body.targetPerWeek ?? 5) || 5))),
        completedDates: [],
        streakDays: 0,
        createdBy,
        parentNote:
          createdBy === 'PARENT' && typeof body.parentNote === 'string'
            ? body.parentNote.trim()
            : undefined,
        rewardXp: Math.max(0, Math.round(Number(body.rewardXp ?? 15) || 15)),
        rewardCoins,
        trackingMode,
        targetCount:
          typeof body.targetCount === 'number' && Number.isFinite(body.targetCount) && body.targetCount > 0
            ? Math.round(body.targetCount)
            : undefined,
        progressToday: 0,
        unitLabel:
          typeof body.unitLabel === 'string' && body.unitLabel.trim()
            ? body.unitLabel.trim()
            : undefined,
        scheduleDays: Array.isArray(body.scheduleDays)
          ? body.scheduleDays.map((d) => Number(d)).filter((d) => d >= 1 && d <= 7)
          : undefined,
        milestones,
        currentValue:
          typeof body.currentValue === 'number' && Number.isFinite(body.currentValue)
            ? body.currentValue
            : undefined,
        targetValue:
          typeof body.targetValue === 'number' && Number.isFinite(body.targetValue)
            ? body.targetValue
            : undefined,
        deadlineIso:
          typeof body.deadlineIso === 'string' && body.deadlineIso.trim()
            ? body.deadlineIso.trim()
            : undefined,
        valuationStatus,
        weightTier: (['NONE', 'LIGHT', 'MEDIUM', 'HEAVY'].includes(String(body.weightTier ?? '').toUpperCase())
          ? String(body.weightTier).toUpperCase()
          : createdBy === 'CHILD'
            ? 'NONE'
            : rewardCoins >= 40
              ? 'HEAVY'
              : rewardCoins >= 20
                ? 'MEDIUM'
                : rewardCoins > 0
                  ? 'LIGHT'
                  : 'NONE') as HabitWeightTier,
        active: true,
        createdAt: new Date().toISOString(),
      };
      store.habits.set(habit.habitId, habit);
      persist();
      await broadcast(principal.familyId, { type: 'HABIT_CREATED', habit });
      return { statusCode: 201, headers: cors, body: { ok: true, habit } };
    }

    // Habits / Goals: parent valuation (assign coins / tracking-only / weight tier)
    const habitValuateParams = matchPath('/api/habits/:habitId/valuate', pathname);
    if (method === 'POST' && habitValuateParams) {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const habit = store.habits.get(habitValuateParams.habitId);
      if (!habit || habit.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'HABIT_NOT_FOUND' } };
      }
      const trackingOnly = body.trackingOnly === true;
      const requestedCoins = Math.max(0, Math.round(Number(body.rewardCoins ?? 0) || 0));
      const finalCoins = trackingOnly ? 0 : requestedCoins;
      habit.rewardCoins = finalCoins;
      habit.valuationStatus =
        trackingOnly || finalCoins === 0 ? 'TRACKING_ONLY' : 'VALUED_WITH_COINS';
      const tierRaw = String(body.weightTier ?? '').toUpperCase();
      if (['NONE', 'LIGHT', 'MEDIUM', 'HEAVY'].includes(tierRaw)) {
        habit.weightTier = tierRaw as HabitWeightTier;
      } else {
        habit.weightTier =
          finalCoins >= 40 ? 'HEAVY' : finalCoins >= 20 ? 'MEDIUM' : finalCoins > 0 ? 'LIGHT' : 'NONE';
      }
      if (typeof body.parentNote === 'string') {
        habit.parentNote = body.parentNote.trim();
      }
      persist();
      const valChild = store.children.get(habit.childId);
      store.appendAuditEntry(principal.familyId, {
        actorEmail: principal.email ?? principal.userId,
        childId: habit.childId,
        childName: valChild?.name,
        actionType: 'HABIT_VALUATED',
        summarySk: `Ohodnotený návyk „${habit.title}“ (${finalCoins} mincí, ${habit.valuationStatus})`,
        authMethod: 'TOKEN',
      });
      await broadcast(principal.familyId, { type: 'HABIT_VALUATED', habit });
      return { statusCode: 200, headers: cors, body: { ok: true, habit } };
    }

    // Habits / Goals: deep progress tracking (delta / milestoneId / currentValue)
    const habitProgressParams = matchPath('/api/habits/:habitId/progress', pathname);
    if (method === 'POST' && habitProgressParams) {
      const habit = store.habits.get(habitProgressParams.habitId);
      if (!habit || habit.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'HABIT_NOT_FOUND' } };
      }
      if (principal.role === 'CHILD' && principal.childId !== habit.childId) {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const dateStr =
        typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date.trim())
          ? body.date.trim()
          : new Date().toISOString().slice(0, 10);

      if (typeof body.delta === 'number' && Number.isFinite(body.delta)) {
        habit.progressToday = Math.max(0, (habit.progressToday ?? 0) + Math.round(body.delta));
      }
      if (typeof body.milestoneId === 'string' && Array.isArray(habit.milestones)) {
        const ms = habit.milestones.find((m) => m.id === body.milestoneId);
        if (ms) ms.done = !ms.done;
      }
      if (typeof body.currentValue === 'number' && Number.isFinite(body.currentValue)) {
        habit.currentValue = body.currentValue;
      }

      const counterMet =
        typeof habit.targetCount === 'number' &&
        habit.targetCount > 0 &&
        (habit.progressToday ?? 0) >= habit.targetCount;
      const milestonesMet =
        Array.isArray(habit.milestones) &&
        habit.milestones.length > 0 &&
        habit.milestones.every((m) => m.done);
      const valueMet =
        typeof habit.targetValue === 'number' &&
        habit.targetValue > 0 &&
        (habit.currentValue ?? 0) >= habit.targetValue;
      const targetMet = counterMet || milestonesMet || valueMet;

      const child = store.children.get(habit.childId);
      let completedNow = false;
      let leveledUp = false;
      let coinsAwarded = 0;
      let xpAwarded = 0;

      if (targetMet && !habit.completedDates.includes(dateStr)) {
        completedNow = true;
        habit.completedDates.push(dateStr);
        habit.streakDays += 1;
        if (child) {
          const mult = computeAvatarBonusMultipliers(child.avatar);
          const baseCoins =
            habit.valuationStatus === 'PENDING_PARENT_VALUATION' ||
            habit.valuationStatus === 'TRACKING_ONLY' ||
            habit.valuationStatus === 'REJECTED'
              ? 0
              : habit.rewardCoins;
          coinsAwarded = Math.round(baseCoins * mult.coinMultiplier);
          xpAwarded = Math.round(habit.rewardXp * mult.xpMultiplier);
          const res = applyQuestReward(child, {
            xpDelta: xpAwarded,
            coinsDelta: coinsAwarded,
            completedAtIso: `${dateStr}T12:00:00Z`,
          });
          child.xp = res.profile.xp;
          child.level = res.profile.level;
          child.coins = res.profile.coins;
          child.streakDays = res.profile.streakDays;
          child.lastQuestDate = res.profile.lastQuestDate;
          child.badges = res.profile.badges;
          child.cosmeticGems = (child.cosmeticGems ?? 50) + Math.round(Math.max(5, Math.round(habit.rewardXp * 0.5)) * mult.coinMultiplier);
          child.heroEnergy = Math.min(10, (child.heroEnergy ?? 2) + 1);
          leveledUp = res.leveledUp;
        }
      }

      persist();
      await broadcast(principal.familyId, {
        type: 'HABIT_PROGRESS_UPDATED',
        habitId: habit.habitId,
        completedNow,
        progressToday: habit.progressToday ?? 0,
      });
      return {
        statusCode: 200,
        headers: cors,
        body: { ok: true, targetMet, completedNow, coinsAwarded, xpAwarded, habit, child, leveledUp },
      };
    }

    // Mini-game completion (consumes 1 heroEnergy, max 5 plays/day, RPG cosmetic bonus multipliers)
    const miniGameParams = matchPath('/api/children/:childId/minigame/complete', pathname);
    if (method === 'POST' && miniGameParams) {
      const child = store.children.get(miniGameParams.childId);
      if (!child || child.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'CHILD_NOT_FOUND' } };
      }
      if (principal.role === 'CHILD' && principal.childId !== child.childId) {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const gameMode = String(body.gameMode ?? 'QUIZ').toUpperCase();
      if (gameMode !== 'QUIZ' && gameMode !== 'STAR_CATCH') {
        return { statusCode: 400, headers: cors, body: { error: 'INVALID_GAME_MODE' } };
      }
      const today = new Date().toISOString().slice(0, 10);
      const playsToday = child.lastMiniGameDate === today ? (child.miniGamePlaysToday ?? 0) : 0;
      if (playsToday >= 5) {
        return { statusCode: 400, headers: cors, body: { error: 'DAILY_MINIGAME_CAP_REACHED' } };
      }
      const currentEnergy = child.heroEnergy ?? 2;
      if (currentEnergy < 1) {
        return { statusCode: 400, headers: cors, body: { error: 'INSUFFICIENT_ENERGY', heroEnergy: currentEnergy } };
      }
      const score = Math.max(0, Math.min(100, Math.round(Number(body.score ?? 0) || 0)));
      const baseXp = gameMode === 'QUIZ' ? 10 + Math.round(score * 0.3) : 8 + Math.round(score * 0.25);
      const baseGems = gameMode === 'QUIZ' ? 8 + Math.round(score * 0.2) : 6 + Math.round(score * 0.16);
      const mult = computeAvatarBonusMultipliers(child.avatar);
      const xpAwarded = Math.round(baseXp * mult.xpMultiplier);
      const gemsAwarded = Math.round(baseGems * mult.coinMultiplier);
      const coinsAwarded = 0; // Parent coins are strictly parent-granted only!

      child.heroEnergy = currentEnergy - 1;
      child.lastMiniGameDate = today;
      child.miniGamePlaysToday = playsToday + 1;
      child.cosmeticGems = (child.cosmeticGems ?? 50) + gemsAwarded;
      const res = applyQuestReward(child, {
        xpDelta: xpAwarded,
        coinsDelta: 0,
        completedAtIso: new Date().toISOString(),
      });
      child.xp = res.profile.xp;
      child.level = res.profile.level;
      child.coins = res.profile.coins;
      child.badges = res.profile.badges;

      persist();
      await broadcast(principal.familyId, {
        type: 'MINIGAME_COMPLETED',
        childId: child.childId,
        gameMode,
        xpAwarded,
        gemsAwarded,
        coinsAwarded,
        heroEnergy: child.heroEnergy,
      });
      return {
        statusCode: 200,
        headers: cors,
        body: {
          ok: true,
          gameMode,
          score,
          xpAwarded,
          gemsAwarded,
          coinsAwarded,
          cosmeticGems: child.cosmeticGems,
          multipliers: mult,
          heroEnergy: child.heroEnergy,
          miniGamePlaysToday: child.miniGamePlaysToday,
          leveledUp: res.leveledUp,
          child,
        },
      };
    }

    // Habits / Goals: check-in (idempotent per YYYY-MM-DD)
    const habitCheckInParams = matchPath('/api/habits/:habitId/check-in', pathname);
    if (method === 'POST' && habitCheckInParams) {
      const habit = store.habits.get(habitCheckInParams.habitId);
      if (!habit || habit.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'HABIT_NOT_FOUND' } };
      }
      if (principal.role === 'CHILD' && principal.childId !== habit.childId) {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const dateStr =
        typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date.trim())
          ? body.date.trim()
          : new Date().toISOString().slice(0, 10);
      if (habit.completedDates.includes(dateStr)) {
        const child = store.children.get(habit.childId);
        return {
          statusCode: 200,
          headers: cors,
          body: { ok: true, alreadyCheckedIn: true, habit, child },
        };
      }
      habit.completedDates.push(dateStr);
      habit.streakDays += 1;
      const child = store.children.get(habit.childId);
      let leveledUp = false;
      if (child) {
        const mult = computeAvatarBonusMultipliers(child.avatar);
        const baseCoins =
          habit.valuationStatus === 'PENDING_PARENT_VALUATION' ||
          habit.valuationStatus === 'TRACKING_ONLY' ||
          habit.valuationStatus === 'REJECTED'
            ? 0
            : habit.rewardCoins;
        const res = applyQuestReward(child, {
          xpDelta: Math.round(habit.rewardXp * mult.xpMultiplier),
          coinsDelta: Math.round(baseCoins * mult.coinMultiplier),
          completedAtIso: `${dateStr}T12:00:00Z`,
        });
        child.xp = res.profile.xp;
        child.level = res.profile.level;
        child.coins = res.profile.coins;
        child.streakDays = res.profile.streakDays;
        child.lastQuestDate = res.profile.lastQuestDate;
        child.badges = res.profile.badges;
        child.heroEnergy = Math.min(10, (child.heroEnergy ?? 2) + 1);
        leveledUp = res.leveledUp;
      }
      persist();
      await broadcast(principal.familyId, {
        type: 'HABIT_CHECKED_IN',
        habitId: habit.habitId,
        childId: habit.childId,
        date: dateStr,
        streakDays: habit.streakDays,
      });
      return {
        statusCode: 200,
        headers: cors,
        body: { ok: true, alreadyCheckedIn: false, habit, child, leveledUp },
      };
    }

    // Habits / Goals: delete (child CANNOT delete PARENT-created habit!)
    const habitParams = matchPath('/api/habits/:habitId', pathname);
    if (method === 'DELETE' && habitParams) {
      const habit = store.habits.get(habitParams.habitId);
      if (!habit || habit.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'HABIT_NOT_FOUND' } };
      }
      if (principal.role === 'CHILD' && principal.childId !== habit.childId) {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      if (principal.role === 'CHILD' && habit.createdBy === 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'PARENT_HABIT_LOCKED' } };
      }
      store.habits.delete(habit.habitId);
      persist();
      await broadcast(principal.familyId, { type: 'HABIT_DELETED', habitId: habit.habitId });
      return { statusCode: 200, headers: cors, body: { ok: true, habitId: habit.habitId } };
    }

    // Parent-to-child messages: list
    if (method === 'GET' && pathname === '/api/parent-messages') {
      const messages = [...store.parentMessages.values()].filter(
        (m) =>
          m.familyId === principal.familyId &&
          (principal.role !== 'CHILD' || m.childId === principal.childId),
      );
      return { statusCode: 200, headers: cors, body: { messages } };
    }

    // Parent-to-child messages: send (parent only)
    if (method === 'POST' && pathname === '/api/parent-messages') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const childId = String(body.childId ?? '').trim();
      const text = String(body.text ?? '').trim();
      if (!text || text.length > 500) {
        return { statusCode: 400, headers: cors, body: { error: 'INVALID_MESSAGE' } };
      }
      const child = store.children.get(childId);
      if (!child || child.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'CHILD_NOT_FOUND' } };
      }
      const message: ParentMessageRecord = {
        messageId: crypto.randomUUID(),
        familyId: principal.familyId,
        childId,
        text,
        createdAt: new Date().toISOString(),
      };
      store.parentMessages.set(message.messageId, message);
      persist();
      await broadcast(principal.familyId, { type: 'PARENT_MESSAGE_SENT', message });
      return { statusCode: 201, headers: cors, body: { ok: true, message } };
    }

    // Parent-to-child messages: acknowledge
    const msgAckParams = matchPath('/api/parent-messages/:id/ack', pathname);
    if (method === 'POST' && msgAckParams) {
      const message = store.parentMessages.get(msgAckParams.id);
      if (!message || message.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'MESSAGE_NOT_FOUND' } };
      }
      if (principal.role === 'CHILD' && principal.childId !== message.childId) {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      message.acknowledgedAt = message.acknowledgedAt ?? new Date().toISOString();
      persist();
      await broadcast(principal.familyId, { type: 'PARENT_MESSAGE_ACKED', message });
      return { statusCode: 200, headers: cors, body: { ok: true, message } };
    }

    // Co-parent invite/creation
    if (method === 'POST' && pathname === '/api/families/co-parent') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');
      if (!email || password.length < 6) {
        return { statusCode: 400, headers: cors, body: { error: 'INVALID_INPUT' } };
      }
      if (store.findUserByEmail(email)) {
        return { statusCode: 409, headers: cors, body: { error: 'EMAIL_EXISTS' } };
      }
      const passwordHash = localAuth.hashPassword
        ? await localAuth.hashPassword(password)
        : password;
      const user = store.createUser({
        familyId: principal.familyId,
        email,
        passwordHash,
        role: 'PARENT',
        pushToken: typeof body.pushToken === 'string' ? body.pushToken : undefined,
      });
      persist();
      const token = await issueTokenFor({
        userId: user.userId,
        familyId: principal.familyId,
        role: 'PARENT',
        email: user.email,
      });
      return {
        statusCode: 201,
        headers: cors,
        body: { token, userId: user.userId, familyId: principal.familyId },
      };
    }

    // Create child
    if (method === 'POST' && pathname === '/api/families/children') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const name = String(body.name ?? '').trim();
      const age = Number(body.age);
      if (!name || !Number.isFinite(age) || age < 1 || age > 21) {
        return { statusCode: 400, headers: cors, body: { error: 'INVALID_CHILD' } };
      }
      const child = store.createChild({ familyId: principal.familyId, name, age });
      if (pgStore) await pgStore.upsertChild(child);
      persist();
      const childToken = await issueTokenFor({
        userId: child.childId,
        familyId: principal.familyId,
        role: 'CHILD',
        childId: child.childId,
      });
      return { statusCode: 201, headers: cors, body: { ...child, childToken } };
    }

    // Get / update child profile
    const childParams = matchPath('/api/families/children/:childId', pathname);
    if (method === 'GET' && childParams) {
      const child = store.children.get(childParams.childId);
      if (!child || child.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'NOT_FOUND' } };
      }
      if (principal.role === 'CHILD' && principal.childId !== child.childId) {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      return { statusCode: 200, headers: cors, body: child };
    }

    if (method === 'PATCH' && childParams) {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const child = store.children.get(childParams.childId);
      if (!child || child.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'NOT_FOUND' } };
      }
      if (body.name !== undefined) {
        const name = String(body.name).trim();
        if (!name || name.length > 80) {
          return { statusCode: 400, headers: cors, body: { error: 'INVALID_CHILD' } };
        }
        child.name = name;
      }
      if (body.age !== undefined) {
        const age = Number(body.age);
        if (!Number.isFinite(age) || age < 1 || age > 21) {
          return { statusCode: 400, headers: cors, body: { error: 'INVALID_CHILD' } };
        }
        child.age = Math.round(age);
      }
      if (pgStore) await pgStore.upsertChild(child);
      persist();
      await broadcast(principal.familyId, { type: 'CHILD_UPDATED', childId: child.childId });
      return { statusCode: 200, headers: cors, body: child };
    }

    // Create quest
    if (method === 'POST' && pathname === '/api/quests') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const childId = String(body.childId ?? '');
      const child = store.children.get(childId);
      if (!child || child.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'CHILD_NOT_FOUND' } };
      }
      const title = String(body.title ?? '').trim();
      const type = String(body.type ?? 'CHORE') as 'CHORE' | 'HOMEWORK' | 'READING' | 'EXERCISE' | 'HABIT';
      const xpReward = Number(body.xpReward ?? 0);
      const coinsReward = Number(body.coinsReward ?? 0);
      if (!title || xpReward < 0 || coinsReward < 0) {
        return { statusCode: 400, headers: cors, body: { error: 'INVALID_QUEST' } };
      }
      const quest = {
        questId: crypto.randomUUID(),
        familyId: principal.familyId,
        childId,
        title,
        type,
        xpReward,
        coinsReward,
        requiresPhotoProof: Boolean(body.requiresPhotoProof),
        active: true,
        createdAt: new Date().toISOString(),
      };
      store.quests.set(quest.questId, quest);
      persist();
      await broadcast(principal.familyId, { type: 'QUEST_CREATED', questId: quest.questId });
      return { statusCode: 201, headers: cors, body: quest };
    }

    // List quests
    if (method === 'GET' && pathname === '/api/quests') {
      const quests = [...store.quests.values()].filter(
        (q) =>
          q.familyId === principal.familyId &&
          (principal.role !== 'CHILD' || q.childId === principal.childId),
      );
      return { statusCode: 200, headers: cors, body: { quests } };
    }

    // Submit quest (child or parent)
    const submitParams = matchPath('/api/quests/:questId/submit', pathname);
    if (method === 'POST' && submitParams) {
      const quest = store.quests.get(submitParams.questId);
      if (!quest || quest.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'QUEST_NOT_FOUND' } };
      }
      if (principal.role === 'CHILD' && principal.childId !== quest.childId) {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }

      const proofBase64 = typeof body.proofBase64 === 'string' ? body.proofBase64.trim() : '';
      const proofUrl = typeof body.proofUrl === 'string' ? body.proofUrl.trim() : '';
      if (quest.requiresPhotoProof === true && !proofBase64 && !proofUrl) {
        return { statusCode: 400, headers: cors, body: { error: 'PHOTO_PROOF_REQUIRED' } };
      }

      const submissionId = crypto.randomUUID();
      const submittedAt =
        typeof body.submittedAt === 'string' ? body.submittedAt : new Date().toISOString();

      let proofStorageKey: string | undefined;
      let proofMime: string | undefined;
      if (proofBase64.length > 0) {
        proofMime = typeof body.proofMime === 'string' ? body.proofMime : 'application/octet-stream';
        const ext = proofMime === 'image/jpeg' ? 'jpg' : proofMime === 'image/png' ? 'png' : 'bin';
        proofStorageKey = `proof-${submissionId}.${ext}`;
        const buf = Buffer.from(proofBase64, 'base64');
        await storage.put(proofStorageKey, buf, proofMime);
        store.proofBlobs.set(proofStorageKey, {
          storageKey: proofStorageKey,
          familyId: principal.familyId,
          submissionId,
          mime: proofMime,
          createdAt: submittedAt,
        });
      }

      const submission = {
        submissionId,
        familyId: principal.familyId,
        questId: quest.questId,
        childId: quest.childId,
        status: 'PENDING' as const,
        note: typeof body.note === 'string' ? body.note : undefined,
        proofUrl: proofUrl || undefined,
        proofStorageKey,
        proofMime,
        proofCreatedAt: proofStorageKey ? submittedAt : undefined,
        submittedAt,
      };
      store.submissions.set(submissionId, submission);
      persist();

      // Notify all parents in the family
      const parents = store.listParents(principal.familyId);
      for (const parent of parents) {
        await push.sendPush({
          targetToken: parent.pushToken ?? `parent-${parent.userId}`,
          title: 'AegisQuest: Quest Submitted',
          body: `${quest.title} is ready for review.`,
          actions: ['APPROVE', 'REJECT'],
          data: { questId: quest.questId, submissionId },
        });
      }
      await broadcast(principal.familyId, {
        type: 'QUEST_SUBMITTED',
        questId: quest.questId,
        submissionId,
      });

      return { statusCode: 201, headers: cors, body: submission };
    }

    // Atomic quest submission review (exactly one 200, concurrent second returns 409)
    const reviewParams = matchPath('/api/quests/:questId/submissions/:submissionId/review', pathname);
    if (method === 'POST' && reviewParams) {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const decisionRaw = String(body.decision ?? '').toUpperCase();
      if (decisionRaw !== 'APPROVE' && decisionRaw !== 'REJECT') {
        return { statusCode: 400, headers: cors, body: { error: 'INVALID_DECISION' } };
      }

      const result = store.reviewSubmissionAtomic({
        familyId: principal.familyId,
        questId: reviewParams.questId,
        submissionId: reviewParams.submissionId,
        reviewerUserId: principal.userId,
        decision: decisionRaw,
        comment: typeof body.comment === 'string' ? body.comment : undefined,
      });

      if (!result.ok) {
        if (result.code === 'CONFLICT') {
          return {
            statusCode: 409,
            headers: cors,
            body: { error: 'ALREADY_REVIEWED', status: result.status },
          };
        }
        return { statusCode: 404, headers: cors, body: { error: 'NOT_FOUND' } };
      }

      if (pgStore) await pgStore.upsertChild(result.child);
      persist();
      store.appendAuditEntry(principal.familyId, {
        actorEmail: principal.email ?? principal.userId,
        childId: result.child.childId,
        childName: result.child.name,
        actionType: 'QUEST_REVIEWED',
        summarySk: `Úloha ${result.submission.status === 'APPROVED' ? 'schválená' : 'zamietnutá'}`,
        authMethod: 'TOKEN',
      });
      await broadcast(principal.familyId, {
        type: 'QUEST_REVIEWED',
        submissionId: result.submission.submissionId,
        status: result.submission.status,
        childId: result.child.childId,
        leveledUp: result.leveledUp,
      });

      return {
        statusCode: 200,
        headers: cors,
        body: {
          submission: result.submission,
          child: result.child,
          leveledUp: result.leveledUp,
        },
      };
    }

    // Reward shop: list items
    if (method === 'GET' && pathname === '/api/shop/items') {
      const items = [...store.rewardItems.values()].filter(
        (i) => i.familyId === principal.familyId,
      );
      return { statusCode: 200, headers: cors, body: { items } };
    }

    // Reward shop: create item
    if (method === 'POST' && pathname === '/api/shop/items') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const title = String(body.title ?? '').trim();
      const kind = String(body.kind ?? 'SYSTEM_BONUS_MINUTES') as
        | 'SYSTEM_BONUS_MINUTES'
        | 'SYSTEM_BEDTIME_EXTENSION'
        | 'REAL_WORLD';
      const costCoins = Number(body.costCoins);
      const dailyCapPerChild = Number(body.dailyCapPerChild ?? 1);
      if (!title || !Number.isFinite(costCoins) || costCoins <= 0) {
        return { statusCode: 400, headers: cors, body: { error: 'INVALID_ITEM' } };
      }
      const item = {
        id: crypto.randomUUID(),
        familyId: principal.familyId,
        title,
        kind,
        costCoins,
        dailyCapPerChild,
        minutesDelta: typeof body.minutesDelta === 'number' ? body.minutesDelta : undefined,
      };
      store.rewardItems.set(item.id, item);
      persist();
      return { statusCode: 201, headers: cors, body: item };
    }

    // Reward shop: delete item
    const shopItemParams = matchPath('/api/shop/items/:itemId', pathname);
    if (method === 'DELETE' && shopItemParams) {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const item = store.rewardItems.get(shopItemParams.itemId);
      if (!item || item.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'NOT_FOUND' } };
      }
      store.rewardItems.delete(item.id);
      persist();
      await broadcast(principal.familyId, { type: 'SHOP_ITEM_DELETED', itemId: item.id });
      return { statusCode: 200, headers: cors, body: { ok: true, id: item.id } };
    }

    // Geofences: list zones
    if (method === 'GET' && pathname === '/api/geofences') {
      const zones = [...store.geofenceZones.values()].filter(
        (z) => z.familyId === principal.familyId,
      );
      return { statusCode: 200, headers: cors, body: { zones } };
    }

    // Geofences: create zone
    if (method === 'POST' && pathname === '/api/geofences') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const name = String(body.name ?? '').trim();
      const lat = Number(body.lat);
      const lng = Number(body.lng);
      const radiusMeters = Number(body.radiusMeters);
      if (
        !name ||
        !Number.isFinite(lat) ||
        lat < -90 ||
        lat > 90 ||
        !Number.isFinite(lng) ||
        lng < -180 ||
        lng > 180 ||
        !Number.isFinite(radiusMeters) ||
        radiusMeters <= 0 ||
        radiusMeters > 50_000
      ) {
        return { statusCode: 400, headers: cors, body: { error: 'INVALID_GEOFENCE' } };
      }
      const zone = {
        zoneId: crypto.randomUUID(),
        familyId: principal.familyId,
        name,
        lat,
        lng,
        radiusMeters,
        createdAt: new Date().toISOString(),
      };
      store.geofenceZones.set(zone.zoneId, zone);
      persist();
      await broadcast(principal.familyId, { type: 'GEOFENCE_CREATED', zone });
      return { statusCode: 201, headers: cors, body: zone };
    }

    // Geofences: delete zone
    const geofenceParams = matchPath('/api/geofences/:zoneId', pathname);
    if (method === 'DELETE' && geofenceParams) {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const zone = store.geofenceZones.get(geofenceParams.zoneId);
      if (!zone || zone.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'NOT_FOUND' } };
      }
      store.geofenceZones.delete(zone.zoneId);
      persist();
      await broadcast(principal.familyId, { type: 'GEOFENCE_DELETED', zoneId: zone.zoneId });
      return { statusCode: 200, headers: cors, body: { ok: true, zoneId: zone.zoneId } };
    }

    // Reward shop: redeem item
    if (method === 'POST' && pathname === '/api/shop/redeem') {
      const childId =
        principal.role === 'CHILD' && principal.childId
          ? principal.childId
          : String(body.childId ?? '');
      const itemId = String(body.itemId ?? '');
      const result = store.redeemRewardAtomic({
        familyId: principal.familyId,
        childId,
        itemId,
      });
      if (!result.ok) {
        if (result.code === 'NOT_FOUND') {
          return { statusCode: 404, headers: cors, body: { error: 'NOT_FOUND' } };
        }
        return {
          statusCode: 400,
          headers: cors,
          body: { error: result.code, remainingCoins: result.remainingCoins },
        };
      }
      persist();
      await broadcast(principal.familyId, {
        type: 'REWARD_REDEEMED',
        childId,
        itemId,
        status: result.status,
      });
      return { statusCode: 200, headers: cors, body: result };
    }

    // Location ping
    if (method === 'POST' && pathname === '/api/location/ping') {
      const childId =
        principal.role === 'CHILD' && principal.childId
          ? principal.childId
          : String(body.childId ?? '');
      const child = store.children.get(childId);
      if (!child || child.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'CHILD_NOT_FOUND' } };
      }
      const lat = Number(body.lat);
      const lng = Number(body.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return { statusCode: 400, headers: cors, body: { error: 'INVALID_COORDS' } };
      }
      const ping = {
        pingId: crypto.randomUUID(),
        familyId: principal.familyId,
        childId,
        lat,
        lng,
        accuracyMeters: typeof body.accuracyMeters === 'number' ? body.accuracyMeters : undefined,
        recordedAt: typeof body.recordedAt === 'string' ? body.recordedAt : new Date().toISOString(),
      };
      store.locationPings.push(ping);
      if (pgStore) await pgStore.insertLocationPing(ping);
      persist();
      await broadcast(principal.familyId, { type: 'LOCATION_PING', ping });
      return { statusCode: 201, headers: cors, body: ping };
    }

    // GDPR export
    if (method === 'GET' && pathname === '/api/gdpr/export') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      return { statusCode: 200, headers: cors, body: store.exportFamilyData(principal.familyId) };
    }

    // GDPR erase (right to be forgotten)
    if (method === 'DELETE' && pathname === '/api/gdpr/erase') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const keysToDelete = store.eraseFamilyData(principal.familyId);
      for (const key of keysToDelete) {
        await storage.delete(key);
      }
      if (pgStore) await pgStore.eraseFamily(principal.familyId);
      persist();
      return { statusCode: 200, headers: cors, body: { ok: true, deletedBlobs: keysToDelete.length } };
    }

    // Generate 10-min enrollment code + QR payload (parent only)
    if (method === 'POST' && pathname === '/api/devices/enroll-token') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const childId = String(body.childId ?? '');
      const child = store.children.get(childId);
      if (!child || child.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'CHILD_NOT_FOUND' } };
      }
      const bindingMode = String(body.bindingMode ?? 'DEVICE_1_TO_1') as BindingMode;
      if (!VALID_BINDING_MODES.has(bindingMode)) {
        return { statusCode: 400, headers: cors, body: { error: 'INVALID_BINDING_MODE' } };
      }
      const platformCandidate = body.platform
        ? (String(body.platform).toUpperCase() as DeviceRecord['platform'])
        : undefined;
      const now = Date.now();
      const record: EnrollTokenRecord = {
        code: generateEnrollCode(),
        familyId: principal.familyId,
        childId,
        platform: platformCandidate && VALID_PLATFORMS.has(platformCandidate) ? platformCandidate : undefined,
        bindingMode,
        osSubjectId: typeof body.osSubjectId === 'string' ? body.osSubjectId : undefined,
        displayName: typeof body.displayName === 'string' ? body.displayName.trim() : undefined,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 10 * 60_000).toISOString(),
      };
      store.enrollTokens.set(record.code, record);
      persist();

      const family = store.families.get(principal.familyId);
      const qrPayload = JSON.stringify({
        v: 1,
        code: record.code,
        familyId: record.familyId,
        childId: record.childId,
        serverPublicKeyPem: family?.signingPublicKeyPem,
        expiresAt: record.expiresAt,
      });

      return {
        statusCode: 201,
        headers: cors,
        body: {
          code: record.code,
          childId: record.childId,
          bindingMode: record.bindingMode,
          platform: record.platform,
          displayName: record.displayName,
          expiresAt: record.expiresAt,
          qrPayload,
        },
      };
    }

    // Device enroll (direct parent enrollment - backward compatible)
    if (method === 'POST' && pathname === '/api/devices/enroll') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const childId = String(body.childId ?? '');
      const child = store.children.get(childId);
      if (!child || child.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'CHILD_NOT_FOUND' } };
      }
      const bindingMode = String(body.bindingMode ?? 'DEVICE_1_TO_1') as BindingMode;
      if (!VALID_BINDING_MODES.has(bindingMode)) {
        return { statusCode: 400, headers: cors, body: { error: 'INVALID_BINDING_MODE' } };
      }
      const platformCandidate = String(body.platform ?? 'LINUX').toUpperCase() as DeviceRecord['platform'];
      const device: DeviceRecord = {
        deviceId: crypto.randomUUID(),
        familyId: principal.familyId,
        childId,
        platform: VALID_PLATFORMS.has(platformCandidate) ? platformCandidate : 'LINUX',
        bindingMode,
        osSubjectId: typeof body.osSubjectId === 'string' ? body.osSubjectId : undefined,
        displayName: String(body.displayName ?? 'Device').trim(),
        publicKeyPem: typeof body.publicKeyPem === 'string' ? body.publicKeyPem : undefined,
        createdAt: new Date().toISOString(),
      };
      store.devices.set(device.deviceId, device);
      if (pgStore) await pgStore.upsertDevice(device);
      persist();
      await broadcast(principal.familyId, {
        type: 'DEVICE_ENROLLED',
        deviceId: device.deviceId,
        childId: device.childId,
        platform: device.platform,
      });
      return { statusCode: 201, headers: cors, body: device };
    }

    // Generate 10-min pairing code for an existing device (parent only)
    const pairCodeParams = matchPath('/api/devices/:id/pair-code', pathname);
    if (method === 'POST' && pairCodeParams) {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const device = store.devices.get(pairCodeParams.id);
      if (!device || device.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'DEVICE_NOT_FOUND' } };
      }
      const now = Date.now();
      const record: EnrollTokenRecord = {
        code: generateEnrollCode(),
        familyId: principal.familyId,
        childId: device.childId,
        platform: device.platform,
        bindingMode: device.bindingMode,
        osSubjectId: device.osSubjectId,
        displayName: device.displayName,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 10 * 60_000).toISOString(),
      };
      store.enrollTokens.set(record.code, record);
      persist();

      const family = store.families.get(principal.familyId);
      const qrPayload = JSON.stringify({
        v: 1,
        code: record.code,
        familyId: record.familyId,
        childId: record.childId,
        deviceId: device.deviceId,
        serverPublicKeyPem: family?.signingPublicKeyPem,
        expiresAt: record.expiresAt,
      });

      return {
        statusCode: 201,
        headers: cors,
        body: {
          code: record.code,
          deviceId: device.deviceId,
          childId: device.childId,
          platform: device.platform,
          bindingMode: device.bindingMode,
          displayName: device.displayName,
          expiresAt: record.expiresAt,
          qrPayload,
        },
      };
    }

    // Fetch fresh ES256-signed policy snapshot for device
    const policyParams = matchPath('/api/devices/:id/policy', pathname);
    if (method === 'GET' && policyParams) {
      const device = store.devices.get(policyParams.id);
      if (!device || device.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'DEVICE_NOT_FOUND' } };
      }
      const signed = buildSignedPolicy(device);
      if (!signed) {
        return { statusCode: 404, headers: cors, body: { error: 'FAMILY_NOT_FOUND' } };
      }
      return { statusCode: 200, headers: cors, body: signed };
    }

    // Device sync (reconciles offline usage deltas, tamper events & GPS ping; returns ES256-signed snapshot)
    const syncParams = matchPath('/api/devices/:id/sync', pathname);
    if (method === 'POST' && syncParams) {
      const device = store.devices.get(syncParams.id);
      if (!device || device.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'DEVICE_NOT_FOUND' } };
      }
      const family = store.families.get(principal.familyId);
      if (!family) return { statusCode: 404, headers: cors, body: { error: 'FAMILY_NOT_FOUND' } };

      const nowIso = new Date().toISOString();
      const alerts: string[] = [];

      // Reconcile offline usage deltas into shared/category pools
      if (Array.isArray(body.usageDeltas)) {
        for (const rawDelta of body.usageDeltas) {
          const delta = asRecord(rawDelta);
          const category = String(delta.category ?? 'SHARED').trim().toUpperCase();
          const minutesDelta = Math.max(0, Math.round(Number(delta.minutesDelta ?? 0)));
          if (minutesDelta <= 0) continue;
          const entry = {
            entryId: crypto.randomUUID(),
            familyId: device.familyId,
            childId: device.childId,
            deviceId: device.deviceId,
            category,
            minutesDelta,
            recordedAt: typeof delta.recordedAt === 'string' ? delta.recordedAt : nowIso,
          };
          store.usageLogs.push(entry);
          if (pgStore) await pgStore.insertUsageLog(entry);

          const pool = store.upsertTimePool({
            familyId: device.familyId,
            childId: device.childId,
            category,
          });
          pool.usedMinutesToday += minutesDelta;
          pool.updatedAt = nowIso;
          if (remainingMinutesForPool(pool) === 0) {
            alerts.push(`POOL_EXHAUSTED:${category}`);
          }
        }
      }

      // Ingest tamper events and alert parents
      if (Array.isArray(body.tamperEvents)) {
        for (const rawEv of body.tamperEvents) {
          const ev = asRecord(rawEv);
          const severityRaw = String(ev.severity ?? 'WARN').toUpperCase();
          const severity = (
            severityRaw === 'INFO' || severityRaw === 'CRITICAL' ? severityRaw : 'WARN'
          ) as 'INFO' | 'WARN' | 'CRITICAL';
          const tamper = {
            eventId: crypto.randomUUID(),
            familyId: device.familyId,
            deviceId: device.deviceId,
            eventType: String(ev.eventType ?? 'UNKNOWN_TAMPER'),
            severity,
            details: asRecord(ev.details),
            recordedAt: typeof ev.recordedAt === 'string' ? ev.recordedAt : nowIso,
          };
          store.tamperEvents.push(tamper);
          if (pgStore) await pgStore.insertTamperEvent(tamper);
          alerts.push(`TAMPER:${tamper.eventType}`);

          await broadcast(device.familyId, { type: 'TAMPER_EVENT', event: tamper });
          if (severity !== 'INFO') {
            for (const parent of store.listParents(device.familyId)) {
              await push.sendPush({
                targetToken: parent.pushToken ?? `parent-${parent.userId}`,
                title: `AegisQuest Alert: ${tamper.eventType}`,
                body: `Device ${device.displayName} reported ${severity} event.`,
                data: { deviceId: device.deviceId, eventId: tamper.eventId },
              });
            }
          }
        }
      }

      // Optional live GPS ping
      if (body.locationPing && typeof body.locationPing === 'object') {
        const lp = asRecord(body.locationPing);
        const lat = Number(lp.lat);
        const lng = Number(lp.lng);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          const ping = {
            pingId: crypto.randomUUID(),
            familyId: device.familyId,
            childId: device.childId,
            lat,
            lng,
            accuracyMeters: typeof lp.accuracyMeters === 'number' ? lp.accuracyMeters : undefined,
            recordedAt: typeof lp.recordedAt === 'string' ? lp.recordedAt : nowIso,
          };
          store.locationPings.push(ping);
          if (pgStore) await pgStore.insertLocationPing(ping);
          await broadcast(device.familyId, { type: 'LOCATION_PING', ping });
        }
      }

      // Optional installed apps inventory snapshot
      if (Array.isArray(body.installedApps)) {
        device.installedApps = normalizeInstalledApps(body.installedApps, nowIso);
        await broadcast(device.familyId, {
          type: 'INSTALLED_APPS_UPDATED',
          deviceId: device.deviceId,
          count: device.installedApps.length,
        });
      }

      device.lastSyncAt = nowIso;
      if (pgStore) await pgStore.upsertDevice(device);
      persist();

      const signed = buildSignedPolicy(device)!;
      await broadcast(device.familyId, {
        type: 'DEVICE_SYNCED',
        deviceId: device.deviceId,
        alerts,
      });

      return {
        statusCode: 200,
        headers: cors,
        body: {
          snapshot: signed.snapshot,
          signature: signed.signature,
          alerts,
          timePools: signed.timePools,
        },
      };
    }

    // Break-glass challenge signing (parent only)
    const bgParams = matchPath('/api/devices/:id/break-glass/sign', pathname);
    if (method === 'POST' && bgParams) {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const device = store.devices.get(bgParams.id);
      if (!device || device.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'DEVICE_NOT_FOUND' } };
      }
      const family = store.families.get(principal.familyId);
      if (!family) return { statusCode: 404, headers: cors, body: { error: 'FAMILY_NOT_FOUND' } };
      const nonce = String(body.nonce ?? '').trim();
      if (!nonce) return { statusCode: 400, headers: cors, body: { error: 'MISSING_NONCE' } };
      const signature = signBreakGlassChallenge(device.deviceId, nonce, family.signingPrivateKeyPem);
      return {
        statusCode: 200,
        headers: cors,
        body: { deviceId: device.deviceId, nonce, signature },
      };
    }

    // Exception request
    if (method === 'POST' && pathname === '/api/exceptions/request') {
      const childId =
        principal.role === 'CHILD' && principal.childId
          ? principal.childId
          : String(body.childId ?? '');
      const child = store.children.get(childId);
      if (!child || child.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'CHILD_NOT_FOUND' } };
      }
      const reason = String(body.reason ?? '').trim();
      const requestedMinutes = Number(body.requestedMinutes ?? 15);
      if (!reason || !Number.isFinite(requestedMinutes) || requestedMinutes <= 0) {
        return { statusCode: 400, headers: cors, body: { error: 'INVALID_REQUEST' } };
      }
      const exception = {
        exceptionId: crypto.randomUUID(),
        familyId: principal.familyId,
        childId,
        deviceId: typeof body.deviceId === 'string' ? body.deviceId : undefined,
        reason,
        requestedMinutes,
        status: 'PENDING' as const,
        createdAt: new Date().toISOString(),
      };
      store.exceptionRequests.set(exception.exceptionId, exception);
      persist();
      await broadcast(principal.familyId, { type: 'EXCEPTION_REQUESTED', exception });
      return { statusCode: 201, headers: cors, body: exception };
    }

    // Exception review
    const excParams = matchPath('/api/exceptions/:id/review', pathname);
    if (method === 'POST' && excParams) {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, headers: cors, body: { error: 'FORBIDDEN' } };
      }
      const exc = store.exceptionRequests.get(excParams.id);
      if (!exc || exc.familyId !== principal.familyId) {
        return { statusCode: 404, headers: cors, body: { error: 'NOT_FOUND' } };
      }
      if (exc.status !== 'PENDING') {
        return { statusCode: 409, headers: cors, body: { error: 'ALREADY_REVIEWED' } };
      }
      const decision = String(body.decision ?? '').toUpperCase();
      if (decision !== 'APPROVE' && decision !== 'REJECT') {
        return { statusCode: 400, headers: cors, body: { error: 'INVALID_DECISION' } };
      }
      exc.status = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
      exc.reviewedAt = new Date().toISOString();
      if (exc.status === 'APPROVED') {
        const pool = store.upsertTimePool({
          familyId: principal.familyId,
          childId: exc.childId,
          category: 'SHARED',
        });
        pool.bonusMinutesToday += Math.max(0, Math.round(exc.requestedMinutes));
        pool.updatedAt = exc.reviewedAt;
      }
      persist();
      await broadcast(principal.familyId, { type: 'EXCEPTION_REVIEWED', exception: exc });
      return { statusCode: 200, headers: cors, body: exc };
    }

    return { statusCode: 404, headers: cors, body: { error: 'ROUTE_NOT_FOUND' } };
  }

  const httpServer = http.createServer(async (req, res) => {
    const reqUrl = req.url ?? '/';
    const headers = normalizeHeaders(req.headers);
    const cors = buildCorsHeaders(headers['origin'], opts.corsOrigins);
    const parsedUrl = new URL(reqUrl, 'http://localhost');

    // Live Server-Sent Events stream
    if ((req.method ?? 'GET').toUpperCase() === 'GET' && parsedUrl.pathname === '/api/realtime/stream') {
      const principal = await requireAuth(headers, parsedUrl.searchParams.get('token'));
      if (!principal) {
        res.writeHead(401, { 'content-type': 'application/json', ...cors });
        res.end(JSON.stringify({ error: 'UNAUTHORIZED' }));
        return;
      }

      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
        ...cors,
      });
      res.write(
        `event: connected\ndata: ${JSON.stringify({ familyId: principal.familyId, role: principal.role })}\n\n`,
      );
      activeSseResponses.add(res);

      const unsubscribe = bus.subscribe(`family:${principal.familyId}`, (event) => {
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify(event)}\n\n`);
        }
      });

      const keepAlive = setInterval(() => {
        if (!res.writableEnded) {
          res.write(': keep-alive\n\n');
        }
      }, 25_000);

      const cleanup = () => {
        clearInterval(keepAlive);
        unsubscribe();
        activeSseResponses.delete(res);
      };
      req.on('close', cleanup);
      res.on('close', cleanup);
      return;
    }

    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      const rawText = Buffer.concat(chunks).toString('utf8');
      let parsedBody: unknown = undefined;
      if (rawText.length > 0) {
        try {
          parsedBody = JSON.parse(rawText);
        } catch {
          res.writeHead(400, { 'content-type': 'application/json', ...cors });
          res.end(JSON.stringify({ error: 'INVALID_JSON' }));
          return;
        }
      }

      const clientIp =
        headers['x-forwarded-for']?.split(',')[0]?.trim() ||
        req.socket.remoteAddress ||
        '127.0.0.1';

      const result = await handleRequest(
        req.method ?? 'GET',
        reqUrl,
        headers,
        parsedBody,
        clientIp,
      );

      if (result.rawBody) {
        res.writeHead(result.statusCode, result.headers ?? {});
        res.end(result.rawBody);
        return;
      }

      res.writeHead(result.statusCode, {
        'content-type': result.statusCode === 204 ? 'text/plain' : 'application/json',
        ...(result.headers ?? {}),
      });
      res.end(result.statusCode === 204 ? '' : JSON.stringify(result.body));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'INTERNAL_ERROR';
      res.writeHead(500, { 'content-type': 'application/json', ...cors });
      res.end(JSON.stringify({ error: msg }));
    }
  });

  return {
    aegisCtx,
    async ready() {
      // No async plugin graph to boot; kept for Fastify compatibility.
    },
    async close() {
      for (const res of activeSseResponses) {
        try {
          res.end();
        } catch {
          // ignore
        }
      }
      activeSseResponses.clear();
      if (!httpServer.listening) return;
      await new Promise<void>((resolve, reject) => {
        httpServer.close((err) => (err ? reject(err) : resolve()));
      });
    },
    async listen({ port, host = '0.0.0.0' }) {
      await new Promise<void>((resolve) => {
        httpServer.listen(port, host, () => resolve());
      });
      const addr = httpServer.address();
      if (addr && typeof addr === 'object') {
        return `http://${addr.address}:${addr.port}`;
      }
      return String(addr ?? '');
    },
    address() {
      return httpServer.address();
    },
    async inject(req: InjectRequest): Promise<InjectResponse> {
      const headers = normalizeHeaders(req.headers);
      const result = await handleRequest(req.method, req.url, headers, req.payload);
      const bodyStr = result.rawBody
        ? result.rawBody.toString('base64')
        : result.statusCode === 204
          ? ''
          : JSON.stringify(result.body);
      return {
        statusCode: result.statusCode,
        headers: {
          'content-type': result.statusCode === 204 ? 'text/plain' : 'application/json',
          ...(result.headers ?? {}),
        },
        body: bodyStr,
        json<T = any>() {
          return JSON.parse(bodyStr) as T;
        },
      };
    },
  };
}
