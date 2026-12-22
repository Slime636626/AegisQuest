import { t, type Locale } from '@shared-core/i18n';

export type LockReasonKey = 'lockedBedtime' | 'lockedSchool' | 'lockedBudget';
export type QuestType = 'DAILY' | 'PHOTO_PROOF' | 'EDUCATION';
export type QuestStatus = 'available' | 'pending' | 'completed';

export interface ChildAppItem {
  id: string;
  name: string;
  category: string;
  locked: boolean;
  lockReason?: LockReasonKey;
}

export interface QuestItem {
  id: string;
  title: string;
  type: QuestType;
  rewardCoins: number;
  rewardXp: number;
  rewardMinutes: number;
  status: QuestStatus;
  photoAttached: boolean;
  photoPreviewUrl?: string;
  progressPercent: number;
}

export interface RewardItem {
  id: string;
  title: string;
  costCoins: number;
  kind: 'instant' | 'real_world';
  dailyCap: number;
  claimedToday: number;
  pendingApproval: boolean;
  bonusMinutes?: number;
}

export interface ChildLauncherState {
  locale: Locale;
  activeTab: 'apps' | 'quests' | 'shop';
  questFilter: 'ALL' | QuestType;
  heroName: string;
  level: number;
  xp: number;
  xpToNextLevel: number;
  streakDays: number;
  coins: number;
  sharedRemainingMinutes: number;
  sharedLimitMinutes: number;
  deviceRemainingMinutes: number;
  deviceLimitMinutes: number;
  apps: ChildAppItem[];
  quests: QuestItem[];
  rewards: RewardItem[];
  askModalOpen: boolean;
  askTargetApp: string;
  askMessage: string;
  askSentCount: number;
  agentTransport: string;
  toast: string | null;
}

export function xpPercent(state: Pick<ChildLauncherState, 'xp' | 'xpToNextLevel'>): number {
  if (state.xpToNextLevel <= 0) return 100;
  return Math.min(100, Math.round((state.xp / state.xpToNextLevel) * 100));
}

export function getLockMessage(locale: Locale, key?: LockReasonKey): string {
  if (!key) return '';
  return t(locale, `child.${key}`);
}

export function submitQuestProof(quests: QuestItem[], id: string): QuestItem[] {
  return quests.map((q) =>
    q.id === id ? { ...q, status: 'pending', photoAttached: true, progressPercent: 100 } : q,
  );
}

export function redeemReward(
  state: ChildLauncherState,
  rewardId: string,
): { ok: boolean; reason?: string; state: ChildLauncherState } {
  const target = state.rewards.find((r) => r.id === rewardId);
  if (!target) return { ok: false, reason: 'NOT_FOUND', state };
  if (target.claimedToday >= target.dailyCap) {
    return { ok: false, reason: 'DAILY_CAP_REACHED', state };
  }
  if (state.coins < target.costCoins) {
    return { ok: false, reason: 'NOT_ENOUGH_COINS', state };
  }

  const nextRewards = state.rewards.map((r) =>
    r.id === rewardId
      ? {
          ...r,
          claimedToday: r.claimedToday + 1,
          pendingApproval: r.kind === 'real_world',
        }
      : r,
  );

  const bonus = target.kind === 'instant' ? (target.bonusMinutes ?? 0) : 0;

  return {
    ok: true,
    state: {
      ...state,
      coins: state.coins - target.costCoins,
      sharedRemainingMinutes: state.sharedRemainingMinutes + bonus,
      deviceRemainingMinutes: state.deviceRemainingMinutes + bonus,
      rewards: nextRewards,
    },
  };
}
