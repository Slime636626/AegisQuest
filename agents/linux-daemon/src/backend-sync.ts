export interface DevicePolicyResponse {
  version: number;
  policy: {
    browserMode?: 'BLOCKLIST_PLUS_SERVICES' | 'ALLOWLIST_ONLY';
    blockedServices?: string[];
    blockedDomains?: string[];
    allowlistDomains?: string[];
    blockDoh?: boolean;
    blockQuic?: boolean;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface UsageSyncPayload {
  deviceId: string;
  usageDeltas: Array<{
    uid: number;
    childProfileId?: string;
    consumedSeconds: number;
  }>;
  tamperEvents?: Array<{
    type: string;
    detail?: string;
    timestampIso: string;
  }>;
}

export interface BackendSyncClientOptions {
  baseUrl: string;
  deviceId: string;
  deviceToken?: string;
  intervalMs?: number;
  fetchFn?: typeof fetch;
  onPolicy?: (response: DevicePolicyResponse) => void;
  onError?: (err: unknown) => void;
}

export class BackendSyncClient {
  private readonly baseUrl: string;
  private readonly deviceId: string;
  private readonly deviceToken?: string;
  private readonly intervalMs: number;
  private readonly fetchFn: typeof fetch;
  private readonly onPolicy?: (response: DevicePolicyResponse) => void;
  private readonly onError?: (err: unknown) => void;
  private timer: ReturnType<typeof setInterval> | null = null;
  private stopped = false;

  constructor(options: BackendSyncClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.deviceId = options.deviceId;
    this.deviceToken = options.deviceToken;
    this.intervalMs = options.intervalMs ?? 30_000;
    this.fetchFn = options.fetchFn ?? fetch;
    this.onPolicy = options.onPolicy;
    this.onError = options.onError;
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = { 'content-type': 'application/json' };
    if (this.deviceToken) {
      h['authorization'] = `Bearer ${this.deviceToken}`;
    }
    return h;
  }

  async fetchPolicy(): Promise<DevicePolicyResponse> {
    const url = `${this.baseUrl}/api/devices/${encodeURIComponent(this.deviceId)}/policy`;
    const res = await this.fetchFn(url, { method: 'GET', headers: this.headers() });
    if (!res.ok) {
      throw new Error(`Policy fetch failed: HTTP ${res.status}`);
    }
    const data = (await res.json()) as DevicePolicyResponse;
    this.onPolicy?.(data);
    return data;
  }

  async syncUsage(payload: UsageSyncPayload): Promise<DevicePolicyResponse | null> {
    const url = `${this.baseUrl}/api/devices/${encodeURIComponent(this.deviceId)}/sync`;
    const res = await this.fetchFn(url, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(`Usage sync failed: HTTP ${res.status}`);
    }
    const text = await res.text();
    if (!text) return null;
    const data = JSON.parse(text) as DevicePolicyResponse;
    if (data && typeof data === 'object') {
      this.onPolicy?.(data);
    }
    return data;
  }

  start(): void {
    if (this.timer || this.stopped) return;
    const poll = () => {
      this.fetchPolicy().catch((err) => this.onError?.(err));
    };
    poll();
    this.timer = setInterval(poll, this.intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
