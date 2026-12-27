import { describe, it, expect } from 'vitest';
import {
  TapUnlockDetector,
  UnlockAttemptGuard,
  hashPasskey,
  constantTimeEquals,
} from '../lib/developer-gate';

describe('DeveloperModeGate', () => {
  it('requires 7 taps within 5 seconds and resets after window expires', () => {
    const detector = new TapUnlockDetector(7, 5_000);
    const t0 = 1_000_000;
    for (let i = 0; i < 6; i++) {
      expect(detector.registerTap(t0 + i * 500)).toBe(false);
    }
    expect(detector.registerTap(t0 + 3_000)).toBe(true);

    // After triggering, counter resets and stale taps drop out after 5s
    expect(detector.registerTap(t0 + 10_000)).toBe(false);
    expect(detector.registerTap(t0 + 10_500)).toBe(false);
    for (let i = 0; i < 5; i++) {
      expect(detector.registerTap(t0 + 16_000 + i * 200)).toBe(false);
    }
    expect(detector.registerTap(t0 + 17_200)).toBe(false);
    expect(detector.registerTap(t0 + 17_400)).toBe(true);
  });

  it('verifies salted SHA-256 hash and enforces 5-attempt 60s lockout', async () => {
    const expectedHash = await hashPasskey('synthetic-test-key');
    expect(expectedHash).toMatch(/^[0-9a-f]{64}$/);
    expect(constantTimeEquals(expectedHash, expectedHash)).toBe(true);
    expect(constantTimeEquals(expectedHash, '0'.repeat(64))).toBe(false);

    const guard = new UnlockAttemptGuard(5, 60_000);
    const base = 2_000_000;

    for (let i = 1; i <= 4; i++) {
      const r = await guard.verify('wrong-key', expectedHash, base + i * 100);
      expect(r.status).toBe('INVALID');
      if (r.status === 'INVALID') {
        expect(r.attemptsRemaining).toBe(5 - i);
      }
    }

    const locked = await guard.verify('wrong-key', expectedHash, base + 500);
    expect(locked.status).toBe('LOCKED_OUT');
    if (locked.status === 'LOCKED_OUT') {
      expect(locked.remainingSeconds).toBe(60);
    }

    // Even valid key is blocked during lockout
    const stillLocked = await guard.verify('synthetic-test-key', expectedHash, base + 10_000);
    expect(stillLocked.status).toBe('LOCKED_OUT');

    // After 60s lockout expires, valid key unlocks cleanly
    const ok = await guard.verify('synthetic-test-key', expectedHash, base + 61_000);
    expect(ok.status).toBe('UNLOCKED');
  });
});
