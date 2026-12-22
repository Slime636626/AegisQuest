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

export interface ChildProfile {
  id: string;
  name: string;
  age: number;
  zone: string;
  sharedPool: PoolUsage;
  devices: DeviceInfo[];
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
  activeChildren: string[];
}

export interface GuardState {
  locale: Locale;
  activeTab: 'overview' | 'inbox' | 'rules' | 'location' | 'devices';
  children: ChildProfile[];
  questProofs: QuestProofItem[];
  askRequests: AskParentItem[];
  rules: RuleGate[];
  networkPolicy: NetworkFilterPolicy;
  domainTestInput: string;
  domainTestResult: DomainMatchResult | null;
  zones: GeofenceZone[];
  enrollmentPlatform: 'android' | 'windows' | 'linux' | 'apple' | 'smart-tv';
  selectedDeviceForBreakGlass: string;
  breakGlassToken: string | null;
  tamperLog: TamperEvent[];
  gdprModalOpen: boolean;
  gdprEraseCompleted: boolean;
  toast: string | null;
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

export function getEnrollmentCommand(
  platform: GuardState['enrollmentPlatform'],
): { title: string; command: string; hint: string } {
  switch (platform) {
    case 'android':
      return {
        title: 'Android Device Owner (QR / ADB)',
        command: 'adb shell dpm set-device-owner com.aegisquest.agent/.AdminReceiver',
        hint: 'Scan the provisioning QR during factory setup or run ADB over USB.',
      };
    case 'windows':
      return {
        title: 'Windows Service Agent (PowerShell)',
        command: 'irm https://guard.aegisquest.local/install.ps1 | iex; AegisAgent.exe --enroll AQ-8842',
        hint: 'Installs protected service + loopback 127.0.0.1 IPC bridge with CSPRNG token.',
      };
    case 'linux':
      return {
        title: 'Linux Daemon (systemd)',
        command: 'curl -fsSL https://guard.aegisquest.local/install.sh | sudo bash -s -- --code AQ-8842',
        hint: 'Configures cgroup/nftables enforcement and systemd watchdog.',
      };
    case 'apple':
      return {
        title: 'Apple Supervised MDM (.mobileconfig)',
        command: 'https://guard.aegisquest.local/mdm/family-profile.mobileconfig',
        hint: 'Install supervised DoH + Content Filter profile on iPadOS / iOS.',
      };
    case 'smart-tv':
      return {
        title: 'Smart TV / Console DNS Shield',
        command: 'Primary DNS: 192.168.1.53 (AegisQuest DoT: dot.aegisquest.local)',
        hint: 'Point TV network settings to your local AegisQuest DNS responder.',
      };
  }
}
