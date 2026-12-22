import type { NetworkFilterPolicy } from '@aegisquest/shared-core';

export interface PolicySyncMessage {
  type: 'POLICY_SNAPSHOT';
  version: number;
  policy: NetworkFilterPolicy;
}

export interface WebSocketLike {
  addEventListener(event: 'open' | 'message' | 'close' | 'error', listener: (ev: { data?: unknown }) => void): void;
  close(): void;
}

export interface PolicySyncClientOptions {
  url: string;
  onPolicy: (policy: NetworkFilterPolicy, version: number) => void;
  onError?: (err: unknown) => void;
  reconnectDelayMs?: number;
  createSocket?: (url: string) => WebSocketLike;
}

export class PolicySyncClient {
  private readonly url: string;
  private readonly onPolicy: (policy: NetworkFilterPolicy, version: number) => void;
  private readonly onError?: (err: unknown) => void;
  private readonly reconnectDelayMs: number;
  private readonly createSocket: (url: string) => WebSocketLike;
  private socket: WebSocketLike | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  private latestVersion = -1;

  constructor(options: PolicySyncClientOptions) {
    this.url = options.url;
    this.onPolicy = options.onPolicy;
    this.onError = options.onError;
    this.reconnectDelayMs = options.reconnectDelayMs ?? 5000;
    this.createSocket =
      options.createSocket ??
      ((url) => new WebSocket(url) as unknown as WebSocketLike);
  }

  connect(): void {
    if (this.closed) return;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    try {
      const ws = this.createSocket(this.url);
      this.socket = ws;

      ws.addEventListener('message', (ev) => {
        try {
          const raw = typeof ev.data === 'string' ? ev.data : String(ev.data ?? '');
          const parsed = JSON.parse(raw) as PolicySyncMessage;
          if (parsed?.type === 'POLICY_SNAPSHOT' && parsed.policy && typeof parsed.version === 'number') {
            if (parsed.version > this.latestVersion) {
              this.latestVersion = parsed.version;
              this.onPolicy(parsed.policy, parsed.version);
            }
          }
        } catch (err) {
          this.onError?.(err);
        }
      });

      ws.addEventListener('error', (err) => {
        this.onError?.(err);
      });

      ws.addEventListener('close', () => {
        if (!this.closed) {
          this.scheduleReconnect();
        }
      });
    } catch (err) {
      this.onError?.(err);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.closed || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, this.reconnectDelayMs);
    this.reconnectTimer.unref?.();
  }

  close(): void {
    this.closed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.socket?.close();
    this.socket = null;
  }
}

export interface HttpPolicySyncClientOptions {
  url: string;
  token?: string;
  pollIntervalMs?: number;
  fetchFn?: typeof fetch;
  onPolicy: (policy: NetworkFilterPolicy, version: number) => void;
  onError?: (err: unknown) => void;
}

/**
 * HTTP polling policy sync client for backend endpoints returning
 * `{ version, policy }` or `{ type: 'POLICY_SNAPSHOT', version, policy }`.
 */
export class HttpPolicySyncClient {
  private readonly url: string;
  private readonly token?: string;
  private readonly pollIntervalMs: number;
  private readonly fetchFn: typeof fetch;
  private readonly onPolicy: (policy: NetworkFilterPolicy, version: number) => void;
  private readonly onError?: (err: unknown) => void;
  private timer: ReturnType<typeof setInterval> | null = null;
  private latestVersion = -1;
  private closed = false;

  constructor(options: HttpPolicySyncClientOptions) {
    this.url = options.url;
    this.token = options.token;
    this.pollIntervalMs = options.pollIntervalMs ?? 15_000;
    this.fetchFn = options.fetchFn ?? fetch;
    this.onPolicy = options.onPolicy;
    this.onError = options.onError;
  }

