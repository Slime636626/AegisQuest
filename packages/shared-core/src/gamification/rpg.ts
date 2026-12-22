export interface ChildRpgProfile {
  childId: string;
  xp: number;
  level: number;
  coins: number;
  streakDays: number;
  lastQuestDate: string | null;
  badges: string[];
}

export interface QuestRewardInput {
  xpDelta: number;
  coinsDelta: number;
  completedAtIso: string;
}

export interface QuestRewardResult {
  profile: ChildRpgProfile;
  leveledUp: boolean;
  newBadges: string[];
}

export type ShopItemKind = 'SYSTEM_BONUS_MINUTES' | 'SYSTEM_BEDTIME_EXTENSION' | 'REAL_WORLD';

export interface ShopItem {
  id: string;
  title: string;
  kind: ShopItemKind;
  costCoins: number;
  dailyCapPerChild: number;
  minutesDelta?: number;
}

export interface RedeemShopInput {
  coins: number;
  redeemedTodayCount: number;
  item: ShopItem;
}

export interface RedeemShopResult {
  ok: boolean;
  status?: 'APPLIED' | 'PENDING_PARENT';
  reason?: 'INSUFFICIENT_COINS' | 'DAILY_CAP_REACHED';
  remainingCoins: number;
}

export function xpForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return Math.round(100 * Math.pow(safeLevel, 1.5));
}

export function updateDailyStreak(
  lastQuestDate: string | null,
  currentStreakDays: number,
  completedAtIso: string,
): { streakDays: number; questDate: string } {
  const questDate = completedAtIso.slice(0, 10);
  if (!lastQuestDate) {
    return { streakDays: 1, questDate };
  }
  if (lastQuestDate === questDate) {
    return { streakDays: Math.max(1, currentStreakDays), questDate };
  }
  const prevMs = Date.parse(`${lastQuestDate}T00:00:00Z`);
  const currMs = Date.parse(`${questDate}T00:00:00Z`);
  const diffDays = Math.round((currMs - prevMs) / 86_400_000);
  if (diffDays === 1) {
    return { streakDays: currentStreakDays + 1, questDate };
  }
  if (diffDays > 1) {
    return { streakDays: 1, questDate };
  }
  return { streakDays: Math.max(1, currentStreakDays), questDate: lastQuestDate };
}

export function evaluateBadges(profile: ChildRpgProfile): string[] {
  const earned = new Set(profile.badges);
  if (profile.streakDays >= 3) earned.add('STREAK_3');
  if (profile.streakDays >= 7) earned.add('STREAK_7');
  if (profile.streakDays >= 30) earned.add('STREAK_30');
  if (profile.level >= 2) earned.add('LEVEL_2_EXPLORER');
  if (profile.level >= 5) earned.add('LEVEL_5_GUARDIAN');
  if (profile.level >= 10) earned.add('LEVEL_10_CHAMPION');
  if (profile.coins >= 100) earned.add('GOLD_SAVER');
  return [...earned];
}

export function applyQuestReward(
  profile: ChildRpgProfile,
  reward: QuestRewardInput,
): QuestRewardResult {
  const totalXp = Math.max(0, profile.xp + Math.max(0, reward.xpDelta));
  const totalCoins = Math.max(0, profile.coins + Math.max(0, reward.coinsDelta));

  let nextLevel = Math.max(1, profile.level);
  while (totalXp >= xpForLevel(nextLevel)) {
    nextLevel += 1;
  }

  const streak = updateDailyStreak(profile.lastQuestDate, profile.streakDays, reward.completedAtIso);

  const interim: ChildRpgProfile = {
    ...profile,
    xp: totalXp,
    level: nextLevel,
    coins: totalCoins,
    streakDays: streak.streakDays,
    lastQuestDate: streak.questDate,
  };

  const allBadges = evaluateBadges(interim);
  const newBadges = allBadges.filter((b) => !profile.badges.includes(b));

  return {
    profile: { ...interim, badges: allBadges },
    leveledUp: nextLevel > profile.level,
    newBadges,
  };
}

export function redeemShopItem(input: RedeemShopInput): RedeemShopResult {
  const { coins, redeemedTodayCount, item } = input;
  if (redeemedTodayCount >= item.dailyCapPerChild) {
    return { ok: false, reason: 'DAILY_CAP_REACHED', remainingCoins: coins };
  }
  if (coins < item.costCoins) {
    return { ok: false, reason: 'INSUFFICIENT_COINS', remainingCoins: coins };
  }
  const status = item.kind === 'REAL_WORLD' ? 'PENDING_PARENT' : 'APPLIED';
  return {
    ok: true,
    status,
    remainingCoins: coins - item.costCoins,
  };
}
