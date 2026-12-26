import { describe, it, expect, vi } from 'vitest';
import { gl } from '../lib/i18n';
import { createEmptyGuardState } from '../data/empty-state';
import { ParentApiClient } from '../lib/api-client';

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

describe('Habits, Parent Messages & Descriptive Navigation', () => {
  it('uses descriptive SK/EN navigation labels and clean empty state', () => {
    expect(gl('sk', 'navOverview')).toBe('Prehľad dňa');
    expect(gl('en', 'navOverview')).toBe('Daily Overview');
    expect(gl('sk', 'navAppsWeb')).toBe('Aplikácie a Web');
    expect(gl('en', 'navAppsWeb')).toBe('Apps & Web');
    expect(gl('sk', 'navRoutinesPlaces')).toBe('Rutiny a Miesta');
    expect(gl('en', 'navRoutinesPlaces')).toBe('Routines & Places');
    expect(gl('sk', 'navQuestsHabits')).toBe('Úlohy a Návyky');
    expect(gl('en', 'navQuestsHabits')).toBe('Quests & Habits');
    expect(gl('sk', 'navDevicesShield')).toBe('Zariadenia a Ochrana');
    expect(gl('en', 'navDevicesShield')).toBe('Devices & Shield');

    const empty = createEmptyGuardState();
    expect(empty.habits).toEqual([]);
    expect(empty.parentMessages).toEqual([]);
  });

  it('calls habits and parent-messages API endpoints with auth token', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse({ habits: [{ habitId: 'h1', title: 'Read' }] }))
      .mockResolvedValueOnce(mockJsonResponse({ habitId: 'h2' }, 201))
      .mockResolvedValueOnce(mockJsonResponse({ ok: true }))
      .mockResolvedValueOnce(mockJsonResponse({ messageId: 'm1' }, 201))
      .mockResolvedValueOnce(mockJsonResponse({ messages: [{ messageId: 'm1', text: 'Great job!' }] })) as unknown as typeof fetch;

    const client = new ParentApiClient({
      baseUrl: 'http://localhost:4000',
      fetchImpl,
      storage: createMemoryStorage(),
    });
    client.setSession({ token: 'parent-jwt' });

    const habits = await client.getHabits();
    expect(habits.ok).toBe(true);
    expect(habits.data?.habits).toHaveLength(1);

    const created = await client.createHabit({
      childId: 'c1',
      title: 'Read 20 min',
      kind: 'HABIT',
      rewardXp: 25,
      rewardCoins: 15,
    });
    expect(created.ok).toBe(true);

    const del = await client.deleteHabit('h2');
    expect(del.ok).toBe(true);

    const sent = await client.sendParentMessage('c1', 'Great job!');
    expect(sent.ok).toBe(true);

    const msgs = await client.getParentMessages();
    expect(msgs.ok).toBe(true);
    expect(msgs.data?.messages).toHaveLength(1);
  });
});
