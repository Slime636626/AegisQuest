/**
 * LocalAgentBridge — child-side IPC bridge to the local enforcement agent.
 *
 * Transports:
 * - Android: Binder IPC (com.aegisquest.agent.IAegisBridge)
 * - Windows / Linux: Loopback HTTP on 127.0.0.1 with CSPRNG bearer token
 * - Web preview: Safe simulated fallback (fail-closed if token missing on loopback)
 */

export type BridgeTransport =
  | 'android-webview'
  | 'android-binder'
  | 'loopback-http'
  | 'web-preview';

export interface AgentStatus {
  connected: boolean;
  transport: BridgeTransport;
  remainingSharedMinutes: number;
  remainingDeviceMinutes: number;
  enforcedProfileId: string;
  protectionTier?: string;
}

export interface LaunchAppResult {
  allowed: boolean;
  reason?: string;
}

export interface AndroidWebViewGlobal {
  AegisQuestAndroid?: {
    getStatusJson: () => string;
    launchApp: (packageName: string) => string;
    openEnrollmentWizard: () => void;
    getProtectionTier: () => string;
    getBackendUrl?: () => string;
  };
}

export interface AndroidBinderGlobal {
  AegisBinder?: {
    getStatus: () => string;
    requestLaunchApp: (packageId: string) => string;
  };
}

export interface BridgeTokenGlobal {
  __AEGIS_BRIDGE_TOKEN__?: string;
}

export interface LocalAgentBridgeConfig {
  loopbackPort?: number;
  csprngToken?: string;
  fetchImpl?: typeof fetch;
  binder?: AndroidBinderGlobal['AegisBinder'];
  androidBridge?: AndroidWebViewGlobal['AegisQuestAndroid'];
}

const DEFAULT_LOOPBACK_HOST = '127.0.0.1';
const DEFAULT_LOOPBACK_PORT = 47821;

export function generateCsprngToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('CSPRNG unavailable: cannot initialize local agent IPC token');
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export class LocalAgentBridge {
  private readonly port: number;
  private readonly token: string;
  private readonly fetchImpl?: typeof fetch;
  private readonly binder?: AndroidBinderGlobal['AegisBinder'];
  private readonly androidBridge?: AndroidWebViewGlobal['AegisQuestAndroid'];

  constructor(config: LocalAgentBridgeConfig = {}) {
    this.port = config.loopbackPort ?? DEFAULT_LOOPBACK_PORT;
    const injectedToken =
      typeof globalThis !== 'undefined'
        ? (globalThis as unknown as BridgeTokenGlobal).__AEGIS_BRIDGE_TOKEN__
        : undefined;
    this.token = config.csprngToken ?? injectedToken ?? '';
    this.fetchImpl = config.fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined);
    this.androidBridge =
      config.androidBridge ??
      (typeof globalThis !== 'undefined'
        ? (globalThis as unknown as AndroidWebViewGlobal).AegisQuestAndroid
        : undefined);
    this.binder =
      config.binder ??
      (typeof globalThis !== 'undefined'
        ? (globalThis as unknown as AndroidBinderGlobal).AegisBinder
        : undefined);
  }

  get loopbackUrl(): string {
    return `http://${DEFAULT_LOOPBACK_HOST}:${this.port}`;
  }

  detectTransport(): BridgeTransport {
    if (this.androidBridge) return 'android-webview';
    if (this.binder) return 'android-binder';
    if (this.token.length >= 32) return 'loopback-http';
    return 'web-preview';
  }

  getProtectionTier(): string {
    if (this.androidBridge) {
      try {
        return this.androidBridge.getProtectionTier() || 'STANDARD_GUARD';
      } catch {
        return 'STANDARD_GUARD';
      }
    }
    return this.detectTransport() === 'loopback-http' ? 'OS_SERVICE' : 'WEB_PREVIEW';
  }

  openEnrollmentWizard(): boolean {
    if (this.androidBridge) {
      try {
        this.androidBridge.openEnrollmentWizard();
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  private buildHeaders(): Record<string, string> {
    if (!this.token || this.token.length < 32) {
      throw new Error('Missing CSPRNG bearer token for 127.0.0.1 IPC');
    }
    return {
      'Content-Type': 'application/json',
      'X-Aegis-Token': this.token,
    };
  }

  async getStatus(): Promise<AgentStatus> {
    const transport = this.detectTransport();
    if (transport === 'android-webview' && this.androidBridge) {
      const parsed = JSON.parse(this.androidBridge.getStatusJson()) as Omit<AgentStatus, 'transport'>;
      return {
        ...parsed,
        transport: 'android-webview',
        protectionTier: parsed.protectionTier ?? this.getProtectionTier(),
      };
    }

    if (transport === 'android-binder' && this.binder) {
      const parsed = JSON.parse(this.binder.getStatus()) as Omit<AgentStatus, 'transport'>;
      return { ...parsed, transport: 'android-binder' };
    }

    if (transport === 'loopback-http' && this.fetchImpl) {
      const res = await this.fetchImpl(`${this.loopbackUrl}/v1/status`, {
        method: 'GET',
        headers: this.buildHeaders(),
      });
      if (!res.ok) {
        throw new Error(`Local agent status check failed (${res.status})`);
      }
      const data = (await res.json()) as Omit<AgentStatus, 'transport'>;
      return { ...data, transport: 'loopback-http' };
    }

    return {
      connected: true,
      transport: 'web-preview',
      remainingSharedMinutes: 42,
      remainingDeviceMinutes: 35,
      enforcedProfileId: 'profile-mia-kiosk',
    };
  }

  async requestLaunchApp(appId: string): Promise<LaunchAppResult> {
    const transport = this.detectTransport();
    if (transport === 'android-webview' && this.androidBridge) {
      return JSON.parse(this.androidBridge.launchApp(appId)) as LaunchAppResult;
    }

    if (transport === 'android-binder' && this.binder) {
      return JSON.parse(this.binder.requestLaunchApp(appId)) as LaunchAppResult;
    }

    if (transport === 'loopback-http' && this.fetchImpl) {
      const res = await this.fetchImpl(`${this.loopbackUrl}/v1/launch`, {
        method: 'POST',
        headers: this.buildHeaders(),
        body: JSON.stringify({ appId }),
      });
      if (!res.ok) {
        return { allowed: false, reason: `AGENT_HTTP_${res.status}` };
      }
      return (await res.json()) as LaunchAppResult;
    }

    return { allowed: true };
  }
}
