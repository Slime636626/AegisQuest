import { describe, it, expect } from 'vitest';
import {
  buildServer,
  COSMETIC_CATALOG,
  resolveEffectiveAppCap,
  validateChildSelfLimit,
} from '../src/index.js';

describe('Habitica Cosmetics, Strict Child Self-Limits, Habits & Parent Messages', () => {
  it('enforces strict child self-limit invariants (pure functions)', () => {
    // Parent blocked -> child can NEVER unblock
    expect(resolveEffectiveAppCap(true, 60, 120)).toEqual({ blocked: true, effectiveCapMinutes: 0 });
    expect(resolveEffectiveAppCap(false, 0, 30)).toEqual({ blocked: true, effectiveCapMinutes: 0 });
    expect(validateChildSelfLimit(true, 60, 15)).toEqual({ ok: false, error: 'APP_BLOCKED_BY_PARENT' });
    expect(validateChildSelfLimit(false, 0, 15)).toEqual({ ok: false, error: 'APP_BLOCKED_BY_PARENT' });

    // Parent has 60m cap -> child cannot exceed 60m
    expect(validateChildSelfLimit(false, 60, 90)).toEqual({ ok: false, error: 'CANNOT_EXCEED_PARENT_LIMIT' });
    expect(validateChildSelfLimit(false, 60, 30)).toEqual({ ok: true, value: 30 });
    expect(resolveEffectiveAppCap(false, 60, 30)).toEqual({ blocked: false, effectiveCapMinutes: 30 });
    expect(resolveEffectiveAppCap(false, 60, 90)).toEqual({ blocked: false, effectiveCapMinutes: 60 });

    // Parent unlimited (-1) -> child can set voluntary cap >= 5 or null
    expect(validateChildSelfLimit(false, -1, 45)).toEqual({ ok: true, value: 45 });
    expect(validateChildSelfLimit(false, -1, null)).toEqual({ ok: true, value: null });
    expect(validateChildSelfLimit(false, -1, 2)).toEqual({ ok: false, error: 'INVALID_SELF_LIMIT' });
    expect(resolveEffectiveAppCap(false, -1, 45)).toEqual({ blocked: false, effectiveCapMinutes: 45 });
  });

  it('supports cosmetics catalog, atomic buy, equip (owned only), and coin validation', async () => {
    expect(COSMETIC_CATALOG).toHaveLength(14);
    expect(COSMETIC_CATALOG.filter((i) => i.costCoins === 0).map((i) => i.id)).toEqual(
      expect.arrayContaining(['outfit_explorer', 'pet_fox']),
    );

    const app = await buildServer({ useInMemoryDb: true });
    await app.ready();

    try {
      const reg = (
        await app.inject({
          method: 'POST',
          url: '/api/auth/register',
          payload: { familyName: 'HeroFam', email: 'hero@test.local', password: 'Password123!' },
        })
      ).json();
      const child = (
        await app.inject({
          method: 'POST',
          url: '/api/families/children',
          headers: { authorization: `Bearer ${reg.token}` },
          payload: { name: 'Leo', age: 9 },
        })
      ).json();

      // Catalog endpoint
      const cat = (
        await app.inject({
          method: 'GET',
          url: '/api/cosmetics/catalog',
          headers: { authorization: `Bearer ${child.childToken}` },
        })
      ).json();
      expect(cat.items).toHaveLength(14);

      // Cannot equip unowned item
      const unownedEquip = await app.inject({
        method: 'POST',
        url: `/api/children/${child.childId}/cosmetics/equip`,
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: { equippedHat: 'hat_crown' },
      });
      expect(unownedEquip.statusCode).toBe(403);
      expect(unownedEquip.json().error).toBe('COSMETIC_NOT_OWNED');

      // Insufficient cosmeticGems (starter is 50, hat_crown costs 120)
      const tooPoor = await app.inject({
        method: 'POST',
        url: `/api/children/${child.childId}/cosmetics/buy`,
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: { itemId: 'hat_crown' },
      });
      expect(tooPoor.statusCode).toBe(400);
      expect(tooPoor.json().error).toBe('INSUFFICIENT_GEMS');

      // Credit cosmeticGems and buy + equip (parent coins remain untouched at 0!)
      app.aegisCtx.store.children.get(child.childId)!.cosmeticGems = 200;
      const buy = await app.inject({
        method: 'POST',
        url: `/api/children/${child.childId}/cosmetics/buy`,
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: { itemId: 'hat_crown' },
      });
      expect(buy.statusCode).toBe(200);
      expect(buy.json().cosmeticGems).toBe(80);
      expect(buy.json().coins).toBe(0);
      expect(buy.json().avatar.ownedCosmeticIds).toContain('hat_crown');

      const equip = await app.inject({
        method: 'POST',
        url: `/api/children/${child.childId}/cosmetics/equip`,
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: { baseClass: 'KNIGHT', equippedHat: 'hat_crown', equippedPet: 'pet_fox' },
      });
      expect(equip.statusCode).toBe(200);
      expect(equip.json().avatar.baseClass).toBe('KNIGHT');
      expect(equip.json().avatar.equippedHat).toBe('hat_crown');
    } finally {
      await app.close();
    }
  });

  it('supports child self-limits HTTP enforcement, habits (idempotent check-in + parent lock), and parent messages', async () => {
    const app = await buildServer({ useInMemoryDb: true });
    await app.ready();

    try {
      const reg = (
        await app.inject({
          method: 'POST',
          url: '/api/auth/register',
          payload: { familyName: 'HabitFam', email: 'mom@habit.local', password: 'Password123!' },
        })
      ).json();
      const child = (
        await app.inject({
          method: 'POST',
          url: '/api/families/children',
          headers: { authorization: `Bearer ${reg.token}` },
          payload: { name: 'Mia', age: 11 },
        })
      ).json();

      // Parent blocks TikTok and caps Roblox at 60m
      await app.inject({
        method: 'POST',
        url: '/api/rules/apps',
        headers: { authorization: `Bearer ${reg.token}` },
        payload: {
          appLimits: [
            { packageName: 'com.zhiliaoapp.musically', label: 'TikTok', blocked: true, dailyLimitMinutes: 0 },
            { packageName: 'com.roblox.client', label: 'Roblox', blocked: false, dailyLimitMinutes: 60 },
          ],
        },
      });

      // Child tries to set limit on blocked app -> 400 APP_BLOCKED_BY_PARENT
      const blockedSelf = await app.inject({
        method: 'POST',
        url: `/api/children/${child.childId}/self-limits`,
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: { packageName: 'com.zhiliaoapp.musically', childSelfCapMinutes: 15 },
      });
      expect(blockedSelf.statusCode).toBe(400);
      expect(blockedSelf.json().error).toBe('APP_BLOCKED_BY_PARENT');

      // Child tries to exceed parent limit on Roblox -> 400 CANNOT_EXCEED_PARENT_LIMIT
      const exceedSelf = await app.inject({
        method: 'POST',
        url: `/api/children/${child.childId}/self-limits`,
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: { packageName: 'com.roblox.client', childSelfCapMinutes: 90 },
      });
      expect(exceedSelf.statusCode).toBe(400);
      expect(exceedSelf.json().error).toBe('CANNOT_EXCEED_PARENT_LIMIT');

      // Child sets stricter voluntary limit (30m < 60m) -> 200
      const stricterSelf = await app.inject({
        method: 'POST',
        url: `/api/children/${child.childId}/self-limits`,
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: { packageName: 'com.roblox.client', childSelfCapMinutes: 30, dailyLimitMinutes: 90 },
      });
      expect(stricterSelf.statusCode).toBe(200);
      expect(stricterSelf.json().childSelfDailyLimitMinutes).toBe(90);

      // Habits: parent creates one (locked), child creates one (deletable)
      const pHabit = (
        await app.inject({
          method: 'POST',
          url: '/api/habits',
          headers: { authorization: `Bearer ${reg.token}` },
          payload: { childId: child.childId, title: 'Čítať 20 min', kind: 'HABIT', rewardXp: 25, rewardCoins: 20 },
        })
      ).json().habit;
      expect(pHabit.createdBy).toBe('PARENT');

      const cHabit = (
        await app.inject({
          method: 'POST',
          url: '/api/habits',
          headers: { authorization: `Bearer ${child.childToken}` },
          payload: { title: 'Piť viac vody', kind: 'GOAL', rewardXp: 10, rewardCoins: 10 },
        })
      ).json().habit;
      expect(cHabit.createdBy).toBe('CHILD');

      // Child check-in twice on same day -> idempotent!
      const ci1 = (
        await app.inject({
          method: 'POST',
          url: `/api/habits/${pHabit.habitId}/check-in`,
          headers: { authorization: `Bearer ${child.childToken}` },
          payload: { date: '2026-12-26' },
        })
      ).json();
      expect(ci1.alreadyCheckedIn).toBe(false);
      expect(ci1.habit.streakDays).toBe(1);
      expect(ci1.child.coins).toBe(20);

      const ci2 = (
        await app.inject({
          method: 'POST',
          url: `/api/habits/${pHabit.habitId}/check-in`,
          headers: { authorization: `Bearer ${child.childToken}` },
          payload: { date: '2026-12-26' },
        })
      ).json();
      expect(ci2.alreadyCheckedIn).toBe(true);
      expect(ci2.habit.streakDays).toBe(1);
      expect(ci2.child.coins).toBe(20);

      // Child CANNOT delete parent habit -> 403 PARENT_HABIT_LOCKED
      const delLocked = await app.inject({
        method: 'DELETE',
        url: `/api/habits/${pHabit.habitId}`,
        headers: { authorization: `Bearer ${child.childToken}` },
      });
      expect(delLocked.statusCode).toBe(403);
      expect(delLocked.json().error).toBe('PARENT_HABIT_LOCKED');

      // Child CAN delete own habit
      const delOwn = await app.inject({
        method: 'DELETE',
        url: `/api/habits/${cHabit.habitId}`,
        headers: { authorization: `Bearer ${child.childToken}` },
      });
      expect(delOwn.statusCode).toBe(200);

      // Parent messages: child cannot send, parent sends, child acks
      const childSend = await app.inject({
        method: 'POST',
        url: '/api/parent-messages',
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: { childId: child.childId, text: 'hack' },
      });
      expect(childSend.statusCode).toBe(403);

      const sent = await app.inject({
        method: 'POST',
        url: '/api/parent-messages',
        headers: { authorization: `Bearer ${reg.token}` },
        payload: { childId: child.childId, text: 'Super práca dnes!' },
      });
      expect(sent.statusCode).toBe(201);
      const msgId = sent.json().message.messageId;

      const ack = await app.inject({
        method: 'POST',
        url: `/api/parent-messages/${msgId}/ack`,
        headers: { authorization: `Bearer ${child.childToken}` },
      });
      expect(ack.statusCode).toBe(200);
      expect(ack.json().message.acknowledgedAt).toBeTruthy();

      // Overview exposes habits, parentMessages, and child self-limit
      const overview = (
        await app.inject({
          method: 'GET',
          url: '/api/families/overview',
          headers: { authorization: `Bearer ${reg.token}` },
        })
      ).json();
      expect(overview.habits).toHaveLength(1);
      expect(overview.parentMessages).toHaveLength(1);
      expect(overview.children[0].childSelfDailyLimitMinutes).toBe(90);
    } finally {
      await app.close();
    }
  });
});
