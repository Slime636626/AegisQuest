using CommunityToolkit.Mvvm.ComponentModel;

namespace AegisQuest.Desktop.Models;

/// <summary>
/// Top-level workspace modes supported by the native AegisQuest desktop app.
/// </summary>
public enum AppMode
{
    Onboarding,
    ChildMode,
    ParentCenter
}

/// <summary>
/// Supported UI languages for AegisQuest.
/// </summary>
public enum AppLanguage
{
    Sk,
    En
}

/// <summary>
/// Lifecycle status of a quest assigned to a child.
/// </summary>
public enum QuestStatus
{
    Available,
    PendingApproval,
    Approved,
    Rejected
}

/// <summary>
/// Represents an authenticated parent session returned by Firebase Auth REST API.
/// </summary>
public sealed record AuthSession(
    string LocalId,
    string Email,
    string IdToken,
    string RefreshToken,
    DateTimeOffset ExpiresAtUtc);

/// <summary>
/// Outcome of an authentication attempt against Firebase Auth.
/// </summary>
public sealed record AuthResult(
    bool Succeeded,
    AuthSession? Session = null,
    string? ErrorCode = null,
    string? ErrorMessage = null);

/// <summary>
/// Proof file selected by the child using the native OS file picker.
/// </summary>
public sealed record SelectedProofPhoto(
    string FileName,
    string FilePath,
    byte[] Bytes);

/// <summary>
/// Result of validating a quest submission against mandatory photo proof rules.
/// </summary>
public sealed record ProofValidationResult(
    bool IsValid,
    string? ErrorCode = null,
    string? ErrorMessage = null);

/// <summary>
/// Status snapshot returned by the local Windows/Linux enforcement daemon bridge.
/// </summary>
public sealed record AgentBridgeStatus(
    bool IsReachable,
    bool IsEnforced,
    string Message,
    int? Uid = null,
    DateTimeOffset? CheckedAtUtc = null);

/// <summary>
/// Represents a real child profile created by the parent (never pre-seeded with fake data).
/// </summary>
public sealed partial class ChildProfile : ObservableObject
{
    /// <summary>Unique identifier of the child profile.</summary>
    public required string Id { get; init; }

    /// <summary>Display name entered by the parent.</summary>
    [ObservableProperty]
    public partial string DisplayName { get; set; } = string.Empty;

    /// <summary>Age entered by the parent.</summary>
    [ObservableProperty]
    public partial int Age { get; set; }

    /// <summary>Daily screen time limit in minutes.</summary>
    [ObservableProperty]
    public partial int DailyLimitMinutes { get; set; } = 90;

    /// <summary>Remaining screen time today in minutes.</summary>
    [ObservableProperty]
    public partial int RemainingMinutesToday { get; set; } = 90;

    /// <summary>Current RPG level earned by completing quests.</summary>
    [ObservableProperty]
    public partial int Level { get; set; } = 1;

    /// <summary>Current experience points toward the next level.</summary>
    [ObservableProperty]
    public partial int Xp { get; set; }

    /// <summary>Current spendable coins for the reward shop.</summary>
    [ObservableProperty]
    public partial int Coins { get; set; }

    /// <summary>Current daily streak in days.</summary>
    [ObservableProperty]
    public partial int StreakDays { get; set; }
}

/// <summary>
/// Represents an allowed app or website rule configured by the parent.
/// </summary>
public sealed partial class AppAccessRule : ObservableObject
{
    /// <summary>Unique identifier of the rule.</summary>
    public required string Id { get; init; }

    /// <summary>Human-friendly app or site name.</summary>
    [ObservableProperty]
    public partial string Name { get; set; } = string.Empty;

    /// <summary>Category shown to the child (e.g. Hry, Učenie, Video).</summary>
    [ObservableProperty]
    public partial string Category { get; set; } = string.Empty;

    /// <summary>Domain or executable pattern enforced by the parent.</summary>
    [ObservableProperty]
    public partial string TargetPattern { get; set; } = string.Empty;

    /// <summary>Whether the app or website is currently allowed.</summary>
    [ObservableProperty]
    public partial bool IsAllowed { get; set; } = true;

    /// <summary>Optional daily minute limit for this specific app or site.</summary>
    [ObservableProperty]
    public partial int DailyMinutes { get; set; } = 60;
}

