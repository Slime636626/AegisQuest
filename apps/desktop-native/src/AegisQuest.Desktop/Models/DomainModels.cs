using CommunityToolkit.Mvvm.ComponentModel;

namespace AegisQuest.Desktop.Models;

/// <summary>
/// Theme preference: follows system OS theme by default, or locks Light / Dark.
/// </summary>
public enum ThemePreference
{
    System,
    Light,
    Dark
}

/// <summary>
/// Device role selected during the install wizard.
/// </summary>
public enum DeviceRole
{
    Unconfigured,
    ParentOnlyDevice,
    ChildDevice
}

/// <summary>
/// Audit trail entry recording which parent performed an approval or policy change.
/// </summary>
public sealed record ParentAuditEntry(
    string Id,
    string ActorEmail,
    string ChildId,
    string ChildName,
    string ActionType,
    string SummarySk,
    string AuthMethod,
    DateTimeOffset TimestampUtc);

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
/// Smart app categories distinguishing video games from educational and utility apps.
/// </summary>
public enum AppCategory
{
    VideoGames,
    Educational,
    Social,
    VideoMedia,
    Browsers,
    ToolsCreativity,
    Other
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
/// Cosmetic equipment slots for the Habitica-style hero avatar.
/// </summary>
public enum CosmeticSlot
{
    Hat,
    Outfit,
    Pet,
    Aura
}

/// <summary>
/// Base hero class chosen by the child.
/// </summary>
public enum HeroClass
{
    Explorer,
    Knight,
    Mage,
    Astronaut
}

/// <summary>
/// Type of habit or goal tracked by the child and parent.
/// </summary>
public enum HabitKind
{
    Habit,
    Goal
}

/// <summary>
/// Author role determining whether a child may delete a habit.
/// </summary>
public enum CreatedByRole
{
    Child,
    Parent
}

/// <summary>
/// Tracking mode for a habit (simple check, counter, or timer minutes).
/// </summary>
public enum HabitTrackingMode
{
    SimpleCheck,
    Counter,
    TimerMinutes
}

/// <summary>
/// Parent valuation status for child-proposed habits and goals.
/// </summary>
public enum ValuationStatus
{
    PendingParentValuation,
    ValuedWithCoins,
    TrackingOnly
}

/// <summary>
/// A cosmetic item purchasable with earned coins (never real money), with optional RPG perks.
/// </summary>
public sealed record CosmeticItem(
    string Id,
    CosmeticSlot Slot,
    string NameSk,
    string NameEn,
    int CostCoins,
    string Icon,
    string ColorHex,
    string PerkLabelSk = "",
    int CoinBonusPct = 0,
    int XpBonusPct = 0);

/// <summary>
/// Equipped cosmetics and ownership list for a child's hero avatar.
/// </summary>
public sealed partial class HeroAvatarConfig : ObservableObject
{
    [ObservableProperty]
    public partial HeroClass BaseClass { get; set; } = HeroClass.Explorer;

    [ObservableProperty]
    public partial string? EquippedHat { get; set; }

    [ObservableProperty]
    public partial string? EquippedOutfit { get; set; } = "outfit_explorer";

    [ObservableProperty]
    public partial string? EquippedPet { get; set; } = "pet_fox";

    [ObservableProperty]
    public partial string? EquippedAura { get; set; }

    public List<string> OwnedCosmeticIds { get; set; } = ["outfit_explorer", "pet_fox"];
}

/// <summary>
/// Represents a daily habit or goal tracked by the child (and optionally assigned by the parent).
/// </summary>
public sealed partial class HabitGoal : ObservableObject
{
    public required string Id { get; init; }

