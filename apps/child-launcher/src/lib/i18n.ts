export { t, sk, en } from '@shared-core/i18n';
export type { Locale } from '@shared-core/i18n';

import type { Locale } from '@shared-core/i18n';

export const LAUNCHER_LABELS: Record<Locale, Record<string, string>> = {
  sk: {
    apps: 'Moje aplikácie',
    sharedLeft: 'Zdieľaný čas',
    deviceLeft: 'Čas zariadenia',
    launch: 'Spustiť',
    askParent: 'Opýtať sa rodiča',
    askTitle: 'Požiadať rodiča o čas',
    askPlaceholder: 'Napíš krátky dôvod...',
    sendRequest: 'Odoslať žiadosť',
    photoAttached: 'Fotka priložená',
    attachPhoto: 'Priložiť fotku',
    pendingApproval: 'Čaká na rodiča',
    redeem: 'Vyzdvihnúť',
    redeemed: 'Aktivované!',
    dailyCapReached: 'Denný limit vyčerpaný',
    instantReward: 'Okamžitá odmena',
    realWorldReward: 'Odmena s potvrdením',
    allQuests: 'Všetky',
  },
  en: {
    apps: 'My Apps',
    sharedLeft: 'Shared time',
    deviceLeft: 'Device time',
    launch: 'Launch',
    askParent: 'Ask Parent',
    askTitle: 'Request More Time',
    askPlaceholder: 'Write a quick reason...',
    sendRequest: 'Send Request',
    photoAttached: 'Photo attached',
    attachPhoto: 'Attach photo',
    pendingApproval: 'Waiting for parent',
    redeem: 'Redeem',
    redeemed: 'Claimed!',
    dailyCapReached: 'Daily cap reached',
    instantReward: 'Instant reward',
    realWorldReward: 'Parent approval reward',
    allQuests: 'All',
  },
};

export function ll(locale: Locale, key: string): string {
  return LAUNCHER_LABELS[locale][key] ?? key;
}