/// <summary>
/// Represents a quest created by the parent for the child to complete.
/// </summary>
public sealed partial class QuestItem : ObservableObject
{
    /// <summary>Unique identifier of the quest.</summary>
    public required string Id { get; init; }

    /// <summary>Short title shown on the quest card.</summary>
    [ObservableProperty]
    public partial string Title { get; set; } = string.Empty;

    /// <summary>Simple instructions describing what needs to be done.</summary>
    [ObservableProperty]
    public partial string Description { get; set; } = string.Empty;

    /// <summary>XP awarded when approved.</summary>
    [ObservableProperty]
    public partial int RewardXp { get; set; } = 50;

    /// <summary>Coins awarded when approved.</summary>
    [ObservableProperty]
    public partial int RewardCoins { get; set; } = 20;

    /// <summary>Bonus screen-time minutes awarded when approved.</summary>
    [ObservableProperty]
    public partial int BonusMinutes { get; set; } = 15;

    /// <summary>When true, the child must attach a real photo before submitting.</summary>
    [ObservableProperty]
    public partial bool RequiresPhotoProof { get; set; } = true;

    /// <summary>Current quest lifecycle state.</summary>
    [ObservableProperty]
    public partial QuestStatus Status { get; set; } = QuestStatus.Available;

    /// <summary>Filename of the attached photo proof, if any.</summary>
    [ObservableProperty]
    public partial string? ProofFileName { get; set; }

    /// <summary>Local file path of the attached photo proof, if any.</summary>
    [ObservableProperty]
    public partial string? ProofFilePath { get; set; }

    /// <summary>Raw bytes of the attached photo proof (in-memory for validation).</summary>
    public byte[]? ProofBytes { get; set; }

    /// <summary>Timestamp when the quest was submitted for approval.</summary>
    public DateTimeOffset? SubmittedAtUtc { get; set; }
}

/// <summary>
/// Represents a reward that the child can redeem with earned coins.
/// </summary>
public sealed partial class RewardShopItem : ObservableObject
{
    /// <summary>Unique identifier of the reward.</summary>
    public required string Id { get; init; }

    /// <summary>Title of the reward.</summary>
    [ObservableProperty]
    public partial string Title { get; set; } = string.Empty;

    /// <summary>Coin cost required to redeem.</summary>
    [ObservableProperty]
    public partial int CostCoins { get; set; } = 50;

    /// <summary>Optional extra minutes granted when redeemed.</summary>
    [ObservableProperty]
    public partial int ExtraMinutes { get; set; } = 30;
}

/// <summary>
/// Represents a time-extension or app request sent by the child to the parent.
/// </summary>
public sealed class ParentRequestItem
{
    /// <summary>Unique identifier of the request.</summary>
    public required string Id { get; init; }

    /// <summary>Name of the child who made the request.</summary>
    public required string ChildName { get; init; }

    /// <summary>Human-readable message describing what the child asked for.</summary>
    public required string Message { get; init; }

    /// <summary>Creation timestamp in UTC.</summary>
    public DateTimeOffset CreatedAtUtc { get; init; } = DateTimeOffset.UtcNow;

    /// <summary>Whether the request has already been handled by a parent.</summary>
    public bool IsResolved { get; set; }
}

/// <summary>
/// Persisted local workspace state. Initially empty until a real family is created or paired.
/// </summary>
public sealed class FamilyWorkspaceState
{
    public string? FamilyId { get; set; }
    public string? FamilyName { get; set; }
    public string? ParentEmail { get; set; }
    public string? ParentPinHash { get; set; }
    public string? PairingCode { get; set; }
    public bool IsPairedChildDevice { get; set; }
    public AppLanguage Language { get; set; } = AppLanguage.Sk;
    public int GlobalDailyBudgetMinutes { get; set; } = 120;
    public string BedtimeStart { get; set; } = "21:00";
    public string BedtimeEnd { get; set; } = "07:00";
    public List<ChildProfile> Children { get; set; } = [];
    public List<AppAccessRule> AppRules { get; set; } = [];
    public List<QuestItem> Quests { get; set; } = [];
    public List<RewardShopItem> Rewards { get; set; } = [];
    public List<ParentRequestItem> PendingRequests { get; set; } = [];
}