    [ObservableProperty]
    public partial string Title { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string Icon { get; set; } = "⭐";

    [ObservableProperty]
    public partial HabitKind Kind { get; set; } = HabitKind.Habit;

    [ObservableProperty]
    public partial HabitTrackingMode TrackingMode { get; set; } = HabitTrackingMode.SimpleCheck;

    [ObservableProperty]
    public partial ValuationStatus ValuationStatus { get; set; } = ValuationStatus.ValuedWithCoins;

    [ObservableProperty]
    public partial int TargetCount { get; set; } = 1;

    [ObservableProperty]
    public partial int ProgressToday { get; set; }

    [ObservableProperty]
    public partial string UnitLabel { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string DeadlineIso { get; set; } = string.Empty;

    [ObservableProperty]
    public partial int TargetPerWeek { get; set; } = 5;

    public List<string> CompletedDates { get; set; } = [];

    [ObservableProperty]
    public partial int StreakDays { get; set; }

    [ObservableProperty]
    public partial CreatedByRole CreatedBy { get; set; } = CreatedByRole.Child;

    [ObservableProperty]
    public partial string? ParentNote { get; set; }

    [ObservableProperty]
    public partial int RewardXp { get; set; } = 20;

    [ObservableProperty]
    public partial int RewardCoins { get; set; } = 10;

    public bool IsFromParent => CreatedBy == CreatedByRole.Parent;
    public bool CanChildDelete => CreatedBy == CreatedByRole.Child;
    public bool IsPendingValuation => ValuationStatus == ValuationStatus.PendingParentValuation;
    public string KindLabelSk => Kind == HabitKind.Goal ? "Cieľ" : "Návyk";
    public string BadgeText => IsPendingValuation
        ? "Čaká na ohodnotenie rodiča"
        : (ValuationStatus == ValuationStatus.TrackingOnly
            ? $"{KindLabelSk} · Len sledovanie"
            : (IsFromParent ? $"{KindLabelSk} · Od rodiča" : $"{KindLabelSk} · Môj"));
}

/// <summary>
/// A warm encouraging note sent directly from the parent to the child.
/// </summary>
public sealed partial class ParentMessage : ObservableObject
{
    public required string Id { get; init; }

    [ObservableProperty]
    public partial string Text { get; set; } = string.Empty;

    public DateTimeOffset CreatedAtUtc { get; init; } = DateTimeOffset.UtcNow;

    [ObservableProperty]
    public partial DateTimeOffset? AcknowledgedAtUtc { get; set; }

    public bool IsAcknowledged => AcknowledgedAtUtc.HasValue;
}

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

    /// <summary>Optional voluntary self-limit set by the child (strictly clamped to parent max).</summary>
    [ObservableProperty]
    public partial int? ChildSelfDailyLimitMinutes { get; set; }

    /// <summary>Remaining screen time today in minutes.</summary>
    [ObservableProperty]
    public partial int RemainingMinutesToday { get; set; } = 90;

    /// <summary>Exact elapsed seconds used today in Child Mode.</summary>
    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(RemainingClockDisplay))]
    public partial int UsedSecondsToday { get; set; }

    /// <summary>Formatted live remaining countdown (<c>XXm YYs</c>).</summary>
    public string RemainingClockDisplay
    {
        get
        {
            var limitSeconds = Math.Max(0, DailyLimitMinutes * 60);
            var remaining = Math.Max(0, limitSeconds - UsedSecondsToday);
            return $"{remaining / 60}m {remaining % 60:00}s";
        }
    }

    /// <summary>Current RPG level earned by completing quests.</summary>
    [ObservableProperty]
    public partial int Level { get; set; } = 1;

    /// <summary>Current experience points toward the next level.</summary>
    [ObservableProperty]
    public partial int Xp { get; set; }

    /// <summary>Current spendable parent-awarded Time Gems (💎) for real rewards & bonus time.</summary>
    [ObservableProperty]
    public partial int Coins { get; set; }

    /// <summary>Cosmetic Coins (🪙) earned freely from habits & mini-game, spent ONLY on cosmetics.</summary>
    [ObservableProperty]
    public partial int CosmeticGems { get; set; } = 50;

    /// <summary>Hero energy spent on interactive mini-games (default 2, max 10).</summary>
    [ObservableProperty]
    public partial int HeroEnergy { get; set; } = 2;

    /// <summary>Current daily streak in days.</summary>
    [ObservableProperty]
    public partial int StreakDays { get; set; }

    /// <summary>Habitica-style avatar & companion pet customization.</summary>
    public HeroAvatarConfig Avatar { get; set; } = new();
}

