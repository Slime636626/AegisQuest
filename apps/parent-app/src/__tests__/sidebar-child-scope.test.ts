import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  createInitialAndroidFamily,
  applyAddChild,
  applySingleAppLimitToAllChildren,
  addQuestForAllChildren,
  applyParentMessageToAllChildren,
  applyRoutineToAllChildren,
} from '../lib/firestore-state-adapter';

const appPath = path.resolve(__dirname, '../app.ts');

describe('Sidebar Child Scope & One-Click Apply to All Children', () => {
  it('applies a single app limit, quest, parent message, and routine to all children', () => {
    let raw = createInitialAndroidFamily('uid-scope', 'parent@test.sk', 'Scope Family', 'Samuel', 16);
    raw = applyAddChild(raw, 'Nina', 12, 'parent@test.sk');
    const children = raw.children as Array<Record<string, unknown>>;
    expect(children).toHaveLength(2);
    const samuelId = String(children[0].id);

    // Give Samuel a conflicting override first
    children[0].appOverrides = [
      { packageName: 'com.roblox.client', label: 'Roblox', blocked: true, dailyCapMinutes: 0, unlimited: false },
    ];

    raw = applySingleAppLimitToAllChildren(
      raw,
      { packageName: 'com.roblox.client', label: 'Roblox', blocked: false, dailyLimitMinutes: 45, unlimited: false },
      'parent@test.sk',
    );
    expect((raw.appRules as Array<Record<string, unknown>>)[0]).toMatchObject({
      packageName: 'com.roblox.client',
      dailyCapMinutes: 45,
      blocked: false,
      unlimited: false,
    });
    for (const c of raw.children as Array<Record<string, unknown>>) {
      const ov = (c.appOverrides as Array<Record<string, unknown>>).find(
        (o) => o.packageName === 'com.roblox.client',
      );
      expect(ov?.dailyCapMinutes).toBe(45);
      expect(ov?.blocked).toBe(false);
    }

    raw = addQuestForAllChildren(raw, { title: 'Clean room', rewardCoins: 20 }, 'parent@test.sk');
    const quests = raw.quests as Array<Record<string, unknown>>;
    expect(quests).toHaveLength(2);
    expect(new Set(quests.map((q) => q.childId)).size).toBe(2);

    raw = applyParentMessageToAllChildren(raw, 'Good job today!', 'parent@test.sk');
    const msgs = raw.parentMessages as Array<Record<string, unknown>>;
    expect(msgs).toHaveLength(2);
    expect(new Set(msgs.map((m) => m.childId)).size).toBe(2);

    raw.routines = [{ routineId: 'rt-1', name: 'School', icon: '🎓', enabled: true, priority: 90, childIds: [samuelId], conditions: [], actions: [] }];
    raw = applyRoutineToAllChildren(raw, 'rt-1', 'parent@test.sk');
    expect((raw.routines as Array<Record<string, unknown>>)[0].childIds).toEqual([]);
  });

  it('removes the Deti nav tab and wires the sidebar child picker + all-children actions in app.ts', () => {
    const src = fs.readFileSync(appPath, 'utf8');
    expect(src).not.toContain("{ id: 'children'");
    expect(src).not.toContain('const renderChildren =');
    expect(src).toContain('sidebar-child-picker');
    for (const action of [
      'daily-limit-apply-all',
      'app-apply-all',
      'routine-apply-all',
      'create-quest-all',
      'send-parent-message-all',
    ]) {
      expect(src, `Missing action ${action}`).toContain(action);
    }
  });
});
