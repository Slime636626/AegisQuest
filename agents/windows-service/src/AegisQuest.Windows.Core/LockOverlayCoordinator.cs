namespace AegisQuest.Windows.Core;

/// <summary>
/// Reason why a child Windows session lock overlay is active.
/// </summary>
public enum LockReason
{
    None,
    TimeExhausted,
    HardGate,
    LeaseExpired,
    Tampered
}

/// <summary>
/// Immutable lock overlay state for a single Windows user SID, including Break-Glass nonce display data.
/// </summary>
public sealed record LockOverlayState(
    string Sid,
    string? ChildId,
    bool IsLocked,
    LockReason Reason,
    string? HardGateLabel,
    long RemainingSec,
    string? BreakGlassNonce,
    DateTimeOffset UpdatedAtUtc);

/// <summary>
/// Coordinates lock overlay transitions per Windows user SID when remaining time reaches zero,
/// a Hard Gate is active (bedtime, school hours, focus gate), the offline lease expires, or tampering is detected.
/// Parent administrator SIDs are never locked.
/// </summary>
public sealed class LockOverlayCoordinator
{
    private readonly object _gate = new();
    private readonly Dictionary<string, LockOverlayState> _states = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>
    /// Raised whenever a SID transitions into, out of, or changes reason/nonce in the lock overlay state.
    /// </summary>
    public event Action<LockOverlayState>? LockStateChanged;

    /// <summary>
    /// Evaluates lock overlay status for the given SID and updates stored state.
    /// </summary>
    /// <param name="sid">Windows user SID.</param>
    /// <param name="childId">Optional child profile identifier.</param>
    /// <param name="remainingSec">Effective remaining screen time in seconds.</param>
    /// <param name="hardGateActive">True when a scheduled or manual Hard Gate blocks usage.</param>
    /// <param name="hardGateLabel">Human-readable Hard Gate label (e.g. "Bedtime").</param>
    /// <param name="leaseExpired">True when the signed offline lease has expired.</param>
    /// <param name="tampered">True when local ledger or agent tampering was detected.</param>
    /// <param name="nowUtc">Optional clock override for deterministic testing.</param>
    /// <returns>The updated <see cref="LockOverlayState"/>.</returns>
    public LockOverlayState Evaluate(
        string sid,
        string? childId,
        long remainingSec,
        bool hardGateActive = false,
        string? hardGateLabel = null,
        bool leaseExpired = false,
        bool tampered = false,
        DateTimeOffset? nowUtc = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(sid);

        long clampedRemaining = Math.Max(0, remainingSec);
        LockReason reason = ResolveReason(clampedRemaining, hardGateActive, leaseExpired, tampered);
        bool shouldLock = reason != LockReason.None;
        DateTimeOffset timestamp = nowUtc ?? DateTimeOffset.UtcNow;

        LockOverlayState updated;
        bool changed;

        lock (_gate)
        {
            _states.TryGetValue(sid, out var previous);

            string? nonce = shouldLock
                ? previous is { IsLocked: true, BreakGlassNonce.Length: >= Es256Verifier.MinimumNonceLength }
                    ? previous.BreakGlassNonce
                    : Es256Verifier.GenerateChallengeNonce()
                : null;

            updated = new LockOverlayState(
                Sid: sid,
                ChildId: childId,
                IsLocked: shouldLock,
                Reason: reason,
                HardGateLabel: reason == LockReason.HardGate ? hardGateLabel : null,
                RemainingSec: clampedRemaining,
                BreakGlassNonce: nonce,
                UpdatedAtUtc: timestamp);

            changed = previous is null
                || previous.IsLocked != updated.IsLocked
                || previous.Reason != updated.Reason
                || !string.Equals(previous.HardGateLabel, updated.HardGateLabel, StringComparison.Ordinal)
                || !string.Equals(previous.BreakGlassNonce, updated.BreakGlassNonce, StringComparison.Ordinal);

            _states[sid] = updated;
        }

        if (changed)
        {
            LockStateChanged?.Invoke(updated);
        }

        return updated;
    }

