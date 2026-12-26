import type { GuardState } from '../lib/guard-logic';

/**
 * Clean production initial state — zero mock or example families.
 * Families, children, devices, quests, proofs, and zones are loaded live
 * after parent authentication.
 */
export function createEmptyGuardState(): GuardState {
  return {
    locale: 'sk',
    activeTab: 'overview',
    children: [],
    questProofs: [],
    askRequests: [],
    rules: [],
    networkPolicy: {
      browserMode: 'BLOCKLIST_PLUS_SERVICES',
      blockedServices: [],
      blockedDomains: [],
      allowlistDomains: [],
      blockDoh: true,
      blockQuic: true,
    },
    installedApps: [],
    appLimits: [],
    domainTestInput: '',
    domainTestResult: null,
    zones: [],
    enrollmentPlatform: 'android',
    selectedDeviceForBreakGlass: '',
    breakGlassToken: null,
    tamperLog: [],
    gdprModalOpen: false,
    gdprEraseCompleted: false,
    toast: null,
  };
}
