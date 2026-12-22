import type { NetworkFilterPolicy } from '@aegisquest/shared-core';

export interface BoundDevice {
  mac: string;
  ip: string;
  deviceId: string;
  label: string;
  deviceType: 'smart-tv' | 'console' | 'other';
  policy?: NetworkFilterPolicy;
}

export interface ManualTvSession {
  mac: string;
  deviceId: string;
  startedAtNs: bigint;
  durationNs: bigint;
  remainingSeconds(): number;
  isExpired(): boolean;
}

function normalizeMac(mac: string): string {
  return mac.trim().toLowerCase().replace(/-/g, ':');
}

export class DeviceBindingRegistry {
  private readonly byMac = new Map<string, BoundDevice>();
  private readonly macByIp = new Map<string, string>();
  private readonly sessions = new Map<string, { session: ManualTvSession; timer: ReturnType<typeof setTimeout> }>();
  private readonly nowNs: () => bigint;

  constructor(nowNs: () => bigint = () => process.hrtime.bigint()) {
    this.nowNs = nowNs;
  }

  bindDevice(device: BoundDevice): BoundDevice {
    const mac = normalizeMac(device.mac);
    const normalized: BoundDevice = { ...device, mac };
    const prev = this.byMac.get(mac);
    if (prev && prev.ip !== normalized.ip) {
      this.macByIp.delete(prev.ip);
    }
    this.byMac.set(mac, normalized);
    this.macByIp.set(normalized.ip, mac);
    return normalized;
  }

  unbindDevice(macInput: string): boolean {
    const mac = normalizeMac(macInput);
    const existing = this.byMac.get(mac);
    if (!existing) return false;
    this.stopManualSession(mac);
    this.macByIp.delete(existing.ip);
    this.byMac.delete(mac);
    return true;
  }

  getByMac(macInput: string): BoundDevice | undefined {
    return this.byMac.get(normalizeMac(macInput));
  }

  getByIp(ip: string): BoundDevice | undefined {
    const mac = this.macByIp.get(ip);
    return mac ? this.byMac.get(mac) : undefined;
  }

  listDevices(): BoundDevice[] {
    return Array.from(this.byMac.values());
  }

  startManualSession(
    macInput: string,
    durationSeconds: number,
    onExpire?: (device: BoundDevice) => void,
  ): ManualTvSession {
    const mac = normalizeMac(macInput);
    const device = this.byMac.get(mac);
    if (!device) {
      throw new Error(`Device with MAC ${mac} is not bound`);
    }
    if (durationSeconds <= 0) {
      throw new Error('Manual session duration must be positive');
    }

    this.stopManualSession(mac);

    const startedAtNs = this.nowNs();
    const durationNs = BigInt(Math.round(durationSeconds * 1_000_000_000));
    const session: ManualTvSession = {
      mac,
      deviceId: device.deviceId,
      startedAtNs,
      durationNs,
      remainingSeconds: () => {
        const elapsed = this.nowNs() - startedAtNs;
        const left = durationNs - elapsed;
        return left > 0n ? Number(left) / 1_000_000_000 : 0;
      },
      isExpired: () => this.nowNs() - startedAtNs >= durationNs,
    };

    const timer = setTimeout(() => {
      this.sessions.delete(mac);
      onExpire?.(device);
    }, Math.ceil(durationSeconds * 1000));
    timer.unref?.();

    this.sessions.set(mac, { session, timer });
    return session;
  }

  stopManualSession(macInput: string): boolean {
    const mac = normalizeMac(macInput);
    const entry = this.sessions.get(mac);
    if (!entry) return false;
    clearTimeout(entry.timer);
    this.sessions.delete(mac);
    return true;
  }

  getActiveSession(macInput: string): ManualTvSession | undefined {
    const mac = normalizeMac(macInput);
    const entry = this.sessions.get(mac);
    if (!entry) return undefined;
    if (entry.session.isExpired()) {
      clearTimeout(entry.timer);
      this.sessions.delete(mac);
      return undefined;
    }
    return entry.session;
  }

  clearAll(): void {
    for (const entry of this.sessions.values()) {
      clearTimeout(entry.timer);
    }
    this.sessions.clear();
    this.byMac.clear();
    this.macByIp.clear();
  }
}
