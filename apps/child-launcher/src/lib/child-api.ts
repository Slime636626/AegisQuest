/**
 * Live API client for AegisQuest Launcher (Child App).
 *
 * STRICT ROLE ISOLATION:
 * This module only accesses child-scoped endpoints using a child token.
 * Parent administrative routes are never referenced here.
 */

export interface ChildApiResult<T> {
  ok: boolean;
  offline?: boolean;
  status: number;
  data?: T;
  error?: string;
}

export interface ChildRealtimeEvent {
  type: string;
  [key: string]: unknown;
}

export interface ChildApiClientConfig {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  eventSourceFactory?: (url: string) => EventSource;
}

const CHILD_TOKEN_KEY = 'aegisquest.child.token';

function readDefaultBaseUrl(): string {
  try {
    const androidBridge = (
      globalThis as unknown as {
        AegisQuestAndroid?: { getBackendUrl?: () => string };
      }
    ).AegisQuestAndroid;
    if (androidBridge) {
      const fromBridge =
        typeof androidBridge.getBackendUrl === 'function'
          ? androidBridge.getBackendUrl()
          : '';
      if (fromBridge && fromBridge.trim().length > 0) {
        return fromBridge.replace(/\/+$/, '');
      }
      return 'http://10.0.2.2:4000';
    }
  } catch {
    // Ignore bridge lookup errors
  }
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const raw = env?.VITE_API_URL;
    if (raw && raw.trim().length > 0) return raw.replace(/\/+$/, '');
  } catch {
    // Ignore in non-Vite environments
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

export class ChildApiClient {
  readonly baseUrl: string;
  private readonly fetchImpl?: typeof fetch;
  private readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
  private readonly eventSourceFactory?: (url: string) => EventSource;
  private childToken: string | null = null;

  constructor(config: ChildApiClientConfig = {}) {
    this.baseUrl = (config.baseUrl ?? readDefaultBaseUrl()).replace(/\/+$/, '');
    this.fetchImpl = config.fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined);
    this.storage = config.storage ?? getSafeStorage();
    this.eventSourceFactory = config.eventSourceFactory;
    this.childToken = this.loadToken();
  }

  private loadToken(): string | null {
    if (!this.storage) return null;
    try {
      const token = this.storage.getItem(CHILD_TOKEN_KEY);
      return token && token.length > 0 ? token : null;
    } catch {
      return null;
    }
  }

  getChildToken(): string | null {
    return this.childToken;
  }

  setChildToken(token: string | null): void {
    const cleaned = token && token.trim().length > 0 ? token.trim() : null;
    this.childToken = cleaned;
    if (!this.storage) return;
    try {
      if (cleaned) this.storage.setItem(CHILD_TOKEN_KEY, cleaned);
      else this.storage.removeItem(CHILD_TOKEN_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    requireAuth = true,
  ): Promise<ChildApiResult<T>> {
    if (!this.fetchImpl) {
      return { ok: false, offline: true, status: 0, error: 'FETCH_UNAVAILABLE' };
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (this.childToken) {
      headers['Authorization'] = `Bearer ${this.childToken}`;
    } else if (requireAuth) {
      return { ok: false, status: 401, error: 'CHILD_NOT_PAIRED' };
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

  health(): Promise<ChildApiResult<{ ok: boolean; service: string }>> {
    return this.request('GET', '/api/health', undefined, false);
  }

  /**
   * Connects to demo mode and strictly keeps ONLY the child token.
   */
  async connectDemoChild(): Promise<ChildApiResult<{ childToken: string }>> {
    const res = await this.request<Record<string, unknown>>('POST', '/api/demo/seed', {}, false);
    if (!res.ok || !res.data) {
      return { ok: false, offline: res.offline, status: res.status, error: res.error };
    }
    const token = String(
      res.data.childToken ??
        (res.data.child && typeof res.data.child === 'object'
          ? (res.data.child as Record<string, unknown>).childToken ??
            (res.data.child as Record<string, unknown>).token ??
            ''
          : ''),
    );
    if (!token) {
      return { ok: false, status: res.status, error: 'NO_CHILD_TOKEN_RETURNED' };
    }
    this.setChildToken(token);
    return { ok: true, status: res.status, data: { childToken: token } };
  }

  getMe(): Promise<ChildApiResult<Record<string, unknown>>> {
    return this.request('GET', '/api/child/me');
  }

  submitQuest(
    questId: string,
    payload: { note?: string; proofBase64?: string; proofMime?: string },
  ): Promise<ChildApiResult<Record<string, unknown>>> {
    return this.request('POST', `/api/quests/${encodeURIComponent(questId)}/submit`, payload);
  }

  redeemReward(itemId: string): Promise<ChildApiResult<Record<string, unknown>>> {
    return this.request('POST', '/api/shop/redeem', { itemId });
  }

  requestException(
    appName: string,
    requestedMinutes: number,
    reason: string,
  ): Promise<ChildApiResult<Record<string, unknown>>> {
    return this.request('POST', '/api/exceptions/request', {
      appName,
      requestedMinutes,
      reason,
    });
  }

  subscribeRealtime(
    onEvent: (event: ChildRealtimeEvent) => void,
    onStatus?: (connected: boolean) => void,
  ): () => void {
    const factory =
      this.eventSourceFactory ??
      (typeof EventSource === 'function' ? (url: string) => new EventSource(url) : undefined);
    if (!this.childToken || !factory) {
      onStatus?.(false);
      return () => undefined;
    }

    const url = `${this.baseUrl}/api/realtime/stream?token=${encodeURIComponent(this.childToken)}`;
    let source: EventSource | null = null;
    try {
      source = factory(url);
      source.onopen = () => onStatus?.(true);
      source.onerror = () => onStatus?.(false);
      source.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data)) as ChildRealtimeEvent;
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