    /// <summary>
    /// Evaluates lock overlay status using <see cref="SidPolicyRouter"/> so parent administrator SIDs
    /// are guaranteed to remain unlocked.
    /// </summary>
    public LockOverlayState EvaluateWithRouter(
        SidPolicyRouter router,
        string sid,
        long remainingSec,
        bool hardGateActive = false,
        string? hardGateLabel = null,
        bool leaseExpired = false,
        bool tampered = false,
        DateTimeOffset? nowUtc = null)
    {
        ArgumentNullException.ThrowIfNull(router);
        ArgumentException.ThrowIfNullOrWhiteSpace(sid);

        var decision = router.Route(sid);
        if (!decision.IsEnforced)
        {
            DateTimeOffset timestamp = nowUtc ?? DateTimeOffset.UtcNow;
            var unlocked = new LockOverlayState(
                Sid: sid,
                ChildId: null,
                IsLocked: false,
                Reason: LockReason.None,
                HardGateLabel: null,
                RemainingSec: Math.Max(0, remainingSec),
                BreakGlassNonce: null,
                UpdatedAtUtc: timestamp);

            bool changed;
            lock (_gate)
            {
                _states.TryGetValue(sid, out var previous);
                changed = previous is null || previous.IsLocked;
                _states[sid] = unlocked;
            }

            if (changed)
            {
                LockStateChanged?.Invoke(unlocked);
            }

            return unlocked;
        }

        return Evaluate(sid, decision.ChildId, remainingSec, hardGateActive, hardGateLabel, leaseExpired, tampered, nowUtc);
    }

    /// <summary>
    /// Gets the current lock overlay state for the specified SID, or <c>null</c> if never evaluated.
    /// </summary>
    public LockOverlayState? GetState(string sid)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(sid);
        lock (_gate)
        {
            return _states.TryGetValue(sid, out var state) ? state : null;
        }
    }

    /// <summary>
    /// Returns all currently locked user sessions.
    /// </summary>
    public IReadOnlyList<LockOverlayState> GetLockedSessions()
    {
        lock (_gate)
        {
            return _states.Values.Where(s => s.IsLocked).ToList();
        }
    }

    /// <summary>
    /// Rotates the Break-Glass challenge nonce for a locked SID and notifies subscribers.
    /// </summary>
    public LockOverlayState? RefreshBreakGlassNonce(string sid, DateTimeOffset? nowUtc = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(sid);
        LockOverlayState? updated = null;

        lock (_gate)
        {
            if (!_states.TryGetValue(sid, out var previous) || !previous.IsLocked)
            {
                return null;
            }

            updated = previous with
            {
                BreakGlassNonce = Es256Verifier.GenerateChallengeNonce(),
                UpdatedAtUtc = nowUtc ?? DateTimeOffset.UtcNow
            };
            _states[sid] = updated;
        }

        LockStateChanged?.Invoke(updated);
        return updated;
    }

    /// <summary>
    /// Clears any active lock overlay state for the specified SID (e.g. after verified Break-Glass unenroll).
    /// </summary>
    public bool ClearLock(string sid)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(sid);
        LockOverlayState? cleared = null;

        lock (_gate)
        {
            if (!_states.TryGetValue(sid, out var previous) || !previous.IsLocked)
            {
                return false;
            }

            cleared = previous with
            {
                IsLocked = false,
                Reason = LockReason.None,
                HardGateLabel = null,
                BreakGlassNonce = null,
                UpdatedAtUtc = DateTimeOffset.UtcNow
            };
            _states[sid] = cleared;
        }

        LockStateChanged?.Invoke(cleared);
        return true;
    }

    private static LockReason ResolveReason(long remainingSec, bool hardGateActive, bool leaseExpired, bool tampered)
    {
        if (tampered)
        {
            return LockReason.Tampered;
        }

        if (hardGateActive)
        {
            return LockReason.HardGate;
        }

        if (leaseExpired)
        {
            return LockReason.LeaseExpired;
        }

        if (remainingSec <= 0)
        {
            return LockReason.TimeExhausted;
        }

        return LockReason.None;
    }
}
