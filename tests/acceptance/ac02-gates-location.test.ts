import { describe, it, expect } from 'vitest';
import {
  evaluateGateTree,
  type GateNode,
  type GateEvalContext,
} from '@aegisquest/shared-core';

describe('AC-02: Conditional Rule Gates, Hard Gate Precedence, Geofencing & Edu Unlock', () => {
  const schoolZone = {
    id: 'zone-school',
    name: 'Škola',
    lat: 48.1486,
    lng: 17.1077,
    radiusMeters: 200,
    hysteresisMeters: 25,
  };

  it('locks games inside geofence zone Škola and detects mock location tamper', () => {
    const gate: GateNode = {
      type: 'GEOFENCE_ZONE',
      zoneId: 'zone-school',
      operator: 'INSIDE',
      hardGate: true,
    };

    const insideCtx: GateEvalContext = {
      nowMs: Date.UTC(2026, 11, 22, 9, 30),
      dayOfWeek: 2,
      zones: [schoolZone],
      location: { lat: 48.1487, lng: 17.1078, accuracyMeters: 15, isMock: false },
      completedQuestIds: [],
      eduMinutesToday: 0,
      activeOverrides: [],
    };

    const blocked = evaluateGateTree(gate, insideCtx);
    expect(blocked.allowed).toBe(false);
    expect(blocked.tamperEvents).toEqual([]);

    const mockCtx: GateEvalContext = {
      ...insideCtx,
      location: { lat: 48.2000, lng: 17.2000, accuracyMeters: 5, isMock: true },
    };
    const mockRes = evaluateGateTree(gate, mockCtx);
    expect(mockRes.tamperEvents.some((e) => e === 'MOCK_LOCATION_TAMPER')).toBe(true);
  });

  it('enforces Hard Gate precedence: bonus minutes CANNOT bypass bedtime, only BEDTIME_EXTENSION or PARENT_OVERRIDE can', () => {
    const bedtimeGate: GateNode = {
      type: 'TIME_WINDOW',
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      startHHMM: '21:00',
      endHHMM: '07:00',
      mode: 'BLOCK_INSIDE',
      hardGate: true,
    };

    const baseCtx: GateEvalContext = {
      nowMs: Date.UTC(2026, 11, 22, 22, 15),
      dayOfWeek: 2,
      zones: [],
      location: null,
      completedQuestIds: [],
      eduMinutesToday: 30,
      activeOverrides: ['BONUS_MINUTES'],
    };

    // Regular +15m bonus minutes must NOT bypass bedtime!
    expect(evaluateGateTree(bedtimeGate, baseCtx).allowed).toBe(false);

    // Explicit BEDTIME_EXTENSION overrides bedtime
    expect(
      evaluateGateTree(bedtimeGate, { ...baseCtx, activeOverrides: ['BEDTIME_EXTENSION'] }).allowed,
    ).toBe(true);

    // Explicit PARENT_OVERRIDE overrides bedtime
    expect(
      evaluateGateTree(bedtimeGate, { ...baseCtx, activeOverrides: ['PARENT_OVERRIDE'] }).allowed,
    ).toBe(true);
  });

  it('evaluates AND/OR/NOT tree requiring homework quest AND 20 edu minutes to unlock games', () => {
    const gate: GateNode = {
      type: 'AND',
      children: [
        { type: 'QUEST_COMPLETED', questId: 'quest-homework' },
        { type: 'EDU_MINUTES_MET', minutesRequired: 20 },
      ],
    };

    const ctxBase: GateEvalContext = {
      nowMs: Date.UTC(2026, 11, 22, 16, 0),
      dayOfWeek: 2,
      zones: [],
      location: null,
      completedQuestIds: [],
      eduMinutesToday: 15,
      activeOverrides: [],
    };

    expect(evaluateGateTree(gate, ctxBase).allowed).toBe(false);
    expect(
      evaluateGateTree(gate, { ...ctxBase, completedQuestIds: ['quest-homework'], eduMinutesToday: 15 }).allowed,
    ).toBe(false);
    expect(
      evaluateGateTree(gate, { ...ctxBase, completedQuestIds: ['quest-homework'], eduMinutesToday: 20 }).allowed,
    ).toBe(true);
  });
});