/// <summary>
/// Represents a tracked app or website rule configured by the parent,
/// including smart category tagging and color-coded remaining time helpers.
/// </summary>
public sealed partial class AppAccessRule : ObservableObject
{
    /// <summary>Unique identifier of the rule.</summary>
    public required string Id { get; init; }

    /// <summary>Human-friendly app or site name.</summary>
    [ObservableProperty]
    public partial string Name { get; set; } = string.Empty;

    /// <summary>Category shown to the child (e.g. Videohry, Edukatívne, Video a hudba).</summary>
    [ObservableProperty]
    public partial string Category { get; set; } = string.Empty;

    /// <summary>Smart classification category.</summary>
    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(CategoryLabelSk))]
    public partial AppCategory AppCategory { get; set; } = AppCategory.Other;

    /// <summary>Friendly tags describing the app (e.g. "Hra", "Online", "Škola").</summary>
    public List<string> Tags { get; set; } = [];

    /// <summary>Domain or executable pattern enforced by the parent.</summary>
    [ObservableProperty]
    public partial string TargetPattern { get; set; } = string.Empty;

    /// <summary>Whether the app or website is currently allowed.</summary>
    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(RemainingMinutes), nameof(RemainingRatio), nameof(RemainingPercent), nameof(TimeStatusColorHex), nameof(StatusDisplaySk))]
    public partial bool IsAllowed { get; set; } = true;

    /// <summary>Daily minute limit for this specific app or site (0 = blocked).</summary>
    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(RemainingMinutes), nameof(RemainingRatio), nameof(RemainingPercent), nameof(TimeStatusColorHex), nameof(StatusDisplaySk))]
    public partial int DailyMinutes { get; set; } = 60;

    /// <summary>Optional voluntary self-limit set by the child (never exceeds parent limit).</summary>
    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(RemainingMinutes), nameof(RemainingRatio), nameof(RemainingPercent), nameof(TimeStatusColorHex), nameof(StatusDisplaySk), nameof(HasChildSelfCap))]
    public partial int? ChildSelfCapMinutes { get; set; }

    /// <summary>True when the child set a stricter voluntary self-limit on this app.</summary>
    public bool HasChildSelfCap => ChildSelfCapMinutes.HasValue && (!IsAllowed || IsUnlimited || ChildSelfCapMinutes.Value < DailyMinutes);

    /// <summary>Minutes already spent in this app today.</summary>
    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(RemainingMinutes), nameof(RemainingRatio), nameof(RemainingPercent), nameof(TimeStatusColorHex), nameof(StatusDisplaySk))]
    public partial int UsedMinutesToday { get; set; }

    /// <summary>True when this app has no daily time cap (e.g. educational apps).</summary>
    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(RemainingMinutes), nameof(RemainingRatio), nameof(RemainingPercent), nameof(TimeStatusColorHex), nameof(StatusDisplaySk))]
    public partial bool IsUnlimited { get; set; }

    /// <summary>Formatted tags string for compact UI display.</summary>
    public string TagsSummary => Tags.Count == 0 ? CategoryLabelSk : string.Join(" · ", Tags);

    /// <summary>Slovak human-friendly label for <see cref="AppCategory"/>.</summary>
    public string CategoryLabelSk => AppCategory switch
    {
        AppCategory.VideoGames => "Videohry",
        AppCategory.Educational => "Edukatívne",
        AppCategory.Social => "Sociálne siete",
        AppCategory.VideoMedia => "Video a hudba",
        AppCategory.Browsers => "Prehliadače",
        AppCategory.ToolsCreativity => "Nástroje a tvorba",
        _ => "Ostatné"
    };

    /// <summary>Remaining minutes today (0 if blocked).</summary>
    public int RemainingMinutes => !IsAllowed
        ? 0
        : (IsUnlimited ? DailyMinutes : Math.Max(0, DailyMinutes - UsedMinutesToday));

    /// <summary>Remaining time ratio between 0.0 and 1.0 for progress bars.</summary>
    public double RemainingRatio
    {
        get
        {
            if (!IsAllowed) return 0.0;
            if (IsUnlimited) return 1.0;
            if (DailyMinutes <= 0) return 0.0;
            return Math.Clamp((double)RemainingMinutes / DailyMinutes, 0.0, 1.0);
        }
    }

    /// <summary>Remaining time percentage between 0 and 100.</summary>
    public double RemainingPercent => Math.Round(RemainingRatio * 100.0, 0);

    /// <summary>
    /// Color-coded status hex:
    /// <c>&gt;50%</c> green (<c>#22C55E</c>), <c>20–50%</c> gold/amber (<c>#EAB308</c>),
    /// <c>&lt;20%</c> or blocked red (<c>#EF4444</c>).
    /// </summary>
    public string TimeStatusColorHex
    {
        get
        {
            if (!IsAllowed || (!IsUnlimited && DailyMinutes <= 0)) return "#EF4444";
            if (IsUnlimited) return "#22C55E";
            if (RemainingRatio > 0.5) return "#22C55E";
            if (RemainingRatio >= 0.2) return "#EAB308";
            return "#EF4444";
        }
    }

    /// <summary>Kid-friendly status badge text.</summary>
    public string StatusDisplaySk => !IsAllowed || (!IsUnlimited && DailyMinutes <= 0)
        ? "Zamknutá"
        : (IsUnlimited ? "Bez limitu" : "Povolená");

    /// <summary>Kid-friendly remaining-time caption.</summary>
    public string RemainingDisplayText => !IsAllowed || (!IsUnlimited && DailyMinutes <= 0)
        ? "Zamknutá"
        : (IsUnlimited ? "Bez limitu" : $"Zostáva {RemainingMinutes} z {DailyMinutes} min");
}

