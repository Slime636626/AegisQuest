import { describe, it, expect } from 'vitest';
import { buildServer } from '../src/index.js';

describe('OWASP API3:2023 Mass Assignment & Privilege Escalation Protection', () => {
  it('ignores privileged fields injected into registration, Google auth, child CRUD, habits, and routines', async () => {
    const app = await buildServer({
      useInMemoryDb: true,
      verifyGoogleIdToken: async (idToken) =>
        idToken === 'valid-google-token'
          ? { email: 'google-parent@example.com', emailVerified: true, name: 'Google Parent' }
          : null,
    });
    await app.ready();

    try {
      const poison = {
        role: 'admin',
        isAdmin: true,
        plan: 'enterprise',
        ownerUid: 'attacker-uid',
        familyId: 'attacker-family-id',
        coins: 999999,
        cosmeticGems: 999999,
        xp: 999999,
        level: 99,
        createdBy: 'PARENT',
        valuationStatus: 'VALUED_WITH_COINS',
      };

      // 1. Register: role is forced server-side to PARENT, familyId generated server-side, poisoned fields dropped
      const regRes = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          ...poison,
          familyName: 'SafeFam',
          email: 'parent@safefam.local',
          password: 'Password123!',
        },
      });
      expect(regRes.statusCode).toBe(201);
      const reg = regRes.json();
      expect(reg.familyId).not.toBe('attacker-family-id');
      const storedUser = app.aegisCtx.store.users.get(reg.userId)!;
      expect(storedUser.role).toBe('PARENT');
      expect((storedUser as any).isAdmin).toBeUndefined();
      expect((storedUser as any).plan).toBeUndefined();
      expect((storedUser as any).ownerUid).toBeUndefined();

      // 2. Google Sign-In: role forced to PARENT, familyId generated server-side
      const gRes = await app.inject({
        method: 'POST',
        url: '/api/auth/google',
        payload: {
          ...poison,
          idToken: 'valid-google-token',
          familyName: 'GoogleSafeFam',
        },
      });
      expect(gRes.statusCode).toBe(201);
      const gBody = gRes.json();
      expect(gBody.role).toBe('PARENT');
      expect(gBody.familyId).not.toBe('attacker-family-id');
      const gUser = app.aegisCtx.store.users.get(gBody.userId)!;
      expect((gUser as any).isAdmin).toBeUndefined();
      expect((gUser as any).plan).toBeUndefined();

      // 3. Create child: cannot inject coins/xp/level/familyId/isAdmin
      const childRes = await app.inject({
        method: 'POST',
        url: '/api/families/children',
        headers: { authorization: `Bearer ${reg.token}` },
        payload: { ...poison, name: 'Eva', age: 10 },
      });
      expect(childRes.statusCode).toBe(201);
      const child = childRes.json();
      expect(child.familyId).toBe(reg.familyId);
      expect(child.coins).toBe(0);
      expect(child.cosmeticGems).toBe(50);
      expect(child.xp).toBe(0);
      expect(child.level).toBe(1);
      expect(child.isAdmin).toBeUndefined();
      expect(child.plan).toBeUndefined();

      // 4. Patch child: only name & age allowed; coins/xp/level/familyId/role immutable
      const patchRes = await app.inject({
        method: 'PATCH',
        url: `/api/families/children/${child.childId}`,
        headers: { authorization: `Bearer ${reg.token}` },
        payload: { ...poison, name: 'Eva Updated', age: 11 },
      });
      expect(patchRes.statusCode).toBe(200);
      const patched = patchRes.json();
      expect(patched.name).toBe('Eva Updated');
      expect(patched.age).toBe(11);
      expect(patched.familyId).toBe(reg.familyId);
      expect(patched.coins).toBe(0);
      expect(patched.xp).toBe(0);
      expect(patched.level).toBe(1);
      expect(patched.isAdmin).toBeUndefined();

      // 5. Child creating habit: cannot spoof createdBy='PARENT', valuationStatus, or rewardCoins
      const habitRes = await app.inject({
        method: 'POST',
        url: '/api/habits',
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: { ...poison, title: 'Read', rewardCoins: 99999 },
      });
      expect(habitRes.statusCode).toBe(201);
      const habit = habitRes.json().habit;
      expect(habit.familyId).toBe(reg.familyId);
      expect(habit.childId).toBe(child.childId);
      expect(habit.createdBy).toBe('CHILD');
      expect(habit.valuationStatus).toBe('PENDING_PARENT_VALUATION');
      expect(habit.rewardCoins).toBe(0);
      expect(habit.isAdmin).toBeUndefined();

      // 6. Routine creation: familyId pinned to principal.familyId, poisoned fields dropped
      const routineRes = await app.inject({
        method: 'POST',
        url: '/api/routines',
        headers: { authorization: `Bearer ${reg.token}` },
        payload: { ...poison, name: 'Bedtime' },
      });
      expect(routineRes.statusCode).toBe(201);
      const routine = routineRes.json().routine;
      expect(routine.familyId).toBe(reg.familyId);
      expect(routine.isAdmin).toBeUndefined();
      expect(routine.ownerUid).toBeUndefined();
      expect(routine.plan).toBeUndefined();

      // 7. Cross-family child/parent cannot create routine or edit another family's child
      const crossPatch = await app.inject({
        method: 'PATCH',
        url: `/api/families/children/${child.childId}`,
        headers: { authorization: `Bearer ${gBody.token}` },
        payload: { ...poison, name: 'Hijacked' },
      });
      expect(crossPatch.statusCode).toBe(404);
      expect(app.aegisCtx.store.children.get(child.childId)?.name).toBe('Eva Updated');
    } finally {
      await app.close();
    }
  });
});
