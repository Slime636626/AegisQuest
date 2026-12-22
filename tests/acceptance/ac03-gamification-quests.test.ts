import { describe, it, expect } from 'vitest';
import {
  xpForLevel,
  applyQuestReward,
  redeemShopItem,
  type ChildRpgProfile,
  type ShopItem,
} from '@aegisquest/shared-core';

describe('AC-03: RPG Gamification, Quest Rewards & Reward Shop', () => {
  it('computes progressive XP curve and levels up child on quest reward', () => {
    expect(xpForLevel(1)).toBe(100);
    expect(xpForLevel(2)).toBe(Math.round(100 * Math.pow(2, 1.5)));

    const profile: ChildRpgProfile = {
      childId: 'child-alex',
      xp: 80,
      level: 1,
      coins: 50,
      streakDays: 3,
      lastQuestDate: '2026-12-21',
      badges: [],
    };

    const updated = applyQuestReward(profile, {
      xpDelta: 60,
      coinsDelta: 50,
      completedAtIso: '2026-12-22T15:00:00Z',
    });

    expect(updated.profile.level).toBe(2);
    expect(updated.profile.coins).toBe(100);
    expect(updated.profile.streakDays).toBe(4);
    expect(updated.leveledUp).toBe(true);
  });

  it('auto-redeems system reward up to daily cap and holds real-world reward for parent approval', () => {
    const bonusMinutes: ShopItem = {
      id: 'item-bonus-15',
      title: '+15 min Zábava',
      kind: 'SYSTEM_BONUS_MINUTES',
      costCoins: 40,
      dailyCapPerChild: 2,
      minutesDelta: 15,
    };

    const iceCream: ShopItem = {
      id: 'item-ice-cream',
      title: 'Zmrzlina',
      kind: 'REAL_WORLD',
      costCoins: 60,
      dailyCapPerChild: 1,
    };

    // First redemption succeeds immediately
    const r1 = redeemShopItem({ coins: 150, redeemedTodayCount: 0, item: bonusMinutes });
    expect(r1.ok).toBe(true);
    expect(r1.status).toBe('APPLIED');
    expect(r1.remainingCoins).toBe(110);

    // Exceeding daily cap is rejected
    const rCap = redeemShopItem({ coins: 110, redeemedTodayCount: 2, item: bonusMinutes });
    expect(rCap.ok).toBe(false);
    expect(rCap.reason).toBe('DAILY_CAP_REACHED');

    // Real-world reward requires parent approval
    const rReal = redeemShopItem({ coins: 110, redeemedTodayCount: 0, item: iceCream });
    expect(rReal.ok).toBe(true);
    expect(rReal.status).toBe('PENDING_PARENT');
    expect(rReal.remainingCoins).toBe(50);
  });

  it('handles backend 2-parent concurrent Approve race atomically (exactly one 200 and one 409)', async () => {
    const { buildServer } = await import('@aegisquest/backend');
    const pushEvents: unknown[] = [];
    const app = await buildServer({
      useInMemoryDb: true,
      pushProvider: {
        async sendPush(payload) {
          pushEvents.push(payload);
        },
      },
    });
    await app.ready();

    try {
      // Seed family + 2 co-parents + child + quest
      const setup = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: { familyName: 'Novákovci', email: 'parent1@aegisquest.local', password: 'Password123!' },
      });
      expect(setup.statusCode).toBe(201);
      const { token: parent1Token, familyId } = setup.json();

      const p2 = await app.inject({
        method: 'POST',
        url: '/api/families/co-parent',
        headers: { authorization: `Bearer ${parent1Token}` },
        payload: { email: 'parent2@aegisquest.local', password: 'Password123!' },
      });
      expect(p2.statusCode).toBe(201);
      const { token: parent2Token } = p2.json();

      const childRes = await app.inject({
        method: 'POST',
        url: '/api/families/children',
        headers: { authorization: `Bearer ${parent1Token}` },
        payload: { name: 'Alex', age: 10 },
      });
      expect(childRes.statusCode).toBe(201);
      const { childId, childToken } = childRes.json();

      const questRes = await app.inject({
        method: 'POST',
        url: '/api/quests',
        headers: { authorization: `Bearer ${parent1Token}` },
        payload: { childId, title: 'Upratať izbu', type: 'CHORE', xpReward: 50, coinsReward: 40 },
      });
      expect(questRes.statusCode).toBe(201);
      const { questId } = questRes.json();

      const subRes = await app.inject({
        method: 'POST',
        url: `/api/quests/${questId}/submit`,
        headers: { authorization: `Bearer ${childToken}` },
        payload: { note: 'Hotovo!', proofBase64: Buffer.from('fake-jpeg-data').toString('base64'), proofMime: 'image/jpeg' },
      });
      expect(subRes.statusCode).toBe(201);
      const { submissionId } = subRes.json();
      expect(pushEvents.length).toBeGreaterThanOrEqual(1);

      // Simultaneous approve by both parents -> one 200, one 409
      const [res1, res2] = await Promise.all([
        app.inject({
          method: 'POST',
          url: `/api/quests/${questId}/submissions/${submissionId}/review`,
          headers: { authorization: `Bearer ${parent1Token}` },
          payload: { decision: 'APPROVE', comment: 'Super!' },
        }),
        app.inject({
          method: 'POST',
          url: `/api/quests/${questId}/submissions/${submissionId}/review`,
          headers: { authorization: `Bearer ${parent2Token}` },
          payload: { decision: 'APPROVE', comment: 'Skvelé!' },
        }),
      ]);

      const statuses = [res1.statusCode, res2.statusCode].sort();
      expect(statuses).toEqual([200, 409]);

      // Verify coins credited exactly ONCE
      const profileRes = await app.inject({
        method: 'GET',
        url: `/api/families/children/${childId}`,
        headers: { authorization: `Bearer ${parent1Token}` },
      });
      expect(profileRes.statusCode).toBe(200);
      expect(profileRes.json().coins).toBe(40);
      expect(familyId).toBeTruthy();
    } finally {
      await app.close();
    }
  });
});