/// <summary>
/// Per-category daily limit preset controlled by the parent.
/// </summary>
public sealed partial class CategoryLimit : ObservableObject
{
    /// <summary>Target smart category.</summary>
    public required AppCategory Category { get; init; }

    /// <summary>Human-friendly Slovak category label.</summary>
    [ObservableProperty]
    public partial string LabelSk { get; set; } = string.Empty;

    /// <summary>Daily limit in minutes (-1 = unlimited, 0 = blocked).</summary>
    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(LimitDisplayText))]
    public partial int DailyLimitMinutes { get; set; } = 60;

    /// <summary>Whether the entire category is currently blocked.</summary>
    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(LimitDisplayText))]
    public partial bool IsBlocked { get; set; }

    /// <summary>Formatted display string for the slider card.</summary>
    public string LimitDisplayText => IsBlocked || DailyLimitMinutes == 0
        ? "Blokované"
        : (DailyLimitMinutes < 0 ? "Bez limitu" : $"{DailyLimitMinutes} min / deň");
}

/// <summary>
/// Parent-configurable web safety & 1-tap service filter settings.
/// </summary>
public sealed partial class WebFilterSettings : ObservableObject
{
    /// <summary>Master Safe Web toggle.</summary>
    [ObservableProperty]
    public partial bool IsEnabled { get; set; } = true;

    /// <summary>Enforce SafeSearch on supported search engines.</summary>
    [ObservableProperty]
    public partial bool SafeSearchEnabled { get; set; } = true;

    /// <summary>Blocked service preset IDs (e.g. "tiktok", "youtube", "adult_18").</summary>
    public List<string> BlockedServices { get; set; } = [];

    /// <summary>Custom blocked domain names entered by the parent.</summary>
    public List<string> BlockedDomains { get; set; } = [];
}

/// <summary>
/// Categories of calendar holidays used by unified routines.
/// </summary>
public enum HolidayKind
{
    PublicHoliday,
    SchoolHoliday,
    FamilyVacation
}

/// <summary>
/// How a routine behaves on matching public or school holidays.
/// </summary>
public enum HolidayMatchRule
{
    Ignore,
    OnlyOn,
    SkipOn
}

/// <summary>
/// How a routine affects app categories while active.
/// </summary>
public enum RoutineCategoryMode
{
    None,
    Block,
    AllowOnly
}

/// <summary>
/// Represents a single public holiday, school break, or custom family vacation.
/// </summary>
public sealed record HolidayEntry(
    string Id,
    string Name,
    string StartDate,
    string EndDate,
    HolidayKind Kind,
    string CountryCode);

