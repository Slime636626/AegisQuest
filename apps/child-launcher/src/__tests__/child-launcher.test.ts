import { describe, it, expect, vi } from 'vitest';
import { LocalAgentBridge, generateCsprngToken } from '../bridge/LocalAgentBridge';
import { createInitialChildState } from '../data/child-state';
import { xpPercent, getLockMessage, submitQuestProof, redeemReward } from '../lib/launcher-logic';

describe('@aegisquest/child-launcher (AegisQuest Launcher)', () => {
  it('supports Android Binder IPC and 127.0.0.1 loopback CSPRNG bearer token', async () => {
    const token = generateCsprngToken(16);
    expect(token.length).toBe(32);

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        connected: true,
        remainingSharedMinutes: 30,
        remainingDeviceMinutes: 20,
        enforcedProfileId: 'child-1',
      }),
    }) as unknown as typeof fetch;

    const loopback = new LocalAgentBridge({ csprngToken: token, fetchImpl: mockFetch });
    expect(loopback.detectTransport()).toBe('loopback-http');
    expect(loopback.loopbackUrl).toContain('http://127.0.0.1:');

    const status = await loopback.getStatus();
    expect(status.transport).toBe('loopback-http');
    expect(status.connected).toBe(true);
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/v1/status'),
      expect.objectContaining({
        headers: expect.objectContaining({ 'X-Aegis-Token': token }),
      }),
    );

    const binderBridge = new LocalAgentBridge({
      binder: {
        getStatus: () =>
          JSON.stringify({
            connected: true,
            remainingSharedMinutes: 15,
            remainingDeviceMinutes: 15,
            enforcedProfileId: 'binder-child',
          }),
        requestLaunchApp: () => JSON.stringify({ allowed: true }),
      },
    });
    expect(binderBridge.detectTransport()).toBe('android-binder');
    expect((await binderBridge.requestLaunchApp('khan')).allowed).toBe(true);
  });

  it('localizes lock reasons and submits quest proofs', () => {
    const state = createInitialChildState();
    expect(xpPercent(state)).toBe(64);
    expect(getLockMessage('sk', 'lockedBedtime')).toContain('spánok');
    expect(getLockMessage('en', 'lockedBedtime')).toContain('Bedtime');

    const submitted = submitQuestProof(state.quests, 'q-photo-1');
    const updated = submitted.find((q) => q.id === 'q-photo-1');
    expect(updated?.status).toBe('pending');
    expect(updated?.photoAttached).toBe(true);
    expect(updated?.progressPercent).toBe(100);
  });

  it('enforces daily cap and coin balance in the Reward Shop', () => {
    const state = createInitialChildState();
    const first = redeemReward(state, 'rw-bonus-15');
    expect(first.ok).toBe(true);
    expect(first.state.coins).toBe(260);
    expect(first.state.sharedRemainingMinutes).toBe(57);

    const second = redeemReward(first.state, 'rw-bonus-15');
    expect(second.ok).toBe(true);

    const third = redeemReward(second.state, 'rw-bonus-15');
    expect(third.ok).toBe(false);
    expect(third.reason).toBe('DAILY_CAP_REACHED');

    const rwMovie = redeemReward(state, 'rw-movie');
    expect(rwMovie.ok).toBe(true);
    expect(rwMovie.state.rewards.find((r) => r.id === 'rw-movie')?.pendingApproval).toBe(true);
  });
});
