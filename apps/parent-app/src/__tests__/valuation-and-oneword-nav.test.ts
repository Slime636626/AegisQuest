import { describe, it, expect, vi } from 'vitest';
import { gl } from '../lib/i18n';
import { ParentApiClient } from '../lib/api-client';
import type { HabitGoalItem } from '../lib/guard-logic';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

function mockJsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null),
    },
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

describe('One-Word Navigation & Habit/Goal Parent Valuation', () => {
  it('defines strictly one-word SK and EN navigation labels', () => {
    const keys = [
      'navOverview',
      'navAppsWeb',
      'navRoutinesPlaces',
      'navQuestsHabits',
      'navDevicesShield',
    ];
    for (const k of keys) {
      expect(gl('sk', k).trim().includes(' ')).toBe(false);
      expect(gl('en', k).trim().includes(' ')).toBe(false);
    }
    expect(gl('sk', 'kindHabitBadge')).toBe('Návyk');
    expect(gl('sk', 'kindGoalBadge')).toBe('Cieľ');
    expect(gl('sk', 'blockedPageHeading')).toBe('Táto stránka je zamknutá');
  });

  it('calls POST /api/habits/:habitId/valuate with weight tier and coins', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(
      mockJsonResponse({
        ok: true,
        habit: {
          habitId: 'h-child-1',
          valuationStatus: 'VALUED_WITH_COINS',
          rewardCoins: 20,
          weightTier: 'MEDIUM',
        },
      }),
    ) as unknown as typeof fetch;

    const client = new ParentApiClient({
      baseUrl: 'http://localhost:4000',
      fetchImpl,
      storage: createMemoryStorage(),
    });
    client.setSession({ token: 'parent-jwt' });

    const res = await client.valuateHabit('h-child-1', {
      rewardCoins: 20,
      trackingOnly: false,
      weightTier: 'MEDIUM',
      parentNote: 'Great goal!',
    });

    expect(res.ok).toBe(true);
    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:4000/api/habits/h-child-1/valuate',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer parent-jwt' }),
      }),
    );

    const sample: HabitGoalItem = {
      habitId: 'h-child-1',
      childId: 'c1',
      title: 'Read 3 books',
      icon: '📚',
      kind: 'GOAL',
      trackingMode: 'COUNTER',
      targetPerWeek: 7,
      completedDates: [],
      streakDays: 0,
      createdBy: 'CHILD',
      rewardXp: 50,
      rewardCoins: 0,
      valuationStatus: 'PENDING_PARENT_VALUATION',
      milestones: [{ id: 'm1', title: 'Book 1', done: false }],
      active: true,
    };
    expect(sample.valuationStatus).toBe('PENDING_PARENT_VALUATION');
    expect(sample.milestones?.length).toBe(1);
  });
});
