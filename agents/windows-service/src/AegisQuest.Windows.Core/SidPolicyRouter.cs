namespace AegisQuest.Windows.Core;

/// <summary>
/// Role assigned to a Windows OS user SID.
/// </summary>
public enum SidAccountRole
{
    ParentAdmin,
    ChildStandard,
    Guest,
    Unknown
}

/// <summary>
/// Per-SID enforcement mapping associating a Windows account SID with a role and optional child policy binding.
/// </summary>
public sealed record SidPolicyMapping(
    string Sid,
    SidAccountRole Role,
    string? ChildId = null,
    bool IsEnforced = true,
    bool LockOnSwitch = false);

/// <summary>
/// Routing decision for a specific Windows SID.
/// </summary>
public sealed record SidRoutingDecision(
    string Sid,
    SidAccountRole Role,
    bool IsEnforced,
    string? ChildId,
    string Reason);

/// <summary>
/// Maps Windows user SIDs so parent administrator accounts remain unrestricted while each child non-admin SID
/// is independently enforced.
/// </summary>
public sealed class SidPolicyRouter
{
    private readonly Dictionary<string, SidPolicyMapping> _mappings = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>
    /// Registers or updates a policy mapping for a Windows SID.
    /// </summary>
    /// <param name="mapping">SID policy mapping to register.</param>
    public void RegisterMapping(SidPolicyMapping mapping)
    {
        ArgumentNullException.ThrowIfNull(mapping);
        if (!IsValidSidFormat(mapping.Sid))
        {
            throw new ArgumentException($"Invalid Windows SID format: '{mapping.Sid}'.", nameof(mapping));
        }

        bool enforced = mapping.Role switch
        {
            SidAccountRole.ParentAdmin => false,
            SidAccountRole.ChildStandard => true,
            SidAccountRole.Guest => true,
            _ => mapping.IsEnforced
        };

        _mappings[mapping.Sid] = mapping with { IsEnforced = enforced };
    }

    /// <summary>
    /// Resolves the enforcement decision for the specified Windows SID.
    /// Unknown non-parent accounts default to fail-safe restriction.
    /// </summary>
    /// <param name="sid">Windows Security Identifier (e.g. <c>S-1-5-21-...</c>).</param>
    /// <returns>Routing decision specifying whether enforcement applies and which child ID owns the session.</returns>
    public SidRoutingDecision Route(string sid)
    {
        if (string.IsNullOrWhiteSpace(sid))
        {
            return new SidRoutingDecision(string.Empty, SidAccountRole.Unknown, true, null, "EMPTY_SID_FAIL_CLOSED");
        }

        if (_mappings.TryGetValue(sid, out var mapping))
        {
            return mapping.Role switch
            {
                SidAccountRole.ParentAdmin => new SidRoutingDecision(
                    mapping.Sid,
                    mapping.Role,
                    IsEnforced: false,
                    ChildId: null,
                    Reason: "PARENT_ADMIN_UNRESTRICTED"),
                SidAccountRole.ChildStandard => new SidRoutingDecision(
                    mapping.Sid,
                    mapping.Role,
                    IsEnforced: true,
                    ChildId: mapping.ChildId,
                    Reason: "CHILD_SID_ENFORCED"),
                SidAccountRole.Guest => new SidRoutingDecision(
                    mapping.Sid,
                    mapping.Role,
                    IsEnforced: true,
                    ChildId: null,
                    Reason: "GUEST_ACCOUNT_RESTRICTED"),
                _ => new SidRoutingDecision(
                    mapping.Sid,
                    mapping.Role,
                    IsEnforced: mapping.IsEnforced,
                    ChildId: mapping.ChildId,
                    Reason: "UNKNOWN_SID_POLICY")
            };
        }

        // Built-in Guest RID (-501) is always restricted if encountered.
        if (sid.EndsWith("-501", StringComparison.Ordinal))
        {
            return new SidRoutingDecision(sid, SidAccountRole.Guest, true, null, "GUEST_RID_RESTRICTED");
        }

        return new SidRoutingDecision(sid, SidAccountRole.Unknown, true, null, "UNMAPPED_SID_FAIL_CLOSED");
    }

    /// <summary>
    /// Validates basic Windows Security Identifier string syntax (<c>S-1-...</c>).
    /// </summary>
    public static bool IsValidSidFormat(string sid)
    {
        if (string.IsNullOrWhiteSpace(sid) || !sid.StartsWith("S-1-", StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        string[] parts = sid.Split('-');
        if (parts.Length < 4)
        {
            return false;
        }

        for (int i = 2; i < parts.Length; i++)
        {
            if (!ulong.TryParse(parts[i], out _))
            {
                return false;
            }
        }

        return true;
    }
}
