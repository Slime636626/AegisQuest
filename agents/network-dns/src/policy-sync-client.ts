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
