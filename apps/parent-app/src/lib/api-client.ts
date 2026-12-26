/**
 * Live API client for AegisQuest Guard (Parent App).
 * Connects to backend via VITE_API_URL (default http://localhost:4000)
 * with graceful offline fallback when the backend is unavailable.
 */

export interface AuthSession {
  token: string;
  userId?: string;
  familyId?: string;
  email?: string;
  isDemo?: boolean;
}

export interface ApiResult<T> {
  ok: boolean;
  offline?: boolean;
  status: number;
  data?: T;
  error?: string;
}

export interface RealtimeEventPayload {
  type: string;
  [key: string]: unknown;
}

export interface EnrollmentTokenResponse {
  code?: string;
  token?: string;
  enrollmentCode?: string;
  qrPayload?: string;
  expiresAt?: string;
}

export interface BreakGlassSignResponse {
  signature?: string;
  token?: string;
  challengeNonce?: string;
  deviceId?: string;
  signedAt?: string;
}

export interface ParentApiClientConfig {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  eventSourceFactory?: (url: string) => EventSource;
}

const TOKEN_KEY = 'aegisquest.parent.token';
const SESSION_KEY = 'aegisquest.parent.session';

export function readDefaultBaseUrl(): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const raw = env?.VITE_API_URL;
    if (raw && raw.trim().length > 0) return raw.replace(/\/+$/, '');
  } catch {
    // Ignore in non-Vite environments
  }
  try {
    const loc = (globalThis as unknown as { window?: { location?: { protocol?: string; hostname?: string } } })
      .window?.location;
    if (loc?.hostname && loc.hostname.trim().length > 0) {
      const protocol = loc.protocol && loc.protocol.startsWith('http') ? loc.protocol : 'http:';
      return `${protocol}//${loc.hostname}:4000`;
    }
  } catch {
    // Ignore in non-browser environments
  }
  return 'http://localhost:4000';
}

function getSafeStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null {
  try {
    if (typeof globalThis.localStorage !== 'undefined') return globalThis.localStorage;
  } catch {
    // Ignore storage access errors
  }
  return null;
}

export class ParentApiClient {
  readonly baseUrl: string;
  private readonly fetchImpl?: typeof fetch;
  private readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
  private readonly eventSourceFactory?: (url: string) => EventSource;
  private session: AuthSession | null = null;

