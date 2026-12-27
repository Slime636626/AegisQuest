using AegisQuest.Desktop.Services;
using Xunit;

namespace AegisQuest.Desktop.Tests;

public sealed class DeveloperModeGateTests
{
    private static readonly string SyntheticKeyHash = DeveloperModeGate.HashPasskey("synthetic-test-key");

    [Fact]
    public void TapUnlockDetector_TriggersOn7thTapWithin5Seconds_AndResetsAfterWindow()
    {
        var detector = new DeveloperModeGate.TapUnlockDetector(requiredTaps: 7, windowMs: 5_000);

        for (var i = 0; i < 6; i++)
            Assert.False(detector.RegisterTap(1_000 + i * 400));

        // 7th tap within 5s unlocks
        Assert.True(detector.RegisterTap(3_500));

        // After >5s gap, counter resets
        for (var i = 0; i < 6; i++)
            Assert.False(detector.RegisterTap(20_000 + i * 200));

        Assert.False(detector.RegisterTap(26_000)); // >5s after first tap at 20_000
    }

    [Fact]
    public void UnlockAttemptGuard_VerifiesValidKeyAndLocksOutAfter5Failures()
    {
        var guard = new DeveloperModeGate.UnlockAttemptGuard(maxAttempts: 5, lockoutMs: 60_000);

        // Valid key unlocks immediately
        var ok = guard.Verify("synthetic-test-key", SyntheticKeyHash, nowMs: 1_000);
        Assert.IsType<DevUnlockResult.Unlocked>(ok);

        // 4 wrong attempts decrement remaining count
        for (var attempt = 1; attempt <= 4; attempt++)
        {
            var inv = Assert.IsType<DevUnlockResult.Invalid>(
                guard.Verify("wrong-key", SyntheticKeyHash, nowMs: 2_000 + attempt));
            Assert.Equal(5 - attempt, inv.AttemptsRemaining);
        }

        // 5th wrong attempt triggers 60s lockout
        var locked = Assert.IsType<DevUnlockResult.LockedOut>(
            guard.Verify("wrong-key", SyntheticKeyHash, nowMs: 3_000));
        Assert.Equal(60, locked.RemainingSeconds);

        // Even the correct key is rejected during lockout
        Assert.IsType<DevUnlockResult.LockedOut>(
            guard.Verify("synthetic-test-key", SyntheticKeyHash, nowMs: 30_000));

        // After 60s lockout expires, correct key unlocks again
        Assert.IsType<DevUnlockResult.Unlocked>(
            guard.Verify("synthetic-test-key", SyntheticKeyHash, nowMs: 64_000));
    }

    [Fact]
    public void HashPasskey_MatchesDefaultHashFormat()
    {
        Assert.Equal(64, DeveloperModeGate.DefaultPasskeyHash.Length);
        Assert.True(DeveloperModeGate.ConstantTimeEquals(
            DeveloperModeGate.HashPasskey("synthetic-test-key"),
            SyntheticKeyHash));
    }
}
