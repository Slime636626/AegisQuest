using AegisQuest.Windows.Core;

namespace AegisQuest.Windows.Service;

/// <summary>
/// Tamper alert emitted by <see cref="TamperWatchdog"/>.
/// </summary>
public sealed record TamperAlert(string Type, string Details, DateTimeOffset DetectedAtUtc);

/// <summary>
/// Monitors for Guest account login, Fast User Switching bypasses, and wall-clock manipulation beyond ±60 seconds.
/// </summary>
public sealed class TamperWatchdog
{
    public static readonly TimeSpan MaxAllowedClockDrift = TimeSpan.FromSeconds(60);

    private readonly SidPolicyRouter _sidRouter;
    private DateTimeOffset _baselineUtc;
    private long _baselineTickMs;

    public TamperWatchdog(SidPolicyRouter sidRouter)
    {
        _sidRouter = sidRouter ?? throw new ArgumentNullException(nameof(sidRouter));
        _baselineUtc = DateTimeOffset.UtcNow;
        _baselineTickMs = Environment.TickCount64;
    }

    public string? LastActiveSid { get; private set; }

    /// <summary>
    /// Evaluates active user switching, Guest account presence, and clock drift against monotonic <see cref="Environment.TickCount64"/>.
    /// </summary>
    public IReadOnlyList<TamperAlert> RunChecks(string? currentActiveSid = null)
    {
        var alerts = new List<TamperAlert>();
        DateTimeOffset nowUtc = DateTimeOffset.UtcNow;
        long nowTick = Environment.TickCount64;

        // Clock drift check (±60s threshold) using monotonic tick delta.
        long tickDeltaMs = nowTick - _baselineTickMs;
        if (tickDeltaMs >= 0)
        {
            DateTimeOffset expectedUtc = _baselineUtc + TimeSpan.FromMilliseconds(tickDeltaMs);
            TimeSpan drift = (nowUtc - expectedUtc).Duration();
            if (drift > MaxAllowedClockDrift)
            {
                alerts.Add(new TamperAlert(
                    "CLOCK_DRIFT_DETECTED",
                    $"Wall clock drifted by {drift.TotalSeconds:F1}s (threshold {MaxAllowedClockDrift.TotalSeconds:F0}s).",
                    nowUtc));
                // Re-anchor after reporting to prevent alert storms.
                _baselineUtc = nowUtc;
                _baselineTickMs = nowTick;
            }
        }
        else
        {
            // Reboot detected; re-anchor clock baseline cleanly.
            _baselineUtc = nowUtc;
            _baselineTickMs = nowTick;
        }

        if (!string.IsNullOrWhiteSpace(currentActiveSid))
        {
            var route = _sidRouter.Route(currentActiveSid);

            if (route.Role == SidAccountRole.Guest || currentActiveSid.EndsWith("-501", StringComparison.Ordinal))
            {
                alerts.Add(new TamperAlert(
                    "GUEST_ACCOUNT_LOGIN",
                    $"Restricted Guest SID '{currentActiveSid}' became active.",
                    nowUtc));
            }

            if (LastActiveSid is not null &&
                !string.Equals(LastActiveSid, currentActiveSid, StringComparison.OrdinalIgnoreCase))
            {
                var prevRoute = _sidRouter.Route(LastActiveSid);
                if (prevRoute.IsEnforced && route.Role == SidAccountRole.Unknown)
                {
                    alerts.Add(new TamperAlert(
                        "FAST_USER_SWITCHING_UNMAPPED",
                        $"Switched from enforced SID '{LastActiveSid}' to unmapped SID '{currentActiveSid}'.",
                        nowUtc));
                }
            }

            LastActiveSid = currentActiveSid;
        }

        return alerts;
    }
}