/// <summary>
/// Unified routine rule combining exact 7-day weekdays, time window, holidays,
/// location/place, quest/coin gates, and deep action controls.
/// </summary>
public sealed partial class RoutineRule : ObservableObject
{
    /// <summary>Unique identifier of the routine.</summary>
    public required string Id { get; init; }

    /// <summary>Short Slovak display name (e.g. "Škola", "Večierka").</summary>
    [ObservableProperty]
    public partial string Name { get; set; } = string.Empty;

    /// <summary>Optional short emoji or icon symbol.</summary>
    [ObservableProperty]
    public partial string Icon { get; set; } = "🛡️";

    /// <summary>Whether this routine is currently enabled.</summary>
    [ObservableProperty]
    public partial bool IsEnabled { get; set; } = true;

    /// <summary>Optional start time in HH:mm format.</summary>
    [ObservableProperty]
    public partial string StartTime { get; set; } = string.Empty;

    /// <summary>Optional end time in HH:mm format.</summary>
    [ObservableProperty]
    public partial string EndTime { get; set; } = string.Empty;

    /// <summary>Active days of week using <see cref="DayOfWeek"/> values (legacy/compat).</summary>
    public List<DayOfWeek> ActiveDays { get; set; } = [];

    /// <summary>Active ISO weekdays (1=Mon .. 7=Sun).</summary>
    public List<int> SelectedDays { get; set; } = [1, 2, 3, 4, 5, 6, 7];

    /// <summary>Rule for public/national holidays.</summary>
    [ObservableProperty]
    public partial HolidayMatchRule PublicHolidayRule { get; set; } = HolidayMatchRule.Ignore;

    /// <summary>Rule for school breaks and family vacations.</summary>
    [ObservableProperty]
    public partial HolidayMatchRule SchoolHolidayRule { get; set; } = HolidayMatchRule.Ignore;

    /// <summary>Optional place/zone name (e.g. "Škola", "Doma").</summary>
    [ObservableProperty]
    public partial string PlaceName { get; set; } = string.Empty;

    /// <summary>True when triggered on entering the place, false when leaving.</summary>
    [ObservableProperty]
    public partial bool TriggerOnEnter { get; set; } = true;

    /// <summary>Optional quest requirement label (e.g. "Splň domácu úlohu").</summary>
    [ObservableProperty]
    public partial string QuestCondition { get; set; } = string.Empty;

    /// <summary>Minimum completed quests today required to unlock/trigger.</summary>
    [ObservableProperty]
    public partial int MinCompletedQuests { get; set; }

    /// <summary>Minimum coins required to unlock/trigger.</summary>
    [ObservableProperty]
    public partial int MinCoins { get; set; }

    /// <summary>Whether the routine blocks selected categories or allows only them.</summary>
    [ObservableProperty]
    public partial RoutineCategoryMode CategoryMode { get; set; } = RoutineCategoryMode.Block;

    /// <summary>Categories blocked or exclusively allowed while this routine is active.</summary>
    public List<AppCategory> BlockedCategories { get; set; } = [];

    /// <summary>Target categories paired with <see cref="CategoryMode"/>.</summary>
    public List<AppCategory> TargetCategories { get; set; } = [];

    /// <summary>Optional category whose daily limit is overridden by this routine.</summary>
    [ObservableProperty]
    public partial AppCategory? OverrideCategory { get; set; }

    /// <summary>Override daily minute limit for <see cref="OverrideCategory"/> (-1 = unlimited).</summary>
    [ObservableProperty]
    public partial int? OverrideCategoryLimitMinutes { get; set; }

    /// <summary>Specific app executable patterns or packages blocked by this routine.</summary>
    public List<string> BlockedPackages { get; set; } = [];

    /// <summary>Specific web service preset IDs blocked by this routine.</summary>
    public List<string> BlockedWebServices { get; set; } = [];

    /// <summary>Bonus screen-time minutes granted when active/unlocked.</summary>
    [ObservableProperty]
    public partial int BonusMinutes { get; set; }

