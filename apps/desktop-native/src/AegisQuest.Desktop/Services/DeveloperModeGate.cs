using System.Security.Cryptography;
using System.Text;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Result of attempting to unlock hidden Developer Mode.
/// </summary>
public abstract record DevUnlockResult
{
    public sealed record Unlocked : DevUnlockResult;
    public sealed record Invalid(int AttemptsRemaining) : DevUnlockResult;
    public sealed record LockedOut(int RemainingSeconds) : DevUnlockResult;
}

/// <summary>
/// Hardened gate protecting hidden Developer Mode behind 7 taps within 5 seconds,
/// salted SHA-256 constant-time verification, and 5-attempt 60s brute-force lockout.
/// Never stores a plaintext passkey.
/// </summary>
public static class DeveloperModeGate
{
    public const string Salt = "aegisquest-dev-v1:";
    public const string DefaultPasskeyHash = "6dc3c2208eb15bd473f72163a9828d6eb74209e7e059cccc80a61975b1c28efb";
    public const int RequiredTaps = 7;
    public const long TapWindowMs = 5_000L;
    public const int MaxFailedAttempts = 5;
    public const long LockoutDurationMs = 60_000L;

    /// <summary>
    /// Resolves the expected SHA-256 passkey hash from an override,
    /// <c>AEGIS_DEV_MODE_KEY_HASH</c> environment variable, or <see cref="DefaultPasskeyHash"/>.
    /// </summary>
    public static string ResolveExpectedHash(string? explicitHash = null)
    {
        if (!string.IsNullOrWhiteSpace(explicitHash))
            return explicitHash.Trim().ToLowerInvariant();

        var envHash = Environment.GetEnvironmentVariable("AEGIS_DEV_MODE_KEY_HASH");
        if (!string.IsNullOrWhiteSpace(envHash))
            return envHash.Trim().ToLowerInvariant();

        return DefaultPasskeyHash;
    }

    /// <summary>
    /// Computes the lowercase hex SHA-256 hash of <c>Salt + passkey.Trim()</c>.
    /// </summary>
    public static string HashPasskey(string passkey)
    {
        var payload = Encoding.UTF8.GetBytes(Salt + (passkey ?? string.Empty).Trim());
        var digest = SHA256.HashData(payload);
        return Convert.ToHexString(digest).ToLowerInvariant();
    }

    /// <summary>
    /// Constant-time comparison between two hex hash strings.
    /// </summary>
    public static bool ConstantTimeEquals(string a, string b)
    {
        var aBytes = Encoding.UTF8.GetBytes((a ?? string.Empty).ToLowerInvariant());
        var bBytes = Encoding.UTF8.GetBytes((b ?? string.Empty).ToLowerInvariant());
        return aBytes.Length == bBytes.Length && CryptographicOperations.FixedTimeEquals(aBytes, bBytes);
    }

    /// <summary>
    /// Tracks taps on the subtle version footer within a sliding time window.
    /// </summary>
    public sealed class TapUnlockDetector(
        int requiredTaps = RequiredTaps,
        long windowMs = TapWindowMs)
    {
        private readonly Queue<long> _timestamps = new();

        public bool RegisterTap(long nowMs)
        {
            while (_timestamps.Count > 0 && nowMs - _timestamps.Peek() > windowMs)
                _timestamps.Dequeue();

            _timestamps.Enqueue(nowMs);
            if (_timestamps.Count >= requiredTaps)
            {
                _timestamps.Clear();
                return true;
            }

            return false;
        }
    }

    /// <summary>
    /// Enforces brute-force lockout after consecutive failed unlock attempts.
    /// </summary>
    public sealed class UnlockAttemptGuard(
        int maxAttempts = MaxFailedAttempts,
        long lockoutMs = LockoutDurationMs)
    {
        private int _failedAttempts;
        private long _lockoutUntilMs;

        public DevUnlockResult Verify(string input, string expectedHash, long nowMs)
        {
            if (nowMs < _lockoutUntilMs)
            {
                var remainingSec = (int)Math.Ceiling((_lockoutUntilMs - nowMs) / 1000.0);
                return new DevUnlockResult.LockedOut(Math.Max(1, remainingSec));
            }

            if (_lockoutUntilMs != 0 && nowMs >= _lockoutUntilMs)
            {
                _lockoutUntilMs = 0;
                _failedAttempts = 0;
            }

            var actualHash = HashPasskey(input);
            if (ConstantTimeEquals(actualHash, expectedHash))
            {
                _failedAttempts = 0;
                _lockoutUntilMs = 0;
                return new DevUnlockResult.Unlocked();
            }

            _failedAttempts++;
            if (_failedAttempts >= maxAttempts)
            {
                _lockoutUntilMs = nowMs + lockoutMs;
                var remainingSec = (int)Math.Ceiling(lockoutMs / 1000.0);
                return new DevUnlockResult.LockedOut(Math.Max(1, remainingSec));
            }

            return new DevUnlockResult.Invalid(maxAttempts - _failedAttempts);
        }
    }
}
