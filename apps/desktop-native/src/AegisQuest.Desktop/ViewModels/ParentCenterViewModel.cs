using System.Collections.ObjectModel;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;

namespace AegisQuest.Desktop.ViewModels;

/// <summary>
/// Active tab in the Parent Control Center.
/// </summary>
public enum ParentTab
{
    TimePools,
    AppsAndWeb,
    Routines,
    Quests,
    Approvals,
    RewardShop,
    Settings
}

/// <summary>
/// Represents a 1-tap web service preset toggle in Parent Center.
/// </summary>
public sealed partial class WebServicePreset : ObservableObject
{
    public required string Id { get; init; }
    public required string Label { get; init; }

    [ObservableProperty]
    public partial bool IsBlocked { get; set; }
}

/// <summary>
/// An actionable item shown in the Ctrl+K Quick Command Palette.
/// </summary>
public sealed record CommandPaletteItem(
    string Id,
    string Label,
    string Category,
    Action Execute);

/// <summary>
/// Projected horizontal bar segment for the 24h routine timeline (00:00–24:00).
/// </summary>
public sealed record RoutineTimelineSegment(
    string Name,
    string Icon,
    string WindowLabel,
    double StartFraction,
    double WidthFraction,
    string ColorHex);

/// <summary>
/// ViewModel for the Parent Control Center managing Time Pools, Smart Apps/Web Filters,
/// Unified Routines, Quests (with mandatory photo proof toggle), Approvals, Reward Shop, and Settings.
/// </summary>
public sealed partial class ParentCenterViewModel(
    ILocalAgentBridgeClient agentBridge,
    IInstalledAppsScanner installedAppsScanner,
    Action onSwitchToChildMode,
    Action onSignOut,
    Action onStateChanged) : ObservableObject
{
    private readonly ILocalAgentBridgeClient _agentBridge = agentBridge ?? throw new ArgumentNullException(nameof(agentBridge));
    private readonly IInstalledAppsScanner _installedAppsScanner = installedAppsScanner ?? throw new ArgumentNullException(nameof(installedAppsScanner));
    private readonly Action _onSwitchToChildMode = onSwitchToChildMode ?? throw new ArgumentNullException(nameof(onSwitchToChildMode));
    private readonly Action _onSignOut = onSignOut ?? throw new ArgumentNullException(nameof(onSignOut));
    private readonly Action _onStateChanged = onStateChanged ?? throw new ArgumentNullException(nameof(onStateChanged));

    [ObservableProperty]
    public partial ParentTab SelectedTab { get; set; } = ParentTab.TimePools;

    [ObservableProperty]
    public partial AppLanguage Language { get; set; } = AppLanguage.Sk;

    [ObservableProperty]
    public partial ThemePreference ThemePreference { get; set; } = ThemePreference.System;

    [RelayCommand]
    private void SetThemeSystem() => ApplyThemePreference(ThemePreference.System);

    [RelayCommand]
    private void SetThemeLight() => ApplyThemePreference(ThemePreference.Light);

    [RelayCommand]
    private void SetThemeDark() => ApplyThemePreference(ThemePreference.Dark);

    private void ApplyThemePreference(ThemePreference preference)
    {
        ThemePreference = preference;
        App.ApplyTheme(preference);
        StatusMessage = preference switch
        {
            ThemePreference.Light => "Vzhľad: Svetlý",
            ThemePreference.Dark => "Vzhľad: Tmavý",
            _ => "Vzhľad: Systém"
        };
        _onStateChanged();
    }

    [ObservableProperty]
    public partial string FamilyName { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string ParentEmail { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string PairingCode { get; set; } = string.Empty;

    [ObservableProperty]
    public partial int GlobalDailyBudgetMinutes { get; set; } = 120;

    [ObservableProperty]
    public partial string BedtimeStart { get; set; } = "21:00";

    [ObservableProperty]
    public partial string BedtimeEnd { get; set; } = "07:00";

    // Web filter controls
    [ObservableProperty]
    public partial bool IsWebFilterEnabled { get; set; } = true;

    [ObservableProperty]
    public partial bool IsSafeSearchEnabled { get; set; } = true;

    [ObservableProperty]
    public partial string NewBlockedDomain { get; set; } = string.Empty;

    // New child form
    [ObservableProperty]
    public partial string NewChildName { get; set; } = string.Empty;

    [ObservableProperty]
    public partial int NewChildAge { get; set; } = 9;

    [ObservableProperty]
    public partial int NewChildLimitMinutes { get; set; } = 90;

    // New app/web rule form
    [ObservableProperty]
    public partial string NewAppName { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string NewAppCategory { get; set; } = "Videohry";

    [ObservableProperty]
    public partial string NewAppPattern { get; set; } = string.Empty;

    [ObservableProperty]
    public partial bool NewAppIsAllowed { get; set; } = true;

    [ObservableProperty]
    public partial int NewAppDailyMinutes { get; set; } = 60;

    // New quest form
    [ObservableProperty]
    public partial string NewQuestTitle { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string NewQuestDescription { get; set; } = string.Empty;

    [ObservableProperty]
    public partial int NewQuestXp { get; set; } = 50;

    [ObservableProperty]
    public partial int NewQuestCoins { get; set; } = 20;

    [ObservableProperty]
    public partial int NewQuestBonusMinutes { get; set; } = 15;

    [ObservableProperty]
    public partial bool NewQuestRequiresPhotoProof { get; set; } = true;

    // New / Edit reward form
    [ObservableProperty]
    public partial string NewRewardTitle { get; set; } = string.Empty;

    [ObservableProperty]
    public partial int NewRewardCostCoins { get; set; } = 50;

    [ObservableProperty]
    public partial int NewRewardExtraMinutes { get; set; } = 30;

    [ObservableProperty]
    public partial string? EditingRewardId { get; set; }

    public bool IsEditingReward => !string.IsNullOrWhiteSpace(EditingRewardId);
    public string RewardSubmitButtonText => IsEditingReward ? "Uložiť zmeny" : "Pridať";

    partial void OnEditingRewardIdChanged(string? value)
    {
        OnPropertyChanged(nameof(IsEditingReward));
        OnPropertyChanged(nameof(RewardSubmitButtonText));
    }

    // Developer Mode toggle (OFF by default; unlocked only via hidden 7-tap passkey gate)
    private readonly DeveloperModeGate.TapUnlockDetector _devTapDetector = new();
    private readonly DeveloperModeGate.UnlockAttemptGuard _devAttemptGuard = new();

    [ObservableProperty]
    public partial bool IsSubmitting { get; set; }

    [ObservableProperty]
    public partial bool IsDeveloperMode { get; set; }

    [ObservableProperty]
    public partial bool IsDevUnlockPromptVisible { get; set; }

    [ObservableProperty]
    public partial string DevPasskeyInput { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string DevPasskeyError { get; set; } = string.Empty;

    [RelayCommand]
    private void RegisterVersionTap()
    {
        if (IsDeveloperMode)
            return;

        if (_devTapDetector.RegisterTap(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()))
        {
            DevPasskeyInput = string.Empty;
            DevPasskeyError = string.Empty;
            IsDevUnlockPromptVisible = true;
        }
    }

    [RelayCommand]
    private void SubmitDevPasskey()
    {
        var nowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        var expected = DeveloperModeGate.ResolveExpectedHash();
        var result = _devAttemptGuard.Verify(DevPasskeyInput, expected, nowMs);

        switch (result)
        {
            case DevUnlockResult.Unlocked:
                IsDeveloperMode = true;
                IsDevUnlockPromptVisible = false;
                DevPasskeyInput = string.Empty;
                DevPasskeyError = string.Empty;
                _onStateChanged();
                break;
            case DevUnlockResult.Invalid inv:
                DevPasskeyError = $"Nesprávny kľúč. Zostáva pokusov: {inv.AttemptsRemaining}.";
                break;
            case DevUnlockResult.LockedOut lockOut:
                DevPasskeyError = $"Príliš veľa pokusov. Skúste to znova o {lockOut.RemainingSeconds} s.";
                break;
        }
    }

    [RelayCommand]
    private void CancelDevUnlock()
    {
        IsDevUnlockPromptVisible = false;
        DevPasskeyInput = string.Empty;
        DevPasskeyError = string.Empty;
    }

    [RelayCommand]
    private void LockDeveloperMode()
    {
        IsDeveloperMode = false;
        IsDevUnlockPromptVisible = false;
        DevPasskeyInput = string.Empty;
        DevPasskeyError = string.Empty;
        _onStateChanged();
    }

    // Parent-to-child note & parent habits
    [ObservableProperty]
    public partial string NewParentMessageText { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string NewParentHabitTitle { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string NewParentHabitNote { get; set; } = string.Empty;

    [ObservableProperty]
    public partial int NewParentHabitXp { get; set; } = 25;

    [ObservableProperty]
    public partial int NewParentHabitCoins { get; set; } = 15;

    // Multi-parent, DeviceRole & 5-minute offline TOTP
    [ObservableProperty]
    public partial bool IsParentOnlyDevice { get; set; }

    [ObservableProperty]
    public partial string TotpSecret { get; set; } = TotpAuthenticator.GenerateSecretBase32();

    [ObservableProperty]
    public partial string CurrentTotpCode { get; set; } = "000000";

    [ObservableProperty]
    public partial long TotpSecondsRemaining { get; set; } = TotpAuthenticator.DefaultPeriodSeconds;

    [ObservableProperty]
    public partial string NewCoParentEmail { get; set; } = string.Empty;

    public ObservableCollection<string> CoParentEmails { get; } = [];
    public ObservableCollection<ParentAuditEntry> AuditLog { get; } = [];

    public bool ShowChildModeButton => !IsParentOnlyDevice;
    public bool ShowParentNotificationBanner => IsParentOnlyDevice && PendingRequests.Any(r => !r.IsResolved);
    public string TotpCountdownText => $"Platný ešte {TotpSecondsRemaining} s";
    public string TotpOtpAuthUri => TotpAuthenticator.BuildOtpAuthUri(
        TotpSecret,
        string.IsNullOrWhiteSpace(ParentEmail) ? "rodina" : ParentEmail);

    partial void OnIsParentOnlyDeviceChanged(bool value)
    {
        OnPropertyChanged(nameof(ShowChildModeButton));
        OnPropertyChanged(nameof(ShowParentNotificationBanner));
    }
    partial void OnTotpSecondsRemainingChanged(long value) => OnPropertyChanged(nameof(TotpCountdownText));
    partial void OnTotpSecretChanged(string value) => RefreshTotp();

    [RelayCommand]
    private void RefreshTotp()
    {
        if (string.IsNullOrWhiteSpace(TotpSecret))
            TotpSecret = TotpAuthenticator.GenerateSecretBase32();

        CurrentTotpCode = TotpAuthenticator.GenerateCode(TotpSecret);
        TotpSecondsRemaining = TotpAuthenticator.SecondsRemainingInWindow();
        OnPropertyChanged(nameof(TotpOtpAuthUri));
    }

    [RelayCommand]
    private void AddCoParent()
    {
        var email = NewCoParentEmail.Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(email) || !email.Contains('@'))
            return;

        if (!CoParentEmails.Contains(email, StringComparer.OrdinalIgnoreCase))
        {
            CoParentEmails.Add(email);
            RecordAudit("CO_PARENT_ADDED", $"Pridaný spolurodič: {email}");
        }

        NewCoParentEmail = string.Empty;
        _onStateChanged();
    }

    [RelayCommand]
    private void RemoveCoParent(string? email)
    {
        if (string.IsNullOrWhiteSpace(email))
            return;

        CoParentEmails.Remove(email);
        RecordAudit("CO_PARENT_REMOVED", $"Odobraný spolurodič: {email}");
        _onStateChanged();
    }

    [RelayCommand]
    private void GrantCoins10() => GrantCoinsToActiveChild(10);

    [RelayCommand]
    private void GrantCoins25() => GrantCoinsToActiveChild(25);

    private void GrantCoinsToActiveChild(int amount)
    {
        var child = Children.FirstOrDefault();
        if (child is null)
            return;

        child.Coins += amount;
        RecordAudit("COINS_GRANTED", $"Pridaných +{amount} Time Gems od rodiča pre {child.DisplayName}.", child.Id, child.DisplayName);
        StatusMessage = $"+{amount} Time Gems od rodiča pre {child.DisplayName}.";
        _onStateChanged();
    }

    public void RecordAudit(string actionType, string summarySk, string childId = "", string childName = "", string authMethod = "ACCOUNT")
    {
        AuditLog.Insert(0, new ParentAuditEntry(
            Id: Guid.NewGuid().ToString("N"),
            ActorEmail: string.IsNullOrWhiteSpace(ParentEmail) ? "rodič" : ParentEmail,
            ChildId: childId,
            ChildName: childName,
            ActionType: actionType,
            SummarySk: summarySk,
            AuthMethod: authMethod,
            TimestampUtc: DateTimeOffset.UtcNow));
    }

    // Status & agent bridge health
    [ObservableProperty]
    public partial string StatusMessage { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string BridgeStatusText { get; set; } = "Stav ochrany ešte nebol overený.";

    [ObservableProperty]
    public partial bool IsBridgeOnline { get; set; }

    // Holidays calendar state
    [ObservableProperty]
    public partial string SelectedCountryCode { get; set; } = "SK";

    [ObservableProperty]
    public partial string HolidaysStatusText { get; set; } = "Sviatky ešte neboli načítané.";

    // Full Routine Editor state
    [ObservableProperty]
    public partial bool IsRoutineEditorOpen { get; set; }

    [ObservableProperty]
    public partial bool IsAdvancedRoutineEditorExpanded { get; set; }

    [ObservableProperty]
    public partial string? EditingRoutineId { get; set; }

    [ObservableProperty]
    public partial string EditorRoutineName { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string EditorRoutineIcon { get; set; } = "🛡️";

    [ObservableProperty]
    public partial bool EditorRoutineEnabled { get; set; } = true;

    [ObservableProperty]
    public partial string EditorStartTime { get; set; } = "08:00";

    [ObservableProperty]
    public partial string EditorEndTime { get; set; } = "14:00";

    [ObservableProperty]
    public partial bool EditorDayMon { get; set; } = true;

    [ObservableProperty]
    public partial bool EditorDayTue { get; set; } = true;

    [ObservableProperty]
    public partial bool EditorDayWed { get; set; } = true;

    [ObservableProperty]
    public partial bool EditorDayThu { get; set; } = true;

    [ObservableProperty]
    public partial bool EditorDayFri { get; set; } = true;

    [ObservableProperty]
    public partial bool EditorDaySat { get; set; }

    [ObservableProperty]
    public partial bool EditorDaySun { get; set; }

    [ObservableProperty]
    public partial HolidayMatchRule EditorPublicHolidayRule { get; set; } = HolidayMatchRule.Ignore;

    [ObservableProperty]
    public partial HolidayMatchRule EditorSchoolHolidayRule { get; set; } = HolidayMatchRule.Ignore;

    [ObservableProperty]
    public partial string EditorPlaceName { get; set; } = string.Empty;

    [ObservableProperty]
    public partial bool EditorTriggerOnEnter { get; set; } = true;

    [ObservableProperty]
    public partial int EditorMinCompletedQuests { get; set; }

    [ObservableProperty]
    public partial int EditorMinCoins { get; set; }

    [ObservableProperty]
    public partial RoutineCategoryMode EditorCategoryMode { get; set; } = RoutineCategoryMode.Block;

    [ObservableProperty]
    public partial int EditorBonusMinutes { get; set; }

    [ObservableProperty]
    public partial int EditorBonusCoins { get; set; }

    public ObservableCollection<HolidayEntry> Holidays { get; } = [];
    public IReadOnlyList<string> AvailableCountryCodes { get; } = [.. HolidayCalendarService.SupportedCountries.Select(c => c.Code)];
    public IReadOnlyList<HolidayMatchRule> HolidayRuleOptions { get; } = [HolidayMatchRule.Ignore, HolidayMatchRule.OnlyOn, HolidayMatchRule.SkipOn];
    public IReadOnlyList<RoutineCategoryMode> CategoryModeOptions { get; } = [RoutineCategoryMode.None, RoutineCategoryMode.Block, RoutineCategoryMode.AllowOnly];

    public string RoutineEditorTitle => string.IsNullOrWhiteSpace(EditingRoutineId) ? "Nová rutina" : "Upraviť rutinu";

    public string AdvancedSummaryText
    {
        get
        {
            var parts = new List<string>();
            if (EditorPublicHolidayRule == HolidayMatchRule.SkipOn || EditorSchoolHolidayRule == HolidayMatchRule.SkipOn)
                parts.Add("Preskočiť prázdniny");
            else if (EditorSchoolHolidayRule == HolidayMatchRule.OnlyOn)
                parts.Add("Len prázdniny");
            else if (EditorPublicHolidayRule == HolidayMatchRule.OnlyOn)
                parts.Add("Len sviatky");

            if (!string.IsNullOrWhiteSpace(EditorPlaceName))
                parts.Add($"Miesto: {EditorPlaceName}");
            if (EditorMinCompletedQuests > 0)
                parts.Add($"Úlohy: {EditorMinCompletedQuests}");
            if (EditorBonusMinutes > 0)
                parts.Add($"+{EditorBonusMinutes} min");
            if (EditorBonusCoins > 0)
                parts.Add($"+{EditorBonusCoins} mincí");

            return parts.Count == 0
                ? "Sviatky · Miesto · Úlohy · Kategórie · Odmeny"
                : string.Join(" · ", parts);
        }
    }

    partial void OnEditingRoutineIdChanged(string? value) => OnPropertyChanged(nameof(RoutineEditorTitle));
    partial void OnEditorPublicHolidayRuleChanged(HolidayMatchRule value) => OnPropertyChanged(nameof(AdvancedSummaryText));
    partial void OnEditorSchoolHolidayRuleChanged(HolidayMatchRule value) => OnPropertyChanged(nameof(AdvancedSummaryText));
    partial void OnEditorPlaceNameChanged(string value) => OnPropertyChanged(nameof(AdvancedSummaryText));
    partial void OnEditorMinCompletedQuestsChanged(int value) => OnPropertyChanged(nameof(AdvancedSummaryText));
    partial void OnEditorBonusMinutesChanged(int value) => OnPropertyChanged(nameof(AdvancedSummaryText));
    partial void OnEditorBonusCoinsChanged(int value) => OnPropertyChanged(nameof(AdvancedSummaryText));

    public ObservableCollection<ChildProfile> Children { get; } = [];
    public ObservableCollection<AppAccessRule> AppRules { get; } = [];
    public ObservableCollection<CategoryLimit> CategoryLimits { get; } = [];
    public ObservableCollection<WebServicePreset> WebServicePresets { get; } =
    [
        new() { Id = "tiktok", Label = "TikTok" },
        new() { Id = "youtube", Label = "YouTube" },
        new() { Id = "instagram", Label = "Instagram" },
        new() { Id = "roblox", Label = "Roblox" },
        new() { Id = "discord", Label = "Discord" },
        new() { Id = "gaming_web", Label = "Webové hry" },
        new() { Id = "adult_18", Label = "18+ obsah" }
    ];
    public ObservableCollection<string> BlockedDomains { get; } = [];
    public ObservableCollection<RoutineRule> Routines { get; } = [];
    public ObservableCollection<RoutineRule> RoutineTemplates { get; } = [.. RoutineEvaluator.BuildTemplates()];
    public ObservableCollection<QuestItem> Quests { get; } = [];
    public ObservableCollection<HabitGoal> Habits { get; } = [];
    public ObservableCollection<HabitGoal> PendingValuationHabits { get; } = [];
    public ObservableCollection<ParentMessage> ParentMessages { get; } = [];
    public ObservableCollection<QuestItem> PendingQuests { get; } = [];
    public ObservableCollection<RewardShopItem> Rewards { get; } = [];
    public ObservableCollection<ParentRequestItem> PendingRequests { get; } = [];

    // Action-First Overview: Pause & Live Arc Gauge
    [ObservableProperty]
    public partial bool IsPaused { get; set; }

    public string PauseButtonLabel => IsPaused ? "Pokračovať" : "Pauza";
    public ChildProfile? PrimaryChild => Children.FirstOrDefault();
    public string PrimaryChildName => PrimaryChild?.DisplayName ?? "Žiadne dieťa";
    public string PrimaryChildRemainingDisplay => PrimaryChild?.RemainingClockDisplay ?? "0m 00s";

    public double PrimaryChildRemainingPercent
    {
        get
        {
            var child = PrimaryChild;
            if (child is null || child.DailyLimitMinutes <= 0)
                return 0;

            var limitSeconds = child.DailyLimitMinutes * 60.0;
            var remainingSeconds = Math.Max(0, limitSeconds - child.UsedSecondsToday);
            return Math.Clamp((remainingSeconds / limitSeconds) * 100.0, 0, 100);
        }
    }

    public double PrimaryChildSweepAngle => Math.Round(PrimaryChildRemainingPercent * 2.7, 1);

    partial void OnIsPausedChanged(bool value) => OnPropertyChanged(nameof(PauseButtonLabel));

    [RelayCommand]
    private void GrantQuickMinutes(string minutesStr)
    {
        if (!int.TryParse(minutesStr, out var minutes) || minutes <= 0)
            return;

        var child = PrimaryChild;
        if (child is null)
        {
            StatusMessage = "Najprv pridajte dieťa.";
            return;
        }

        child.DailyLimitMinutes = Math.Clamp(child.DailyLimitMinutes + minutes, 15, 720);
        child.RemainingMinutesToday += minutes;
        RecordAudit("QUICK_TIME_GRANTED", $"Rýchly bonus +{minutes} min pre {child.DisplayName}.", child.Id, child.DisplayName);
        StatusMessage = $"+{minutes} min pridaných pre {child.DisplayName}.";
        RefreshOverviewStats();
        _onStateChanged();
    }

    [RelayCommand]
    private void TogglePause()
    {
        IsPaused = !IsPaused;
        var child = PrimaryChild;
        RecordAudit(
            IsPaused ? "DEVICE_PAUSED" : "DEVICE_RESUMED",
            IsPaused ? "Okamžitá pauza zariadenia zapnutá." : "Pauza zariadenia zrušená.",
            child?.Id ?? "",
            child?.DisplayName ?? "");
        StatusMessage = IsPaused ? "Zariadenie je pozastavené." : "Zariadenie opäť pokračuje.";
        _onStateChanged();
    }

    public void RefreshOverviewStats()
    {
        OnPropertyChanged(nameof(PrimaryChild));
        OnPropertyChanged(nameof(PrimaryChildName));
        OnPropertyChanged(nameof(PrimaryChildRemainingDisplay));
        OnPropertyChanged(nameof(PrimaryChildRemainingPercent));
        OnPropertyChanged(nameof(PrimaryChildSweepAngle));
    }

    // Limity: Search, Category Filter Chips & App Limit Detail Overlay
    [ObservableProperty]
    public partial string AppSearchQuery { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string SelectedAppFilter { get; set; } = "Všetky";

    public ObservableCollection<AppAccessRule> FilteredAppRules { get; } = [];

    public bool IsFilterAll => SelectedAppFilter == "Všetky";
    public bool IsFilterGames => SelectedAppFilter == "Hry";
    public bool IsFilterSocial => SelectedAppFilter == "Sociálne";
    public bool IsFilterVideo => SelectedAppFilter == "Video";
    public bool IsFilterEdu => SelectedAppFilter == "Vzdelávanie";
    public bool IsFilterBlocked => SelectedAppFilter == "Zablokované";

    partial void OnAppSearchQueryChanged(string value) => RefreshFilteredApps();

    partial void OnSelectedAppFilterChanged(string value)
    {
        OnPropertyChanged(nameof(IsFilterAll));
        OnPropertyChanged(nameof(IsFilterGames));
        OnPropertyChanged(nameof(IsFilterSocial));
        OnPropertyChanged(nameof(IsFilterVideo));
        OnPropertyChanged(nameof(IsFilterEdu));
        OnPropertyChanged(nameof(IsFilterBlocked));
        RefreshFilteredApps();
    }

    [RelayCommand]
    private void SetAppFilter(string? filter)
    {
        if (!string.IsNullOrWhiteSpace(filter))
            SelectedAppFilter = filter;
    }

    public void RefreshFilteredApps()
    {
        var query = AppSearchQuery.Trim();
        IEnumerable<AppAccessRule> matches = AppRules;

        matches = SelectedAppFilter switch
        {
            "Hry" => matches.Where(a => a.AppCategory == AppCategory.VideoGames),
            "Sociálne" => matches.Where(a => a.AppCategory == AppCategory.Social),
            "Video" => matches.Where(a => a.AppCategory == AppCategory.VideoMedia),
            "Vzdelávanie" => matches.Where(a => a.AppCategory == AppCategory.Educational),
            "Zablokované" => matches.Where(a => !a.IsAllowed || (a.DailyMinutes == 0 && !a.IsUnlimited)),
            _ => matches
        };

        if (!string.IsNullOrWhiteSpace(query))
        {
            matches = matches.Where(a =>
                a.Name.Contains(query, StringComparison.OrdinalIgnoreCase) ||
                a.TargetPattern.Contains(query, StringComparison.OrdinalIgnoreCase) ||
                a.CategoryLabelSk.Contains(query, StringComparison.OrdinalIgnoreCase));
        }

        FilteredAppRules.Clear();
        foreach (var rule in matches)
            FilteredAppRules.Add(rule);
    }

    // App Limit Detail Overlay
    [ObservableProperty]
    public partial AppAccessRule? SelectedAppForEdit { get; set; }

    [ObservableProperty]
    public partial int EditAppDailyMinutes { get; set; } = 60;

    [ObservableProperty]
    public partial bool EditAppIsAllowed { get; set; } = true;

    [ObservableProperty]
    public partial bool EditAppApplyToAllChildren { get; set; }

    public bool IsAppLimitEditorOpen => SelectedAppForEdit is not null;

    partial void OnSelectedAppForEditChanged(AppAccessRule? value) =>
        OnPropertyChanged(nameof(IsAppLimitEditorOpen));

    [RelayCommand]
    private void OpenAppLimitEditor(AppAccessRule? rule)
    {
        if (rule is null)
            return;

        SelectedAppForEdit = rule;
        EditAppDailyMinutes = rule.IsUnlimited ? 120 : rule.DailyMinutes;
        EditAppIsAllowed = rule.IsAllowed;
        EditAppApplyToAllChildren = false;
    }

    [RelayCommand]
    private void CloseAppLimitEditor() => SelectedAppForEdit = null;

    [RelayCommand]
    private void SaveAppLimitEditor()
    {
        var rule = SelectedAppForEdit;
        if (rule is null)
            return;

        rule.IsAllowed = EditAppIsAllowed;
        rule.IsUnlimited = false;
        rule.DailyMinutes = EditAppIsAllowed ? Math.Clamp(EditAppDailyMinutes, 0, 600) : 0;
        if (rule.DailyMinutes == 0)
            rule.IsAllowed = false;

        var scopeText = EditAppApplyToAllChildren ? " (všetky deti)" : string.Empty;
        RecordAudit("APP_LIMIT_UPDATED", $"Limit pre „{rule.Name}“: {rule.DailyMinutes} min{scopeText}.");
        StatusMessage = $"Limit pre „{rule.Name}“ uložený ({rule.DailyMinutes} min){scopeText}.";
        SelectedAppForEdit = null;
        RefreshFilteredApps();
        _onStateChanged();
    }

    // Rutiny: 24h Day Timeline Projection
    public ObservableCollection<RoutineTimelineSegment> TimelineSegments { get; } = [];
    public string CurrentTimeMarkerLabel => DateTime.Now.ToString("HH:mm");
    public double CurrentTimeFraction => Math.Clamp((DateTime.Now.Hour * 60 + DateTime.Now.Minute) / 1440.0, 0, 1);

    /// <summary>
    /// Projects enabled routines onto a normalized 24h timeline (0.0 to 1.0).
    /// Overnight windows (e.g. 21:00–07:00) are split into two segments cleanly.
    /// </summary>
    public static List<RoutineTimelineSegment> BuildTimelineSegments(IEnumerable<RoutineRule> routines)
    {
        var segments = new List<RoutineTimelineSegment>();
        foreach (var routine in routines.Where(r => r.IsEnabled))
        {
            if (!TryParseTimeMinutes(routine.StartTime, out var startMin) ||
                !TryParseTimeMinutes(routine.EndTime, out var endMin))
                continue;

            var color = routine.CategoryMode switch
            {
                RoutineCategoryMode.AllowOnly => "#EAB308",
                RoutineCategoryMode.Block => "#F97316",
                _ => "#22C55E"
            };
            var windowLabel = $"{routine.StartTime}–{routine.EndTime}";

            if (startMin < endMin)
            {
                segments.Add(new RoutineTimelineSegment(
                    routine.Name,
                    routine.Icon,
                    windowLabel,
                    startMin / 1440.0,
                    (endMin - startMin) / 1440.0,
                    color));
            }
            else if (startMin > endMin)
            {
                // Overnight routine: split at midnight
                segments.Add(new RoutineTimelineSegment(
                    routine.Name,
                    routine.Icon,
                    windowLabel,
                    startMin / 1440.0,
                    (1440 - startMin) / 1440.0,
                    color));
                segments.Add(new RoutineTimelineSegment(
                    routine.Name,
                    routine.Icon,
                    windowLabel,
                    0,
                    endMin / 1440.0,
                    color));
            }
        }

        return segments;
    }

    private static bool TryParseTimeMinutes(string? value, out int totalMinutes)
    {
        totalMinutes = 0;
        if (string.IsNullOrWhiteSpace(value))
            return false;

        var parts = value.Trim().Split(':');
        if (parts.Length != 2 ||
            !int.TryParse(parts[0], out var hour) ||
            !int.TryParse(parts[1], out var minute))
            return false;

        if (hour < 0 || hour > 23 || minute < 0 || minute > 59)
            return false;

        totalMinutes = (hour * 60) + minute;
        return true;
    }

    public void RefreshRoutineTimeline()
    {
        TimelineSegments.Clear();
        foreach (var seg in BuildTimelineSegments(Routines))
            TimelineSegments.Add(seg);
        OnPropertyChanged(nameof(CurrentTimeMarkerLabel));
        OnPropertyChanged(nameof(CurrentTimeFraction));
    }

    // Ctrl+K Quick Command Palette
    [ObservableProperty]
    public partial bool IsCommandPaletteOpen { get; set; }

    [ObservableProperty]
    public partial string CommandSearchQuery { get; set; } = string.Empty;

    public ObservableCollection<CommandPaletteItem> CommandResults { get; } = [];

    partial void OnCommandSearchQueryChanged(string value) => RefreshCommandResults();

    [RelayCommand]
    private void OpenCommandPalette()
    {
        CommandSearchQuery = string.Empty;
        RefreshCommandResults();
        IsCommandPaletteOpen = true;
    }

    [RelayCommand]
    private void CloseCommandPalette() => IsCommandPaletteOpen = false;

    [RelayCommand]
    private void ExecuteCommandResult(CommandPaletteItem? item)
    {
        if (item is null)
            return;

        IsCommandPaletteOpen = false;
        item.Execute();
    }

    private List<CommandPaletteItem> BuildAllCommands() =>
    [
        new("nav_overview", "Prehľad dňa", "Navigácia", () => SelectedTab = ParentTab.TimePools),
        new("nav_limits", "Limity a aplikácie", "Navigácia", () => SelectedTab = ParentTab.AppsAndWeb),
        new("nav_routines", "Rutiny a časová os", "Navigácia", () => SelectedTab = ParentTab.Routines),
        new("nav_quests", "Úlohy a návyky", "Navigácia", () => SelectedTab = ParentTab.Quests),
        new("nav_approvals", "Schválenia", "Navigácia", () => SelectedTab = ParentTab.Approvals),
        new("nav_shop", "Obchod odmien", "Navigácia", () => SelectedTab = ParentTab.RewardShop),
        new("nav_settings", "Nastavenia", "Navigácia", () => SelectedTab = ParentTab.Settings),
        new("act_plus15", "Pridať +15 min dieťaťu", "Rýchla akcia", () => GrantQuickMinutes("15")),
        new("act_plus30", "Pridať +30 min dieťaťu", "Rýchla akcia", () => GrantQuickMinutes("30")),
        new("act_pause", IsPaused ? "Zrušiť pauzu zariadenia" : "Pozastaviť zariadenie (Pauza)", "Rýchla akcia", TogglePause),
        new("act_new_routine", "Vytvoriť novú rutinu", "Rýchla akcia", () => { SelectedTab = ParentTab.Routines; OpenNewRoutineEditor(); }),
        new("act_scan_apps", "Skenovať nainštalované appky", "Rýchla akcia", () => { SelectedTab = ParentTab.AppsAndWeb; ScanInstalledApps(); }),
        new("act_theme_dark", "Prepnúť vzhľad: Tmavý", "Vzhľad", () => ApplyThemePreference(ThemePreference.Dark)),
        new("act_theme_light", "Prepnúť vzhľad: Svetlý", "Vzhľad", () => ApplyThemePreference(ThemePreference.Light))
    ];

    public void RefreshCommandResults()
    {
        var query = CommandSearchQuery.Trim();
        var items = BuildAllCommands();
        var filtered = string.IsNullOrWhiteSpace(query)
            ? items
            : items.Where(c =>
                c.Label.Contains(query, StringComparison.OrdinalIgnoreCase) ||
                c.Category.Contains(query, StringComparison.OrdinalIgnoreCase));

        CommandResults.Clear();
        foreach (var item in filtered)
            CommandResults.Add(item);
    }

    public bool IsTimePoolsTab => SelectedTab == ParentTab.TimePools;
    public bool IsAppsAndWebTab => SelectedTab == ParentTab.AppsAndWeb;
    public bool IsRoutinesTab => SelectedTab == ParentTab.Routines;
    public bool IsQuestsTab => SelectedTab == ParentTab.Quests;
    public bool IsApprovalsTab => SelectedTab == ParentTab.Approvals;
    public bool IsRewardShopTab => SelectedTab == ParentTab.RewardShop;
    public bool IsSettingsTab => SelectedTab == ParentTab.Settings;

    public int PendingApprovalsCount => PendingQuests.Count + PendingValuationHabits.Count + PendingRequests.Count(r => !r.IsResolved);
    public bool HasNoPendingApprovals => PendingApprovalsCount == 0;
    public bool HasNoRoutines => Routines.Count == 0;

    partial void OnSelectedTabChanged(ParentTab value)
    {
        OnPropertyChanged(nameof(IsTimePoolsTab));
        OnPropertyChanged(nameof(IsAppsAndWebTab));
        OnPropertyChanged(nameof(IsRoutinesTab));
        OnPropertyChanged(nameof(IsQuestsTab));
        OnPropertyChanged(nameof(IsApprovalsTab));
        OnPropertyChanged(nameof(IsRewardShopTab));
        OnPropertyChanged(nameof(IsSettingsTab));
    }

    public void EnsureDefaultCategoryLimits()
    {
        if (CategoryLimits.Count == 0)
        {
            foreach (var preset in DesktopAppCategorizer.BuildDefaultCategoryLimits())
                CategoryLimits.Add(preset);
        }
    }

    public void SyncPendingQuests()
    {
        PendingQuests.Clear();
        foreach (var q in Quests.Where(q => q.Status == QuestStatus.PendingApproval))
        {
            PendingQuests.Add(q);
        }

        PendingValuationHabits.Clear();
        foreach (var h in Habits.Where(h => h.IsPendingValuation))
        {
            PendingValuationHabits.Add(h);
        }

        OnPropertyChanged(nameof(PendingApprovalsCount));
        OnPropertyChanged(nameof(HasNoPendingApprovals));
        OnPropertyChanged(nameof(ShowParentNotificationBanner));
        OnPropertyChanged(nameof(HasNoRoutines));
        RefreshOverviewStats();
        RefreshFilteredApps();
        RefreshRoutineTimeline();
    }

    [RelayCommand]
    private void SelectTab(string tabName)
    {
        if (Enum.TryParse<ParentTab>(tabName, out var tab))
            SelectedTab = tab;
    }

    [RelayCommand]
    private void AddChild()
    {
        if (string.IsNullOrWhiteSpace(NewChildName))
        {
            StatusMessage = "Zadajte meno dieťaťa.";
            return;
        }

        var limit = Math.Clamp(NewChildLimitMinutes, 15, 600);
        Children.Add(new ChildProfile
        {
            Id = Guid.NewGuid().ToString("N"),
            DisplayName = NewChildName.Trim(),
            Age = Math.Clamp(NewChildAge, 3, 18),
            DailyLimitMinutes = limit,
            RemainingMinutesToday = limit
        });

        EnsureDefaultCategoryLimits();
        if (AppRules.Count > 0)
            DesktopAppCategorizer.AutoCategorizeRules(AppRules, CategoryLimits, applyLimitPreset: true);

        NewChildName = string.Empty;
        StatusMessage = "Dieťa bolo pridané.";
        RefreshOverviewStats();
        _onStateChanged();
    }

    [RelayCommand]
    private void AddAppRule()
    {
        if (string.IsNullOrWhiteSpace(NewAppName) || string.IsNullOrWhiteSpace(NewAppPattern))
        {
            StatusMessage = "Zadajte názov aj doménu alebo aplikáciu.";
            return;
        }

        var classification = DesktopAppCategorizer.Classify(NewAppName, NewAppPattern, NewAppCategory);
        AppRules.Add(new AppAccessRule
        {
            Id = Guid.NewGuid().ToString("N"),
            Name = NewAppName.Trim(),
            Category = classification.LabelSk,
            AppCategory = classification.Category,
            Tags = [.. classification.Tags],
            TargetPattern = NewAppPattern.Trim(),
            IsAllowed = NewAppIsAllowed,
            DailyMinutes = NewAppIsAllowed ? Math.Clamp(NewAppDailyMinutes, 15, 600) : 0
        });

        NewAppName = string.Empty;
        NewAppPattern = string.Empty;
        StatusMessage = $"Pravidlo bolo pridané ({classification.LabelSk}).";
        RefreshFilteredApps();
        _onStateChanged();
    }

    [RelayCommand]
    private void ScanInstalledApps()
    {
        EnsureDefaultCategoryLimits();
        var detected = _installedAppsScanner.ScanInstalledApps();
        var existingCount = AppRules.Count;
        var merged = DesktopInstalledAppsScanner.MergeDetectedApps(detected, AppRules);

        DesktopAppCategorizer.AutoCategorizeRules(merged, CategoryLimits, applyLimitPreset: false);

        AppRules.Clear();
        foreach (var rule in merged)
            AppRules.Add(rule);

        var addedCount = Math.Max(0, AppRules.Count - existingCount);
        StatusMessage = detected.Count == 0
            ? "Na tomto zariadení sa nenašli žiadne ďalšie aplikácie."
            : $"Naskenovaných aplikácií: {detected.Count} (novo pridaných: {addedCount}).";
        RefreshFilteredApps();
        _onStateChanged();
    }

    [RelayCommand]
    private void AutoCategorizeApps()
    {
        EnsureDefaultCategoryLimits();
        DesktopAppCategorizer.AutoCategorizeRules(AppRules, CategoryLimits, applyLimitPreset: true);
        StatusMessage = "Aplikácie boli automaticky roztriedené podľa kategórií.";
        RefreshFilteredApps();
        _onStateChanged();
    }

    [RelayCommand]
    private void ApplyCategoryLimits()
    {
        DesktopAppCategorizer.AutoCategorizeRules(AppRules, CategoryLimits, applyLimitPreset: true);
        StatusMessage = "Kategóriové limity boli použité na aplikácie.";
        RefreshFilteredApps();
        _onStateChanged();
    }

    [RelayCommand]
    private void ApplyRecommendedCategoryLimits()
    {
        CategoryLimits.Clear();
        foreach (var preset in DesktopAppCategorizer.BuildDefaultCategoryLimits())
            CategoryLimits.Add(preset);

        DesktopAppCategorizer.AutoCategorizeRules(AppRules, CategoryLimits, applyLimitPreset: true);
        StatusMessage = "Odporúčané limity kategórií boli použité.";
        RefreshFilteredApps();
        _onStateChanged();
    }

    [RelayCommand]
    private void ToggleWebServicePreset(WebServicePreset? preset)
    {
        if (preset is null)
            return;

        preset.IsBlocked = !preset.IsBlocked;
        StatusMessage = preset.IsBlocked
            ? $"Webová služba „{preset.Label}“ je teraz blokovaná."
            : $"Webová služba „{preset.Label}“ je teraz povolená.";
        _onStateChanged();
    }

    /// <summary>
    /// Postel's Law helper: forgivingly normalizes a user-typed domain or URL
    /// (strips scheme, <c>www.</c>, path/query/port, whitespace, and lowercases).
    /// </summary>
    public static string NormalizeDomainInput(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return string.Empty;

        var value = raw.Trim().ToLowerInvariant();
        var schemeIdx = value.IndexOf("://", StringComparison.Ordinal);
        if (schemeIdx >= 0)
            value = value[(schemeIdx + 3)..];

        var slashIdx = value.IndexOfAny(['/', '?', '#']);
        if (slashIdx >= 0)
            value = value[..slashIdx];

        var colonIdx = value.IndexOf(':');
        if (colonIdx >= 0)
            value = value[..colonIdx];

        if (value.StartsWith("www.", StringComparison.Ordinal))
            value = value[4..];

        return value.Trim().TrimEnd('.');
    }

    [RelayCommand]
    private void AddBlockedDomain()
    {
        var domain = NormalizeDomainInput(NewBlockedDomain);
        if (string.IsNullOrWhiteSpace(domain))
            return;

        if (!BlockedDomains.Contains(domain, StringComparer.OrdinalIgnoreCase))
            BlockedDomains.Add(domain);

        NewBlockedDomain = string.Empty;
        StatusMessage = $"Stránka „{domain}“ bola pridaná do zoznamu blokovaných.";
        _onStateChanged();
    }

    [RelayCommand]
    private void RemoveBlockedDomain(string? domain)
    {
        if (string.IsNullOrWhiteSpace(domain))
            return;

        BlockedDomains.Remove(domain);
        _onStateChanged();
    }

    [RelayCommand]
    private void OpenNewRoutineEditor()
    {
        EditingRoutineId = null;
        EditorRoutineName = string.Empty;
        EditorRoutineIcon = "🛡️";
        EditorRoutineEnabled = true;
        EditorStartTime = "08:00";
        EditorEndTime = "14:00";
        SetEditorDays([1, 2, 3, 4, 5]);
        EditorPublicHolidayRule = HolidayMatchRule.SkipOn;
        EditorSchoolHolidayRule = HolidayMatchRule.SkipOn;
        EditorPlaceName = string.Empty;
        EditorTriggerOnEnter = true;
        EditorMinCompletedQuests = 0;
        EditorMinCoins = 0;
        EditorCategoryMode = RoutineCategoryMode.Block;
        EditorBonusMinutes = 0;
        EditorBonusCoins = 0;
        IsAdvancedRoutineEditorExpanded = false;
        IsRoutineEditorOpen = true;
    }

    [RelayCommand]
    private void OpenEditRoutineEditor(RoutineRule? routine)
    {
        if (routine is null)
            return;

        EditingRoutineId = routine.Id;
        ApplyTemplateFieldsToEditor(routine);
        IsAdvancedRoutineEditorExpanded = false;
        IsRoutineEditorOpen = true;
    }

    [RelayCommand]
    private void ToggleAdvancedRoutineEditor() =>
        IsAdvancedRoutineEditorExpanded = !IsAdvancedRoutineEditorExpanded;

    [RelayCommand]
    private void ApplyQuickActionPreset(string presetKey)
    {
        switch (presetKey)
        {
            case "block_fun":
                EditorCategoryMode = RoutineCategoryMode.Block;
                EditorBonusMinutes = 0;
                EditorBonusCoins = 0;
                StatusMessage = "Predvoľba: Blokovať zábavu.";
                break;
            case "study_only":
                EditorCategoryMode = RoutineCategoryMode.AllowOnly;
                EditorBonusMinutes = 0;
                StatusMessage = "Predvoľba: Len učenie.";
                break;
            case "bedtime":
                EditorCategoryMode = RoutineCategoryMode.AllowOnly;
                EditorStartTime = "21:00";
                EditorEndTime = "07:00";
                SetEditorDays([1, 2, 3, 4, 5, 6, 7]);
                StatusMessage = "Predvoľba: Nočný pokoj (21:00–07:00).";
                break;
            case "holiday_bonus":
                EditorCategoryMode = RoutineCategoryMode.None;
                EditorSchoolHolidayRule = HolidayMatchRule.OnlyOn;
                EditorBonusMinutes = 30;
                StatusMessage = "Predvoľba: Prázdninový bonus (+30 min).";
                break;
        }
    }

    [RelayCommand]
    private void ApplyTemplateToEditor(RoutineRule? template)
    {
        if (template is null)
            return;

        ApplyTemplateFieldsToEditor(template);
    }

    [RelayCommand]
    private void CancelRoutineEditor() => IsRoutineEditorOpen = false;

    [RelayCommand]
    private void SaveEditedRoutine()
    {
        if (string.IsNullOrWhiteSpace(EditorRoutineName))
        {
            StatusMessage = "Zadajte názov rutiny.";
            return;
        }

        var selectedDays = GetEditorSelectedDays();
        var existing = EditingRoutineId is not null
            ? Routines.FirstOrDefault(r => r.Id == EditingRoutineId)
            : null;

        if (existing is not null)
        {
            existing.Name = EditorRoutineName.Trim();
            existing.Icon = string.IsNullOrWhiteSpace(EditorRoutineIcon) ? "🛡️" : EditorRoutineIcon.Trim();
            existing.IsEnabled = EditorRoutineEnabled;
            existing.StartTime = EditorStartTime.Trim();
            existing.EndTime = EditorEndTime.Trim();
            existing.SelectedDays = selectedDays;
            existing.PublicHolidayRule = EditorPublicHolidayRule;
            existing.SchoolHolidayRule = EditorSchoolHolidayRule;
            existing.PlaceName = EditorPlaceName.Trim();
            existing.TriggerOnEnter = EditorTriggerOnEnter;
            existing.MinCompletedQuests = Math.Max(0, EditorMinCompletedQuests);
            existing.MinCoins = Math.Max(0, EditorMinCoins);
            existing.CategoryMode = EditorCategoryMode;
            existing.BonusMinutes = Math.Clamp(EditorBonusMinutes, 0, 180);
            existing.BonusCoins = Math.Clamp(EditorBonusCoins, 0, 500);
            StatusMessage = $"Rutina „{existing.Name}“ bola upravená.";
        }
        else
        {
            var created = new RoutineRule
            {
                Id = Guid.NewGuid().ToString("N"),
                Name = EditorRoutineName.Trim(),
                Icon = string.IsNullOrWhiteSpace(EditorRoutineIcon) ? "🛡️" : EditorRoutineIcon.Trim(),
                IsEnabled = EditorRoutineEnabled,
                StartTime = EditorStartTime.Trim(),
                EndTime = EditorEndTime.Trim(),
                SelectedDays = selectedDays,
                PublicHolidayRule = EditorPublicHolidayRule,
                SchoolHolidayRule = EditorSchoolHolidayRule,
                PlaceName = EditorPlaceName.Trim(),
                TriggerOnEnter = EditorTriggerOnEnter,
                MinCompletedQuests = Math.Max(0, EditorMinCompletedQuests),
                MinCoins = Math.Max(0, EditorMinCoins),
                CategoryMode = EditorCategoryMode,
                BlockedCategories = EditorCategoryMode == RoutineCategoryMode.Block
                    ? [AppCategory.VideoGames, AppCategory.Social]
                    : [],
                BonusMinutes = Math.Clamp(EditorBonusMinutes, 0, 180),
                BonusCoins = Math.Clamp(EditorBonusCoins, 0, 500)
            };
            Routines.Add(created);
            StatusMessage = $"Rutina „{created.Name}“ bola vytvorená.";
        }

        IsRoutineEditorOpen = false;
        OnPropertyChanged(nameof(HasNoRoutines));
        RefreshRoutineTimeline();
        _onStateChanged();
    }

    [RelayCommand]
    private async Task LoadHolidaysAsync(CancellationToken ct)
    {
        var service = new HolidayCalendarService();
        var result = await service.FetchHolidaysAsync(SelectedCountryCode, DateTime.Now.Year, ct);

        Holidays.Clear();
        foreach (var entry in result.Entries)
            Holidays.Add(entry);

        var pubCount = Holidays.Count(h => h.Kind == HolidayKind.PublicHoliday);
        var schCount = Holidays.Count(h => h.Kind == HolidayKind.SchoolHoliday);
        HolidaysStatusText = $"{result.CountryCode} · {pubCount} sviatkov · {schCount} prázdnin ({result.Source})";
        StatusMessage = $"Načítaný kalendár: {HolidaysStatusText}";
        _onStateChanged();
    }

    private void ApplyTemplateFieldsToEditor(RoutineRule source)
    {
        EditorRoutineName = source.Name;
        EditorRoutineIcon = source.Icon;
        EditorRoutineEnabled = source.IsEnabled;
        EditorStartTime = source.StartTime;
        EditorEndTime = source.EndTime;
        SetEditorDays(source.SelectedDays.Count > 0 ? source.SelectedDays : [1, 2, 3, 4, 5, 6, 7]);
        EditorPublicHolidayRule = source.PublicHolidayRule;
        EditorSchoolHolidayRule = source.SchoolHolidayRule;
        EditorPlaceName = source.PlaceName;
        EditorTriggerOnEnter = source.TriggerOnEnter;
        EditorMinCompletedQuests = source.MinCompletedQuests;
        EditorMinCoins = source.MinCoins;
        EditorCategoryMode = source.CategoryMode;
        EditorBonusMinutes = source.BonusMinutes;
        EditorBonusCoins = source.BonusCoins;
    }

    private void SetEditorDays(IEnumerable<int> days)
    {
        var set = days.ToHashSet();
        EditorDayMon = set.Contains(1);
        EditorDayTue = set.Contains(2);
        EditorDayWed = set.Contains(3);
        EditorDayThu = set.Contains(4);
        EditorDayFri = set.Contains(5);
        EditorDaySat = set.Contains(6);
        EditorDaySun = set.Contains(7);
    }

    private List<int> GetEditorSelectedDays()
    {
        var list = new List<int>();
        if (EditorDayMon) list.Add(1);
        if (EditorDayTue) list.Add(2);
        if (EditorDayWed) list.Add(3);
        if (EditorDayThu) list.Add(4);
        if (EditorDayFri) list.Add(5);
        if (EditorDaySat) list.Add(6);
        if (EditorDaySun) list.Add(7);
        return list;
    }

    [RelayCommand]
    private void AddRoutineFromTemplate(RoutineRule? template)
    {
        if (template is null)
            return;

        var copy = new RoutineRule
        {
            Id = Guid.NewGuid().ToString("N"),
            Name = template.Name,
            Icon = template.Icon,
            IsEnabled = true,
            StartTime = template.StartTime,
            EndTime = template.EndTime,
            ActiveDays = [.. template.ActiveDays],
            SelectedDays = [.. template.SelectedDays],
            PublicHolidayRule = template.PublicHolidayRule,
            SchoolHolidayRule = template.SchoolHolidayRule,
            PlaceName = template.PlaceName,
            TriggerOnEnter = template.TriggerOnEnter,
            QuestCondition = template.QuestCondition,
            MinCompletedQuests = template.MinCompletedQuests,
            MinCoins = template.MinCoins,
            CategoryMode = template.CategoryMode,
            BlockedCategories = [.. template.BlockedCategories],
            TargetCategories = [.. template.TargetCategories],
            OverrideCategory = template.OverrideCategory,
            OverrideCategoryLimitMinutes = template.OverrideCategoryLimitMinutes,
            BonusMinutes = template.BonusMinutes,
            BonusCoins = template.BonusCoins
        };

        Routines.Add(copy);
        OnPropertyChanged(nameof(HasNoRoutines));
        StatusMessage = $"Rutina „{copy.Name}“ bola aktivovaná.";
        RefreshRoutineTimeline();
        _onStateChanged();
    }

    [RelayCommand]
    private void ToggleRoutine(RoutineRule? routine)
    {
        if (routine is null)
            return;

        routine.IsEnabled = !routine.IsEnabled;
        StatusMessage = routine.IsEnabled
            ? $"Rutina „{routine.Name}“ je zapnutá."
            : $"Rutina „{routine.Name}“ je pozastavená.";
        RefreshRoutineTimeline();
        _onStateChanged();
    }

    [RelayCommand]
    private void RemoveRoutine(RoutineRule? routine)
    {
        if (routine is null)
            return;

        Routines.Remove(routine);
        OnPropertyChanged(nameof(HasNoRoutines));
        RefreshRoutineTimeline();
        _onStateChanged();
    }

    [RelayCommand]
    private void ToggleAppRule(AppAccessRule? rule)
    {
        if (rule is null)
            return;

        rule.IsAllowed = !rule.IsAllowed;
        if (!rule.IsAllowed)
        {
            rule.IsUnlimited = false;
            rule.DailyMinutes = 0;
        }
        else if (rule.DailyMinutes == 0 && !rule.IsUnlimited)
        {
            rule.DailyMinutes = 60;
        }

        StatusMessage = rule.IsAllowed
            ? $"„{rule.Name}“ je teraz povolené."
            : $"„{rule.Name}“ je teraz blokované.";
        RefreshFilteredApps();
        _onStateChanged();
    }

    [RelayCommand]
    private void UpdateAppDailyMinutes(AppAccessRule? rule)
    {
        if (rule is null)
            return;

        rule.IsAllowed = rule.DailyMinutes > 0 || rule.IsUnlimited;
        StatusMessage = rule.IsAllowed
            ? $"Limit pre „{rule.Name}“: {rule.DailyMinutes} min denne."
            : $"„{rule.Name}“ je teraz blokované (0 min).";
        RefreshFilteredApps();
        _onStateChanged();
    }

    [RelayCommand]
    private void RemoveAppRule(AppAccessRule? rule)
    {
        if (rule is null)
            return;

        AppRules.Remove(rule);
        RefreshFilteredApps();
        _onStateChanged();
    }

    [RelayCommand]
    private void AddQuest()
    {
        if (string.IsNullOrWhiteSpace(NewQuestTitle))
        {
            StatusMessage = "Zadajte názov úlohy.";
            return;
        }

        Quests.Add(new QuestItem
        {
            Id = Guid.NewGuid().ToString("N"),
            Title = NewQuestTitle.Trim(),
            Description = NewQuestDescription.Trim(),
            RewardXp = Math.Clamp(NewQuestXp, 10, 500),
            RewardCoins = Math.Clamp(NewQuestCoins, 5, 500),
            BonusMinutes = Math.Clamp(NewQuestBonusMinutes, 0, 120),
            RequiresPhotoProof = NewQuestRequiresPhotoProof
        });

        NewQuestTitle = string.Empty;
        NewQuestDescription = string.Empty;
        StatusMessage = NewQuestRequiresPhotoProof
            ? "Úloha vytvorená (fotka povinná)."
            : "Úloha vytvorená.";
        _onStateChanged();
    }

    [RelayCommand]
    private void ApproveQuest(QuestItem? quest)
    {
        if (quest is null)
            return;

        quest.Status = QuestStatus.Approved;
        var child = Children.FirstOrDefault();
        if (child is not null)
        {
            child.Xp += quest.RewardXp;
            child.Coins += quest.RewardCoins;
            child.RemainingMinutesToday += quest.BonusMinutes;
            child.Level = Math.Max(1, 1 + (child.Xp / 100));
            child.StreakDays = Math.Max(1, child.StreakDays);
        }

        SyncPendingQuests();
        RecordAudit("QUEST_APPROVED", $"Schválená úloha „{quest.Title}“ (+{quest.RewardCoins} mincí).", child?.Id ?? "", child?.DisplayName ?? "");
        StatusMessage = $"Úloha „{quest.Title}“ bola schválená.";
        _onStateChanged();
    }

    [RelayCommand]
    private void RejectQuest(QuestItem? quest)
    {
        if (quest is null)
            return;

        quest.Status = QuestStatus.Rejected;
        SyncPendingQuests();
        StatusMessage = $"Úloha „{quest.Title}“ bola vrátená dieťaťu.";
        _onStateChanged();
    }

    [RelayCommand]
    private void ResolveRequest(ParentRequestItem? request)
    {
        if (request is null)
            return;

        request.IsResolved = true;
        var minutes = Math.Clamp(request.RequestedMinutes, 1, 180);

        if (!string.IsNullOrWhiteSpace(request.TargetAppPattern))
        {
            var appRule = AppRules.FirstOrDefault(r =>
                string.Equals(r.TargetPattern, request.TargetAppPattern, StringComparison.OrdinalIgnoreCase));
            if (appRule is not null)
            {
                appRule.IsAllowed = true;
                appRule.DailyMinutes += minutes;
            }
        }
        else
        {
            var child = Children.FirstOrDefault();
            if (child is not null)
                child.RemainingMinutesToday += minutes;
        }

        PendingRequests.Remove(request);
        RecordAudit("TIME_REQUEST_APPROVED", $"Schválené +{minutes} min ({request.TargetAppLabel ?? "Denný limit"}) pre {request.ChildName}.", childName: request.ChildName);
        OnPropertyChanged(nameof(PendingApprovalsCount));
        OnPropertyChanged(nameof(HasNoPendingApprovals));
        OnPropertyChanged(nameof(ShowParentNotificationBanner));
        StatusMessage = $"Žiadosť schválená (+{minutes} min).";
        _onStateChanged();
    }

    [RelayCommand]
    private void DismissRequest(ParentRequestItem? request)
    {
        if (request is null)
            return;

        request.IsResolved = true;
        PendingRequests.Remove(request);
        RecordAudit("TIME_REQUEST_REJECTED", $"Zamietnutá žiadosť o +{request.RequestedMinutes} min ({request.TargetAppLabel ?? "Denný limit"}) pre {request.ChildName}.", childName: request.ChildName);
        OnPropertyChanged(nameof(PendingApprovalsCount));
        OnPropertyChanged(nameof(HasNoPendingApprovals));
        OnPropertyChanged(nameof(ShowParentNotificationBanner));
        _onStateChanged();
    }

    [RelayCommand]
    private void SendParentMessage()
    {
        if (string.IsNullOrWhiteSpace(NewParentMessageText))
            return;

        ParentMessages.Insert(0, new ParentMessage
        {
            Id = Guid.NewGuid().ToString("N"),
            Text = NewParentMessageText.Trim()
        });

        NewParentMessageText = string.Empty;
        StatusMessage = "Odkaz bol odoslaný dieťaťu.";
        _onStateChanged();
    }

    [RelayCommand]
    private void AddParentHabit()
    {
        if (string.IsNullOrWhiteSpace(NewParentHabitTitle))
        {
            StatusMessage = "Zadajte názov návyku alebo cieľa.";
            return;
        }

        Habits.Add(new HabitGoal
        {
            Id = Guid.NewGuid().ToString("N"),
            Title = NewParentHabitTitle.Trim(),
            Icon = "🎯",
            Kind = HabitKind.Habit,
            CreatedBy = CreatedByRole.Parent,
            ParentNote = string.IsNullOrWhiteSpace(NewParentHabitNote) ? null : NewParentHabitNote.Trim(),
            RewardXp = Math.Clamp(NewParentHabitXp, 5, 200),
            RewardCoins = Math.Clamp(NewParentHabitCoins, 5, 200)
        });

        NewParentHabitTitle = string.Empty;
        NewParentHabitNote = string.Empty;
        StatusMessage = "Návyk bol priradený dieťaťu.";
        _onStateChanged();
    }

    [RelayCommand]
    private void RemoveParentHabit(HabitGoal? habit)
    {
        if (habit is null)
            return;

        Habits.Remove(habit);
        SyncPendingQuests();
        _onStateChanged();
    }

    /// <summary>
    /// Valuates a child-proposed habit or goal with coins (0 = tracking only).
    /// </summary>
    public void ValuateHabit(HabitGoal habit, int coins)
    {
        ArgumentNullException.ThrowIfNull(habit);
        var clamped = Math.Clamp(coins, 0, 100);
        habit.RewardCoins = clamped;
        habit.ValuationStatus = clamped == 0
            ? ValuationStatus.TrackingOnly
            : ValuationStatus.ValuedWithCoins;
        SyncPendingQuests();
        RecordAudit("HABIT_VALUATED", $"Ohodnotený návyk „{habit.Title}“ na {clamped} mincí.");
        StatusMessage = clamped == 0
            ? $"„{habit.Title}“ nastavené na sledovanie bez mincí."
            : $"„{habit.Title}“ ohodnotené na {clamped} mincí.";
        _onStateChanged();
    }

    [RelayCommand]
    private void ValuateHabit0(HabitGoal? habit)
    {
        if (habit is not null) ValuateHabit(habit, 0);
    }

    [RelayCommand]
    private void ValuateHabit10(HabitGoal? habit)
    {
        if (habit is not null) ValuateHabit(habit, 10);
    }

    [RelayCommand]
    private void ValuateHabit20(HabitGoal? habit)
    {
        if (habit is not null) ValuateHabit(habit, 20);
    }

    [RelayCommand]
    private void ValuateHabit40(HabitGoal? habit)
    {
        if (habit is not null) ValuateHabit(habit, 40);
    }

    [RelayCommand]
    private void AddStarterPack()
    {
        var starterItems = BuildShopStarterPack();
        var existingTitles = new HashSet<string>(
            Rewards.Select(r => r.Title.Trim()),
            StringComparer.OrdinalIgnoreCase);

        var added = 0;
        foreach (var item in starterItems)
        {
            if (existingTitles.Contains(item.Title.Trim()))
                continue;

            Rewards.Add(item);
            existingTitles.Add(item.Title.Trim());
            added++;
        }

        StatusMessage = added == 0
            ? "Starter Pack už je celý pridaný."
            : $"Pridaných odmien zo Starter Packu: {added}.";
        _onStateChanged();
    }

    /// <summary>Returns the 5 curated Starter Pack rewards priced in Time Gems.</summary>
    public static List<RewardShopItem> BuildShopStarterPack() =>
    [
        new() { Id = Guid.NewGuid().ToString("N"), Title = "+15 min času navyše", CostCoins = 20, ExtraMinutes = 15 },
        new() { Id = Guid.NewGuid().ToString("N"), Title = "+30 min víkendový bonus", CostCoins = 35, ExtraMinutes = 30 },
        new() { Id = Guid.NewGuid().ToString("N"), Title = "Výber filmu na rodinný večer", CostCoins = 50, ExtraMinutes = 0 },
        new() { Id = Guid.NewGuid().ToString("N"), Title = "Obľúbená večera podľa výberu", CostCoins = 60, ExtraMinutes = 0 },
        new() { Id = Guid.NewGuid().ToString("N"), Title = "1 hodina bez limitu na obľúbenú hru", CostCoins = 75, ExtraMinutes = 60 }
    ];

    [RelayCommand]
    private void StartEditReward(RewardShopItem? reward)
    {
        if (reward is null)
            return;

        EditingRewardId = reward.Id;
        NewRewardTitle = reward.Title;
        NewRewardCostCoins = reward.CostCoins;
        NewRewardExtraMinutes = reward.ExtraMinutes;
    }

    [RelayCommand]
    private void CancelEditReward()
    {
        EditingRewardId = null;
        NewRewardTitle = string.Empty;
        NewRewardCostCoins = 50;
        NewRewardExtraMinutes = 30;
    }

    [RelayCommand]
    private void SaveEditReward()
    {
        if (string.IsNullOrWhiteSpace(NewRewardTitle))
        {
            StatusMessage = "Zadajte názov odmeny.";
            return;
        }

        var existing = EditingRewardId is not null
            ? Rewards.FirstOrDefault(r => r.Id == EditingRewardId)
            : null;

        if (existing is not null)
        {
            existing.Title = NewRewardTitle.Trim();
            existing.CostCoins = Math.Clamp(NewRewardCostCoins, 1, 5000);
            existing.ExtraMinutes = Math.Clamp(NewRewardExtraMinutes, 0, 240);
            EditingRewardId = null;
            NewRewardTitle = string.Empty;
            StatusMessage = $"Odmena „{existing.Title}“ bola upravená.";
            _onStateChanged();
            return;
        }

        AddReward();
    }

    [RelayCommand]
    private void AddReward()
    {
        if (string.IsNullOrWhiteSpace(NewRewardTitle))
        {
            StatusMessage = "Zadajte názov odmeny.";
            return;
        }

        Rewards.Add(new RewardShopItem
        {
            Id = Guid.NewGuid().ToString("N"),
            Title = NewRewardTitle.Trim(),
            CostCoins = Math.Clamp(NewRewardCostCoins, 1, 5000),
            ExtraMinutes = Math.Clamp(NewRewardExtraMinutes, 0, 240)
        });

        NewRewardTitle = string.Empty;
        StatusMessage = "Odmena bola pridaná do obchodu.";
        _onStateChanged();
    }

    [RelayCommand]
    private void DeleteReward(RewardShopItem? reward) => RemoveReward(reward);

    [RelayCommand]
    private void RemoveReward(RewardShopItem? reward)
    {
        if (reward is null)
            return;

        if (EditingRewardId == reward.Id)
            CancelEditReward();

        Rewards.Remove(reward);
        _onStateChanged();
    }

    /// <summary>
    /// Formats a timestamp into a human-friendly Slovak relative label
    /// (<c>Práve teraz</c>, <c>Pred X min</c>, <c>Pred X h</c>, <c>Včera</c>).
    /// </summary>
    public static string FormatRelativeTimeSk(DateTimeOffset timestamp, DateTimeOffset now)
    {
        var elapsed = now - timestamp;
        if (elapsed.TotalSeconds < 60)
            return "Práve teraz";

        if (elapsed.TotalMinutes < 60)
            return $"Pred {(int)elapsed.TotalMinutes} min";

        if (elapsed.TotalHours < 24)
            return $"Pred {(int)elapsed.TotalHours} h";

        if (elapsed.TotalHours < 48)
            return "Včera";

        return $"Pred {(int)elapsed.TotalDays} d";
    }

    [RelayCommand]
    private async Task CheckBridgeStatusAsync(CancellationToken ct)
    {
        if (IsSubmitting)
            return;

        IsSubmitting = true;
        try
        {
            var status = await _agentBridge.GetStatusAsync(ct);
            IsBridgeOnline = status.IsReachable && status.IsEnforced;
            BridgeStatusText = status.Message;
        }
        finally
        {
            IsSubmitting = false;
        }
    }

    [RelayCommand]
    private void SaveTimeSettings()
    {
        StatusMessage = "Časové limity a večierka boli uložené.";
        _onStateChanged();
    }

    [RelayCommand]
    private void ToggleLanguage()
    {
        Language = Language == AppLanguage.Sk ? AppLanguage.En : AppLanguage.Sk;
        _onStateChanged();
    }

    [RelayCommand]
    private void SwitchToChildMode() => _onSwitchToChildMode();

    [RelayCommand]
    private void SignOut() => _onSignOut();
}
