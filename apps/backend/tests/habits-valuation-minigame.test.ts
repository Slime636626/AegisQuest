import { describe, it, expect } from 'vitest';
import {
  buildServer,
  computeAvatarBonusMultipliers,
  COSMETIC_CATALOG,
} from '../src/index.js';

describe('Habit vs Goal Valuation, Deep Tracking, Cosmetic Perks & Mini-Game', () => {
  it('computes RPG cosmetic perk multipliers accurately', () => {
    for (const item of COSMETIC_CATALOG) {
      expect(item.perkLabelSk.length).toBeGreaterThan(0);
    }
    expect(computeAvatarBonusMultipliers(undefined)).toEqual({ coinMultiplier: 1, xpMultiplier: 1 });
    expect(
      computeAvatarBonusMultipliers({
        baseClass: 'MAGE',
        equippedHat: 'hat_crown', // +15% coins
        equippedOutfit: 'outfit_star', // +20% XP
        equippedPet: 'pet_dragon', // +20% coins, +10% XP
        equippedAura: 'aura_gold', // +20% coins
        ownedCosmeticIds: ['hat_crown', 'outfit_star', 'pet_dragon', 'aura_gold'],
      }),
    ).toEqual({
      coinMultiplier: 1.55,
      xpMultiplier: 1.3,
    });
  });

  it('requires parent valuation for child-created habits/goals and supports TRACKING_ONLY vs VALUED_WITH_COINS', async () => {
    const app = await buildServer({ useInMemoryDb: true });
    await app.ready();

    try {
      const reg = (
        await app.inject({
          method: 'POST',
          url: '/api/auth/register',
          payload: { familyName: 'ValFam', email: 'mom@val.local', password: 'Password123!' },
        })
      ).json();
      const child = (
        await app.inject({
          method: 'POST',
          url: '/api/families/children',
          headers: { authorization: `Bearer ${reg.token}` },
          payload: { name: 'Tomas', age: 10 },
        })
      ).json();

      // Child tries to self-assign 999 coins -> forced to 0 & PENDING_PARENT_VALUATION
      const childHabit = (
        await app.inject({
          method: 'POST',
          url: '/api/habits',
          headers: { authorization: `Bearer ${child.childToken}` },
          payload: {
            title: 'Vypiť vodu',
            kind: 'HABIT',
            trackingMode: 'COUNTER',
            targetCount: 4,
            unitLabel: 'poháre',
            rewardCoins: 999,
            rewardXp: 20,
          },
        })
      ).json().habit;
      expect(childHabit.createdBy).toBe('CHILD');
      expect(childHabit.rewardCoins).toBe(0);
      expect(childHabit.valuationStatus).toBe('PENDING_PARENT_VALUATION');
      expect(childHabit.trackingMode).toBe('COUNTER');

      // Child cannot valuate own habit
      const childVal = await app.inject({
        method: 'POST',
        url: `/api/habits/${childHabit.habitId}/valuate`,
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: { rewardCoins: 50 },
      });
      expect(childVal.statusCode).toBe(403);

      // Progress 2/4 -> not completed yet
      const p1 = (
        await app.inject({
          method: 'POST',
          url: `/api/habits/${childHabit.habitId}/progress`,
          headers: { authorization: `Bearer ${child.childToken}` },
          payload: { delta: 2, date: '2026-12-26' },
        })
      ).json();
      expect(p1.targetMet).toBe(false);
      expect(p1.completedNow).toBe(false);
      expect(p1.habit.progressToday).toBe(2);

      // Progress +2 -> 4/4 completed, STILL 0 coins because PENDING_PARENT_VALUATION!
      const p2 = (
        await app.inject({
          method: 'POST',
          url: `/api/habits/${childHabit.habitId}/progress`,
          headers: { authorization: `Bearer ${child.childToken}` },
          payload: { delta: 2, date: '2026-12-26' },
        })
      ).json();
      expect(p2.targetMet).toBe(true);
      expect(p2.completedNow).toBe(true);
      expect(p2.coinsAwarded).toBe(0);
      expect(p2.xpAwarded).toBe(20);
      expect(p2.child.heroEnergy).toBe(3);

      // Parent valuates with coins
      const valRes = await app.inject({
        method: 'POST',
        url: `/api/habits/${childHabit.habitId}/valuate`,
        headers: { authorization: `Bearer ${reg.token}` },
        payload: { rewardCoins: 25, weightTier: 'MEDIUM', parentNote: 'Skvelý návyk!' },
      });
      expect(valRes.statusCode).toBe(200);
      expect(valRes.json().habit.valuationStatus).toBe('VALUED_WITH_COINS');
      expect(valRes.json().habit.rewardCoins).toBe(25);
      expect(valRes.json().habit.weightTier).toBe('MEDIUM');

      // Goal with milestones
      const goal = (
        await app.inject({
          method: 'POST',
          url: '/api/habits',
          headers: { authorization: `Bearer ${reg.token}` },
          payload: {
            childId: child.childId,
            title: 'Prečítať knihu',
            kind: 'GOAL',
            rewardCoins: 40,
            rewardXp: 50,
            milestones: [
              { id: 'm1', title: 'Kapitola 1', done: false },
              { id: 'm2', title: 'Kapitola 2', done: false },
            ],
          },
        })
      ).json().habit;
      expect(goal.valuationStatus).toBe('VALUED_WITH_COINS');

      await app.inject({
        method: 'POST',
        url: `/api/habits/${goal.habitId}/progress`,
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: { milestoneId: 'm1', date: '2026-12-26' },
      });
      const doneGoal = (
        await app.inject({
          method: 'POST',
          url: `/api/habits/${goal.habitId}/progress`,
          headers: { authorization: `Bearer ${child.childToken}` },
          payload: { milestoneId: 'm2', date: '2026-12-26' },
        })
      ).json();
      expect(doneGoal.completedNow).toBe(true);
      expect(doneGoal.coinsAwarded).toBe(40);

      // TRACKING_ONLY valuation
      const trackOnly = await app.inject({
        method: 'POST',
        url: `/api/habits/${goal.habitId}/valuate`,
        headers: { authorization: `Bearer ${reg.token}` },
        payload: { trackingOnly: true, rewardCoins: 100 },
      });
      expect(trackOnly.statusCode).toBe(200);
      expect(trackOnly.json().habit.valuationStatus).toBe('TRACKING_ONLY');
      expect(trackOnly.json().habit.rewardCoins).toBe(0);
    } finally {
      await app.close();
    }
  });

  it('enforces mini-game energy, daily cap (5/day), and cosmetic perk multipliers', async () => {
    const app = await buildServer({ useInMemoryDb: true });
    await app.ready();

    try {
      const reg = (
        await app.inject({
          method: 'POST',
          url: '/api/auth/register',
          payload: { familyName: 'GameFam', email: 'dad@game.local', password: 'Password123!' },
        })
      ).json();
      const child = (
        await app.inject({
          method: 'POST',
          url: '/api/families/children',
          headers: { authorization: `Bearer ${reg.token}` },
          payload: { name: 'Hana', age: 8 },
        })
      ).json();

      // Equip crown (+15% coins) + star suit (+20% XP)
      const cRec = app.aegisCtx.store.children.get(child.childId)!;
      cRec.heroEnergy = 2;
      cRec.avatar = {
        baseClass: 'ASTRONAUT',
        equippedHat: 'hat_crown',
        equippedOutfit: 'outfit_star',
        equippedPet: null,
        equippedAura: null,
        ownedCosmeticIds: ['hat_crown', 'outfit_star'],
      };

      const g1 = (
        await app.inject({
          method: 'POST',
          url: `/api/children/${child.childId}/minigame/complete`,
          headers: { authorization: `Bearer ${child.childToken}` },
          payload: { gameMode: 'QUIZ', score: 100 },
        })
      ).json();
      expect(g1.ok).toBe(true);
      expect(g1.multipliers).toEqual({ coinMultiplier: 1.15, xpMultiplier: 1.2 });
      expect(g1.heroEnergy).toBe(1);
      expect(g1.miniGamePlaysToday).toBe(1);
      expect(g1.xpAwarded).toBe(48); // round((10 + 30) * 1.2)
      expect(g1.coinsAwarded).toBe(0); // Parent coins strictly parent-granted!
      expect(g1.gemsAwarded).toBe(32); // round((8 + 20) * 1.15)
      expect(g1.cosmeticGems).toBe(82); // 50 starter + 32 earned

      await app.inject({
        method: 'POST',
        url: `/api/children/${child.childId}/minigame/complete`,
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: { gameMode: 'STAR_CATCH', score: 80 },
      });

      // Energy now 0 -> 400 INSUFFICIENT_ENERGY
      const noEnergy = await app.inject({
        method: 'POST',
        url: `/api/children/${child.childId}/minigame/complete`,
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: { gameMode: 'QUIZ', score: 50 },
      });
      expect(noEnergy.statusCode).toBe(400);
      expect(noEnergy.json().error).toBe('INSUFFICIENT_ENERGY');

      // Daily cap reached (5/day)
      cRec.heroEnergy = 5;
      cRec.miniGamePlaysToday = 5;
      cRec.lastMiniGameDate = new Date().toISOString().slice(0, 10);
      const capped = await app.inject({
        method: 'POST',
        url: `/api/children/${child.childId}/minigame/complete`,
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: { gameMode: 'QUIZ', score: 50 },
      });
      expect(capped.statusCode).toBe(400);
      expect(capped.json().error).toBe('DAILY_MINIGAME_CAP_REACHED');
    } finally {
      await app.close();
    }
  });
});