  constructor(config: ParentApiClientConfig = {}) {
    this.baseUrl = (config.baseUrl ?? readDefaultBaseUrl()).replace(/\/+$/, '');
    this.fetchImpl = config.fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined);
    this.storage = config.storage ?? getSafeStorage();
    this.eventSourceFactory = config.eventSourceFactory;
    this.session = this.loadSession();
  }

  private loadSession(): AuthSession | null {
    if (!this.storage) return null;
    try {
      const raw = this.storage.getItem(SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AuthSession;
        if (parsed && typeof parsed.token === 'string' && parsed.token.length > 0) {
          return parsed;
        }
      }
      const token = this.storage.getItem(TOKEN_KEY);
      if (token) return { token };
    } catch {
      return null;
    }
    return null;
  }

  getSession(): AuthSession | null {
    return this.session;
  }

  getToken(): string | null {
    return this.session?.token ?? null;
  }

  setSession(session: AuthSession | null): void {
    this.session = session;
    if (!this.storage) return;
    try {
      if (session) {
        this.storage.setItem(TOKEN_KEY, session.token);
        this.storage.setItem(SESSION_KEY, JSON.stringify(session));
      } else {
        this.storage.removeItem(TOKEN_KEY);
        this.storage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore quota or privacy errors
    }
  }

  logout(): void {
    this.setSession(null);
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    requireAuth = true,
  ): Promise<ApiResult<T>> {
    if (!this.fetchImpl) {
      return { ok: false, offline: true, status: 0, error: 'FETCH_UNAVAILABLE' };
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const token = this.getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    } else if (requireAuth) {
      return { ok: false, status: 401, error: 'NOT_AUTHENTICATED' };
    }

    try {
      const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

      const contentType = res.headers.get?.('content-type') ?? '';
      let payload: unknown = undefined;
      if (contentType.includes('application/json')) {
        payload = await res.json();
      } else {
        const text = await res.text();
        if (text) {
          try {
            payload = JSON.parse(text);
          } catch {
            payload = text;
          }
        }
      }

      if (!res.ok) {
        const errCode =
          payload && typeof payload === 'object' && 'error' in payload
            ? String((payload as Record<string, unknown>).error)
            : `HTTP_${res.status}`;
        return { ok: false, status: res.status, data: payload as T, error: errCode };
      }

      return { ok: true, status: res.status, data: payload as T };
    } catch (err) {
      return {
        ok: false,
        offline: true,
        status: 0,
        error: err instanceof Error ? err.message : 'NETWORK_ERROR',
      };
    }
  }

  health(): Promise<ApiResult<{ ok: boolean; service: string }>> {
    return this.request('GET', '/api/health', undefined, false);
  }

  async login(email: string, password: string): Promise<ApiResult<AuthSession>> {
    const res = await this.request<{ token: string; userId?: string; familyId?: string }>(
      'POST',
      '/api/auth/login',
      { email, password },
      false,
    );
    if (res.ok && res.data?.token) {
      const session: AuthSession = {
        token: res.data.token,
        userId: res.data.userId,
        familyId: res.data.familyId,
        email,
      };
      this.setSession(session);
      return { ok: true, status: res.status, data: session };
    }
    return { ...res, data: undefined };
  }

  async register(
    familyName: string,
    email: string,
    password: string,
  ): Promise<ApiResult<AuthSession>> {
    const res = await this.request<{ token: string; userId?: string; familyId?: string }>(
      'POST',
      '/api/auth/register',
      { familyName, email, password },
      false,
    );
    if (res.ok && res.data?.token) {
      const session: AuthSession = {
        token: res.data.token,
        userId: res.data.userId,
        familyId: res.data.familyId,
        email,
      };
      this.setSession(session);
      return { ok: true, status: res.status, data: session };
    }
    return { ...res, data: undefined };
  }

  async loginWithGoogle(
    idToken: string,
    familyName?: string,
  ): Promise<ApiResult<AuthSession & { isNewUser?: boolean }>> {
    const res = await this.request<{
      token: string;
      userId?: string;
      familyId?: string;
      email?: string;
      isNewUser?: boolean;
    }>(
      'POST',
      '/api/auth/google',
      { idToken, ...(familyName ? { familyName } : {}) },
      false,
    );
    if (res.ok && res.data?.token) {
      const session: AuthSession = {
        token: res.data.token,
        userId: res.data.userId,
        familyId: res.data.familyId,
        email: res.data.email,
      };
      this.setSession(session);
      return {
        ok: true,
        status: res.status,
        data: { ...session, isNewUser: res.data.isNewUser },
      };
    }
    return { ...res, data: undefined };
  }

  async seedDemo(): Promise<ApiResult<Record<string, unknown>>> {
    const res = await this.request<Record<string, unknown>>(
      'POST',
      '/api/demo/seed',
      {},
      false,
    );
    if (res.ok && res.data) {
      const token = String(
        res.data.parentToken ??
          res.data.token ??
          (res.data.parent && typeof res.data.parent === 'object'
            ? (res.data.parent as Record<string, unknown>).token ?? ''
            : ''),
      );
      if (token) {
        this.setSession({
          token,
          userId: typeof res.data.parentUserId === 'string' ? res.data.parentUserId : undefined,
          familyId: typeof res.data.familyId === 'string' ? res.data.familyId : undefined,
          email:
            typeof res.data.parentEmail === 'string' ? res.data.parentEmail : 'demo@aegisquest.local',
          isDemo: true,
        });
      }
    }
    return res;
  }

  getOverview(): Promise<ApiResult<Record<string, unknown>>> {
    return this.request('GET', '/api/families/overview');
  }

  createFamily(name: string): Promise<ApiResult<Record<string, unknown>>> {
    return this.request('POST', '/api/families/create', { name });
  }

  addChild(
    name: string,
    age: number,
  ): Promise<ApiResult<{ childId?: string; name?: string; age?: number; childToken?: string }>> {
    return this.request('POST', '/api/families/children', { name, age });
  }

  createQuest(payload: {
    childId: string;
    title: string;
    type: 'CHORE' | 'HOMEWORK' | 'READING' | 'EXERCISE' | 'HABIT';
    xpReward: number;
    coinsReward: number;
    requiresPhotoProof: boolean;
  }): Promise<ApiResult<Record<string, unknown>>> {
    return this.request('POST', '/api/quests', payload);
  }

  getGeofences(): Promise<ApiResult<{ geofences?: Record<string, unknown>[] }>> {
    return this.request('GET', '/api/geofences');
  }

  createGeofence(payload: {
    name: string;
    lat: number;
    lng: number;
    radiusMeters: number;
    zoneType?: 'HOME' | 'SCHOOL' | 'RESTRICTED';
  }): Promise<ApiResult<Record<string, unknown>>> {
    return this.request('POST', '/api/geofences', payload);
  }

  deleteGeofence(id: string): Promise<ApiResult<{ ok: boolean }>> {
    return this.request('DELETE', `/api/geofences/${encodeURIComponent(id)}`);
  }

  getDeviceInstalledApps(deviceId: string): Promise<
    ApiResult<{
      deviceId?: string;
      installedApps?: Array<{
        packageName: string;
        label: string;
        category: string;
        isSystemApp?: boolean;
        usedMinutesToday?: number;
        lastDetectedAt?: string;
      }>;
      appLimits?: Array<{
        packageName: string;
        label: string;
        category?: string;
        blocked: boolean;
        dailyLimitMinutes: number;
        updatedAt?: string;
      }>;
    }>
  > {
    return this.request('GET', `/api/devices/${encodeURIComponent(deviceId)}/installed-apps`);
  }

  updateAppLimits(
    appLimits: Array<{
      packageName: string;
      label: string;
      category?: string;
      blocked: boolean;
      dailyLimitMinutes: number;
    }>,
  ): Promise<
    ApiResult<{
      ok?: boolean;
      appLimits?: Array<{
        packageName: string;
        label: string;
        category?: string;
        blocked: boolean;
        dailyLimitMinutes: number;
        updatedAt?: string;
      }>;
    }>
  > {
    return this.request('POST', '/api/rules/apps', { appLimits });
  }

  getRoutines(): Promise<ApiResult<{ routines?: Record<string, unknown>[] }>> {
    return this.request('GET', '/api/routines');
  }

  saveRoutine(routine: Record<string, unknown>): Promise<ApiResult<Record<string, unknown>>> {
    return this.request('POST', '/api/routines', routine);
  }

  deleteRoutine(id: string): Promise<ApiResult<{ ok: boolean }>> {
    return this.request('DELETE', `/api/routines/${encodeURIComponent(id)}`);
  }

  updateCategoryLimits(
    categoryLimits: Array<{
      category: string;
      labelSk?: string;
      dailyLimitMinutes: number;
      blocked: boolean;
    }>,
    applyPreset = false,
  ): Promise<ApiResult<Record<string, unknown>>> {
    return this.request('POST', '/api/rules/categories', { categoryLimits, applyPreset });
  }

  updateWebFilter(webFilter: {
    enabled: boolean;
    safeSearch?: boolean;
    blockedServices: string[];
    blockedDomains: string[];
    allowlistDomains?: string[];
    browserMode?: 'BLOCKLIST_PLUS_SERVICES' | 'ALLOWLIST_ONLY';
  }): Promise<ApiResult<Record<string, unknown>>> {
    return this.request('POST', '/api/rules/web', webFilter);
  }

  getHolidays(
    country: string,
    year = new Date().getFullYear(),
  ): Promise<
    ApiResult<{
      countryCode: string;
      year: number;
      source: string;
      entries: Array<{
        id: string;
        name: string;
        startDate: string;
        endDate: string;
        kind: 'PUBLIC_HOLIDAY' | 'SCHOOL_HOLIDAY' | 'FAMILY_VACATION';
        countryCode: string;
      }>;
      publicCount?: number;
      schoolCount?: number;
    }>
  > {
    return this.request(
      'GET',
      `/api/holidays?country=${encodeURIComponent(country.toUpperCase())}&year=${encodeURIComponent(String(year))}`,
      undefined,
      false,
    );
  }

  saveCalendarSettings(
    countryCode: string,
    familyVacations: Array<{
      id: string;
      name: string;
      startDate: string;
      endDate: string;
      kind: 'FAMILY_VACATION' | 'PUBLIC_HOLIDAY' | 'SCHOOL_HOLIDAY';
      countryCode: string;
    }>,
  ): Promise<ApiResult<Record<string, unknown>>> {
    return this.request('POST', '/api/families/calendar', {
      countryCode: countryCode.toUpperCase(),
      familyVacations,
    });
  }

  getHabits(): Promise<ApiResult<{ habits?: Record<string, unknown>[] }>> {
    return this.request('GET', '/api/habits');
  }

  createHabit(payload: {
    childId: string;
    title: string;
    icon?: string;
    kind: 'HABIT' | 'GOAL';
    targetPerWeek?: number;
    parentNote?: string;
    rewardXp?: number;
    rewardCoins?: number;
  }): Promise<ApiResult<Record<string, unknown>>> {
    return this.request('POST', '/api/habits', payload);
  }

  deleteHabit(habitId: string): Promise<ApiResult<{ ok: boolean }>> {
    return this.request('DELETE', `/api/habits/${encodeURIComponent(habitId)}`);
  }

  valuateHabit(
    habitId: string,
    payload: {
      rewardCoins: number;
      trackingOnly?: boolean;
      weightTier?: 'NONE' | 'LIGHT' | 'MEDIUM' | 'HEAVY';
      parentNote?: string;
    },
  ): Promise<ApiResult<Record<string, unknown>>> {
    return this.request('POST', `/api/habits/${encodeURIComponent(habitId)}/valuate`, payload);
  }

  getParentMessages(): Promise<ApiResult<{ messages?: Record<string, unknown>[] }>> {
    return this.request('GET', '/api/parent-messages');
  }

  sendParentMessage(childId: string, text: string): Promise<ApiResult<Record<string, unknown>>> {
    return this.request('POST', '/api/parent-messages', { childId, text });
  }

  reviewQuestSubmission(
    questId: string,
    submissionId: string,
    decision: 'APPROVE' | 'REJECT',
    comment?: string,
  ): Promise<ApiResult<Record<string, unknown>>> {
    return this.request(
      'POST',
      `/api/quests/${encodeURIComponent(questId)}/submissions/${encodeURIComponent(submissionId)}/review`,
      { decision, comment },
    );
  }

  reviewException(
    requestId: string,
    decision: 'APPROVE' | 'REJECT',
    comment?: string,
  ): Promise<ApiResult<Record<string, unknown>>> {
    return this.request('POST', `/api/exceptions/${encodeURIComponent(requestId)}/review`, {
      decision,
      comment,
    });
  }

  updateServices(payload: {
    blockedServices: string[];
    browserMode: 'BLOCKLIST_PLUS_SERVICES' | 'ALLOWLIST_ONLY';
    allowlistDomains: string[];
    blockedDomains: string[];
  }): Promise<ApiResult<Record<string, unknown>>> {
    return this.request('POST', '/api/rules/services', payload);
  }

  createEnrollToken(
    childId: string,
    platform: string,
  ): Promise<ApiResult<EnrollmentTokenResponse>> {
    return this.request('POST', '/api/devices/enroll-token', {
      childId,
      platform: platform.toUpperCase(),
    });
  }

  gdprExport(): Promise<ApiResult<Record<string, unknown>>> {
    return this.request('GET', '/api/gdpr/export');
  }

  gdprErase(): Promise<ApiResult<{ ok: boolean; deletedBlobs?: number }>> {
    return this.request('DELETE', '/api/gdpr/erase');
  }

  signBreakGlass(
    deviceId: string,
    challengeNonce?: string,
  ): Promise<ApiResult<BreakGlassSignResponse>> {
    return this.request(
      'POST',
      `/api/devices/${encodeURIComponent(deviceId)}/break-glass/sign`,
      { challengeNonce: challengeNonce || undefined },
    );
  }

  subscribeRealtime(
    onEvent: (event: RealtimeEventPayload) => void,
    onStatus?: (connected: boolean) => void,
  ): () => void {
    const token = this.getToken();
    const factory =
      this.eventSourceFactory ??
      (typeof EventSource === 'function' ? (url: string) => new EventSource(url) : undefined);
    if (!token || !factory) {
      onStatus?.(false);
      return () => undefined;
    }

    const url = `${this.baseUrl}/api/realtime/stream?token=${encodeURIComponent(token)}`;
    let source: EventSource | null = null;
    try {
      source = factory(url);
      source.onopen = () => onStatus?.(true);
      source.onerror = () => onStatus?.(false);
      source.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data)) as RealtimeEventPayload;
          if (parsed && typeof parsed.type === 'string') {
            onEvent(parsed);
          }
        } catch {
          // Ignore malformed event payloads
        }
      };
    } catch {
      onStatus?.(false);
      return () => undefined;
    }

    return () => {
      try {
        source?.close();
      } catch {
        // Ignore close errors
      }
      onStatus?.(false);
    };
  }
}
