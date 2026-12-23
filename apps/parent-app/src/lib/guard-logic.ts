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
  requiresPhotoProof?: boolean;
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
  lat?: number;
  lng?: number;
  zoneType?: 'HOME' | 'SCHOOL' | 'RESTRICTED';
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
        title: 'Android All-in-One APK (Standard Guard + Optional Fortress)',
        command: 'adb shell dpm set-device-owner app.aegisquest.dpc/.dpc.AegisQuestDeviceAdminReceiver',
        hint: 'One APK bundles Child Launcher + OS guard + VPN filter. Optional Fortress Mode (Device Owner) adds Safe Mode & Factory Reset protection.',
      };
    case 'windows':
      return {
        title: 'Windows All-in-One Installer (Child Launcher + LocalSystem Service)',
        command: 'irm https://guard.aegisquest.local/install.ps1 | iex; AegisAgent.exe --enroll AQ-8842',
        hint: 'Bundles visual Child Launcher on 127.0.0.1 + LocalSystem service + optional WFP Firewall anti-bypass.',
      };
    case 'linux':
      return {
        title: 'Linux All-in-One Installer (Child Launcher + systemd Daemon)',
        command: 'curl -fsSL https://guard.aegisquest.local/install.sh | sudo bash -s -- --code AQ-8842',
        hint: 'Bundles visual Child Launcher on 127.0.0.1 + systemd daemon + optional nftables UID enforcement.',
      };
    case 'apple':
      return {
        title: 'Apple All-in-One App + Supervised MDM (.mobileconfig)',
        command: 'https://guard.aegisquest.local/mdm/family-profile.mobileconfig',
        hint: 'One SwiftUI app bundles Child Launcher + status view. Optional Supervised MDM enforces DoH & Content Filter on iPadOS / iOS.',
      };
    case 'smart-tv':
      return {
        title: 'Smart TV / Console DNS Shield',
        command: 'Primary DNS: 192.168.1.53 (AegisQuest DoT: dot.aegisquest.local)',
        hint: 'Point TV network settings to your local AegisQuest DNS responder.',
      };
  }
}