  async pollOnce(): Promise<boolean> {
    if (this.closed) return false;
    const headers: Record<string, string> = { accept: 'application/json' };
    if (this.token) {
      headers['authorization'] = `Bearer ${this.token}`;
    }

    const res = await this.fetchFn(this.url, { method: 'GET', headers });
    if (!res.ok) {
      throw new Error(`HTTP policy sync failed: ${res.status}`);
    }
    const parsed = (await res.json()) as Partial<PolicySyncMessage>;
    if (parsed?.policy && typeof parsed.version === 'number' && parsed.version > this.latestVersion) {
      this.latestVersion = parsed.version;
      this.onPolicy(parsed.policy, parsed.version);
      return true;
    }
    return false;
  }

  start(): void {
    if (this.closed || this.timer) return;
    const tick = () => {
      this.pollOnce().catch((err) => this.onError?.(err));
    };
    tick();
    this.timer = setInterval(tick, this.pollIntervalMs);
    this.timer.unref?.();
  }

  close(): void {
    this.closed = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

export interface SsePolicySyncClientOptions {
  url: string;
  token?: string;
  reconnectDelayMs?: number;
  fetchFn?: typeof fetch;
  onPolicy: (policy: NetworkFilterPolicy, version: number) => void;
  onError?: (err: unknown) => void;
}

/**
 * Lightweight Server-Sent Events (SSE) policy sync client using fetch streaming.
 * Parses `data: {...}` frames into monotonic policy snapshot updates.
 */
export class SsePolicySyncClient {
  private readonly url: string;
  private readonly token?: string;
  private readonly reconnectDelayMs: number;
  private readonly fetchFn: typeof fetch;
  private readonly onPolicy: (policy: NetworkFilterPolicy, version: number) => void;
  private readonly onError?: (err: unknown) => void;
  private abortController: AbortController | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private latestVersion = -1;
  private closed = false;

  constructor(options: SsePolicySyncClientOptions) {
    this.url = options.url;
    this.token = options.token;
    this.reconnectDelayMs = options.reconnectDelayMs ?? 5_000;
    this.fetchFn = options.fetchFn ?? fetch;
    this.onPolicy = options.onPolicy;
    this.onError = options.onError;
  }

  connect(): void {
    if (this.closed) return;
    this.abortController?.abort();
    const controller = new AbortController();
    this.abortController = controller;

    void this.readStream(controller.signal);
  }

  private async readStream(signal: AbortSignal): Promise<void> {
    try {
      const headers: Record<string, string> = { accept: 'text/event-stream' };
      if (this.token) {
        headers['authorization'] = `Bearer ${this.token}`;
      }

      const res = await this.fetchFn(this.url, { method: 'GET', headers, signal });
      if (!res.ok || !res.body) {
        throw new Error(`SSE policy sync failed: HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let pending = '';

      while (!this.closed && !signal.aborted) {
        const { done, value } = await reader.read();
        if (done) break;
        pending += decoder.decode(value, { stream: true });

        let newlineIdx: number;
        while ((newlineIdx = pending.indexOf('\n')) !== -1) {
          const line = pending.slice(0, newlineIdx).trim();
          pending = pending.slice(newlineIdx + 1);
          if (!line.startsWith('data:')) continue;
          const jsonText = line.slice(5).trim();
          if (!jsonText) continue;
          try {
            const parsed = JSON.parse(jsonText) as Partial<PolicySyncMessage>;
            if (parsed?.policy && typeof parsed.version === 'number' && parsed.version > this.latestVersion) {
              this.latestVersion = parsed.version;
              this.onPolicy(parsed.policy, parsed.version);
            }
          } catch (err) {
            this.onError?.(err);
          }
        }
      }
    } catch (err) {
      if (!this.closed && !signal.aborted) {
        this.onError?.(err);
      }
    } finally {
      if (!this.closed && !signal.aborted) {
        this.scheduleReconnect();
      }
    }
  }

  private scheduleReconnect(): void {
    if (this.closed || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, this.reconnectDelayMs);
    this.reconnectTimer.unref?.();
  }

  close(): void {
    this.closed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.abortController?.abort();
    this.abortController = null;
  }
}