    /// <summary>Bonus coins granted when active/unlocked.</summary>
    [ObservableProperty]
    public partial int BonusCoins { get; set; }

    /// <summary>Short human-friendly summary of conditions.</summary>
    public string ConditionSummary
    {
        get
        {
            var parts = new List<string>();
            if (!string.IsNullOrWhiteSpace(StartTime) && !string.IsNullOrWhiteSpace(EndTime))
                parts.Add($"{StartTime}–{EndTime}");
            if (SelectedDays.Count is > 0 and < 7)
                parts.Add(string.Join(" ", SelectedDays.OrderBy(d => d).Select(d => d switch
                {
                    1 => "Po", 2 => "Ut", 3 => "St", 4 => "Št", 5 => "Pi", 6 => "So", 7 => "Ne", _ => ""
                })));
            if (PublicHolidayRule == HolidayMatchRule.SkipOn || SchoolHolidayRule == HolidayMatchRule.SkipOn)
                parts.Add("Bez sviatkov/prázdnin");
            if (PublicHolidayRule == HolidayMatchRule.OnlyOn)
                parts.Add("Len sviatky");
            if (SchoolHolidayRule == HolidayMatchRule.OnlyOn)
                parts.Add("Len prázdniny");
            if (!string.IsNullOrWhiteSpace(PlaceName))
                parts.Add(PlaceName);
            if (!string.IsNullOrWhiteSpace(QuestCondition))
                parts.Add(QuestCondition);
            if (BonusMinutes > 0)
                parts.Add($"+{BonusMinutes} min");
            return parts.Count == 0 ? "Vždy aktívna" : string.Join(" · ", parts);
        }
    }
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

    /// <summary>Optional target app executable/pattern (<c>null</c> means Daily Limit).</summary>
    public string? TargetAppPattern { get; init; }

    /// <summary>Optional human-friendly target app label (<c>null</c> means Daily Limit).</summary>
    public string? TargetAppLabel { get; init; }

    /// <summary>Number of extra minutes requested by the child.</summary>
    public int RequestedMinutes { get; init; } = 15;

    /// <summary>Human-readable message describing what the child asked for.</summary>
    public required string Message { get; init; }

    /// <summary>Creation timestamp in UTC.</summary>
    public DateTimeOffset CreatedAtUtc { get; init; } = DateTimeOffset.UtcNow;

    /// <summary>Whether the request has already been handled by a parent.</summary>
    public bool IsResolved { get; set; }

    /// <summary>Compact header showing child name, requested minutes, and target.</summary>
    public string HeaderSummary => $"{ChildName} žiada o +{RequestedMinutes} min ({TargetAppLabel ?? "Denný limit"})";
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
    public string? TotpSecret { get; set; }
    public DeviceRole DeviceRole { get; set; } = DeviceRole.Unconfigured;
    public List<string> CoParentEmails { get; set; } = [];
    public List<ParentAuditEntry> AuditLog { get; set; } = [];
    public string? PairingCode { get; set; }
    public bool IsPairedChildDevice { get; set; }
    public AppLanguage Language { get; set; } = AppLanguage.Sk;
    public ThemePreference ThemePreference { get; set; } = ThemePreference.System;
    public int GlobalDailyBudgetMinutes { get; set; } = 120;
    public string BedtimeStart { get; set; } = "21:00";
    public string BedtimeEnd { get; set; } = "07:00";
    public List<ChildProfile> Children { get; set; } = [];
    public List<AppAccessRule> AppRules { get; set; } = [];
    public List<CategoryLimit> CategoryLimits { get; set; } = [];
    public WebFilterSettings WebFilter { get; set; } = new();
    public List<RoutineRule> Routines { get; set; } = [];
    public string CountryCode { get; set; } = "SK";
    public List<HolidayEntry> Holidays { get; set; } = [];
    public List<QuestItem> Quests { get; set; } = [];
    public List<HabitGoal> Habits { get; set; } = [];
    public List<ParentMessage> ParentMessages { get; set; } = [];
    public List<RewardShopItem> Rewards { get; set; } = [];
    public bool DeveloperMode { get; set; }
    public List<ParentRequestItem> PendingRequests { get; set; } = [];
}
