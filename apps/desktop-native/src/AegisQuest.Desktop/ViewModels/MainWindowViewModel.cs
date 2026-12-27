using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;

namespace AegisQuest.Desktop.ViewModels;

/// <summary>
/// Root shell ViewModel coordinating Onboarding, Kid-Friendly Child Mode, and Parent Control Center.
/// Starts cleanly empty when no family has been created or paired yet.
/// </summary>
public sealed partial class MainWindowViewModel : ObservableObject
{
    private readonly ILocalStateStore _stateStore;
    private FamilyWorkspaceState _workspaceState;

    [ObservableProperty]
    public partial AppMode CurrentMode { get; set; } = AppMode.Onboarding;

    [ObservableProperty]
    public partial bool IsPinPromptVisible { get; set; }

    [ObservableProperty]
    public partial string PinPromptInput { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string PinPromptError { get; set; } = string.Empty;

    /// <summary>Onboarding flow ViewModel.</summary>
    public OnboardingViewModel Onboarding { get; }

    /// <summary>Kid-friendly Child Mode ViewModel.</summary>
    public ChildModeViewModel ChildMode { get; }

    /// <summary>Parent Control Center ViewModel.</summary>
    public ParentCenterViewModel ParentCenter { get; }

    public bool IsOnboardingMode => CurrentMode == AppMode.Onboarding;
    public bool IsChildMode => CurrentMode == AppMode.ChildMode;
    public bool IsParentCenterMode => CurrentMode == AppMode.ParentCenter;

    /// <summary>
    /// Initializes a new instance of <see cref="MainWindowViewModel"/>.
    /// </summary>
    public MainWindowViewModel(
        IFirebaseAuthClient authClient,
        QuestProofValidator proofValidator,
        ILocalAgentBridgeClient agentBridge,
        IInstalledAppsScanner installedAppsScanner,
        IFilePickerService filePicker,
        ILocalStateStore stateStore)
    {
        ArgumentNullException.ThrowIfNull(authClient);
        ArgumentNullException.ThrowIfNull(proofValidator);
        ArgumentNullException.ThrowIfNull(agentBridge);
        ArgumentNullException.ThrowIfNull(installedAppsScanner);
        ArgumentNullException.ThrowIfNull(filePicker);
        _stateStore = stateStore ?? throw new ArgumentNullException(nameof(stateStore));

        _workspaceState = _stateStore.Load();

        Onboarding = new OnboardingViewModel(authClient, agentBridge, CompleteOnboarding);
        ChildMode = new ChildModeViewModel(
            proofValidator,
            filePicker,
            HandleAskParent,
            RequestParentZone,
            PersistState);
        ParentCenter = new ParentCenterViewModel(
            agentBridge,
            installedAppsScanner,
            SwitchToChildMode,
            SignOutAndReset,
            PersistState);

        ApplyWorkspaceToViewModels();

        if (!string.IsNullOrWhiteSpace(_workspaceState.FamilyId))
        {
            CurrentMode = _workspaceState.IsPairedChildDevice ? AppMode.ChildMode : AppMode.ParentCenter;
        }
        else
        {
            CurrentMode = AppMode.Onboarding;
        }
    }

    partial void OnCurrentModeChanged(AppMode value)
    {
        OnPropertyChanged(nameof(IsOnboardingMode));
        OnPropertyChanged(nameof(IsChildMode));
        OnPropertyChanged(nameof(IsParentCenterMode));
    }

    [RelayCommand]
    private void SwitchToChildMode()
    {
        SyncCollectionsToChildMode();
        CurrentMode = AppMode.ChildMode;
    }

    [RelayCommand]
    private void RequestParentZone()
    {
        if (string.IsNullOrWhiteSpace(_workspaceState.ParentPinHash) && string.IsNullOrWhiteSpace(_workspaceState.TotpSecret))
        {
            ParentCenter.SyncPendingQuests();
            CurrentMode = AppMode.ParentCenter;
            return;
        }

        PinPromptInput = string.Empty;
        PinPromptError = string.Empty;
        IsPinPromptVisible = true;
    }

    [RelayCommand]
    private void ConfirmParentPin()
    {
        var input = PinPromptInput.Trim();
        var totpValid = !string.IsNullOrWhiteSpace(_workspaceState.TotpSecret) &&
                        TotpAuthenticator.VerifyCode(_workspaceState.TotpSecret, input);
        var legacyPinValid = !string.IsNullOrWhiteSpace(_workspaceState.ParentPinHash) &&
                             string.Equals(OnboardingViewModel.HashPin(input), _workspaceState.ParentPinHash, StringComparison.Ordinal);

        if (totpValid || legacyPinValid || (string.IsNullOrWhiteSpace(_workspaceState.TotpSecret) && string.IsNullOrWhiteSpace(_workspaceState.ParentPinHash)))
        {
            IsPinPromptVisible = false;
            PinPromptInput = string.Empty;
            PinPromptError = string.Empty;
            ParentCenter.SyncPendingQuests();
            if (totpValid)
                ParentCenter.RecordAudit("PARENT_UNLOCK", "Odomknutie rodičovskej zóny cez 5-min offline kód.", authMethod: "OFFLINE_TOTP");
            CurrentMode = AppMode.ParentCenter;
            return;
        }

        PinPromptError = "Neplatný 5-min offline kód rodiča.";
    }

    [RelayCommand]
    private void CancelParentPin()
    {
        IsPinPromptVisible = false;
        PinPromptInput = string.Empty;
        PinPromptError = string.Empty;
    }

    private void CompleteOnboarding(FamilyWorkspaceState newState, AppMode targetMode)
    {
        _workspaceState = newState;
        ApplyWorkspaceToViewModels();
        PersistState();
        CurrentMode = targetMode;
    }

    private void HandleAskParent(ParentRequestItem request)
    {
        ParentCenter.PendingRequests.Insert(0, request);
        ParentCenter.SyncPendingQuests();
        PersistState();
    }

    private void SignOutAndReset()
    {
        ParentCenter.LockDeveloperModeCommand.Execute(null);
        _stateStore.Clear();
        _workspaceState = new FamilyWorkspaceState();
        ApplyWorkspaceToViewModels();
        CurrentMode = AppMode.Onboarding;
    }

    private void ApplyWorkspaceToViewModels()
    {
        ParentCenter.Language = _workspaceState.Language;
        ParentCenter.ThemePreference = _workspaceState.ThemePreference;
        ParentCenter.FamilyName = _workspaceState.FamilyName ?? string.Empty;
        ParentCenter.ParentEmail = _workspaceState.ParentEmail ?? string.Empty;
        ParentCenter.PairingCode = _workspaceState.PairingCode ?? string.Empty;
        ParentCenter.IsParentOnlyDevice = _workspaceState.DeviceRole == DeviceRole.ParentOnlyDevice;
        ParentCenter.IsDeveloperMode = _workspaceState.DeveloperMode;
        ParentCenter.TotpSecret = string.IsNullOrWhiteSpace(_workspaceState.TotpSecret)
            ? TotpAuthenticator.GenerateSecretBase32()
            : _workspaceState.TotpSecret;
        ParentCenter.RefreshTotpCommand.Execute(null);
        ParentCenter.CoParentEmails.Clear();
        foreach (var email in _workspaceState.CoParentEmails)
            ParentCenter.CoParentEmails.Add(email);
        ParentCenter.AuditLog.Clear();
        foreach (var entry in _workspaceState.AuditLog)
            ParentCenter.AuditLog.Add(entry);
        ParentCenter.GlobalDailyBudgetMinutes = _workspaceState.GlobalDailyBudgetMinutes;
        ParentCenter.BedtimeStart = _workspaceState.BedtimeStart;
        ParentCenter.BedtimeEnd = _workspaceState.BedtimeEnd;

        ParentCenter.Children.Clear();
        foreach (var child in _workspaceState.Children) ParentCenter.Children.Add(child);

        ParentCenter.AppRules.Clear();
        foreach (var rule in _workspaceState.AppRules) ParentCenter.AppRules.Add(rule);

        ParentCenter.CategoryLimits.Clear();
        foreach (var limit in _workspaceState.CategoryLimits) ParentCenter.CategoryLimits.Add(limit);
        ParentCenter.EnsureDefaultCategoryLimits();

        ParentCenter.IsWebFilterEnabled = _workspaceState.WebFilter.IsEnabled;
        ParentCenter.IsSafeSearchEnabled = _workspaceState.WebFilter.SafeSearchEnabled;
        foreach (var preset in ParentCenter.WebServicePresets)
            preset.IsBlocked = _workspaceState.WebFilter.BlockedServices.Contains(preset.Id, StringComparer.OrdinalIgnoreCase);

        ParentCenter.BlockedDomains.Clear();
        foreach (var domain in _workspaceState.WebFilter.BlockedDomains)
            ParentCenter.BlockedDomains.Add(domain);

        ParentCenter.Routines.Clear();
        foreach (var routine in _workspaceState.Routines)
            ParentCenter.Routines.Add(routine);

        ParentCenter.SelectedCountryCode = string.IsNullOrWhiteSpace(_workspaceState.CountryCode) ? "SK" : _workspaceState.CountryCode;
        ParentCenter.Holidays.Clear();
        foreach (var h in _workspaceState.Holidays)
            ParentCenter.Holidays.Add(h);
        if (ParentCenter.Holidays.Count > 0)
        {
            var pub = ParentCenter.Holidays.Count(h => h.Kind == HolidayKind.PublicHoliday);
            var sch = ParentCenter.Holidays.Count(h => h.Kind == HolidayKind.SchoolHoliday);
            ParentCenter.HolidaysStatusText = $"{ParentCenter.SelectedCountryCode} · {pub} sviatkov · {sch} prázdnin";
        }

        ParentCenter.Quests.Clear();
        foreach (var quest in _workspaceState.Quests) ParentCenter.Quests.Add(quest);

        ParentCenter.Habits.Clear();
        foreach (var habit in _workspaceState.Habits) ParentCenter.Habits.Add(habit);

        ParentCenter.ParentMessages.Clear();
        foreach (var msg in _workspaceState.ParentMessages) ParentCenter.ParentMessages.Add(msg);

        ParentCenter.Rewards.Clear();
        foreach (var reward in _workspaceState.Rewards) ParentCenter.Rewards.Add(reward);

        ParentCenter.PendingRequests.Clear();
        foreach (var req in _workspaceState.PendingRequests.Where(r => !r.IsResolved))
            ParentCenter.PendingRequests.Add(req);

        ParentCenter.SyncPendingQuests();
        SyncCollectionsToChildMode();
    }

    private void SyncCollectionsToChildMode()
    {
        ChildMode.Language = ParentCenter.Language;
        ChildMode.ActiveChild = ParentCenter.Children.FirstOrDefault();
        ChildMode.IsSafeWebEnabled = ParentCenter.IsWebFilterEnabled;

        ChildMode.MyApps.Clear();
        foreach (var rule in ParentCenter.AppRules)
            ChildMode.MyApps.Add(rule);

        ChildMode.ActiveRoutines.Clear();
        var now = DateTime.Now;
        foreach (var routine in RoutineEvaluator.GetActiveRoutines(
                     ParentCenter.Routines,
                     now.TimeOfDay,
                     now.DayOfWeek,
                     now.ToString("yyyy-MM-dd"),
                     ParentCenter.Holidays))
            ChildMode.ActiveRoutines.Add(routine);

        ChildMode.Quests.Clear();
        foreach (var quest in ParentCenter.Quests)
            ChildMode.Quests.Add(quest);

        ChildMode.Habits.Clear();
        foreach (var habit in ParentCenter.Habits)
            ChildMode.Habits.Add(habit);

        ChildMode.ParentMessages.Clear();
        foreach (var msg in ParentCenter.ParentMessages)
            ChildMode.ParentMessages.Add(msg);

        ChildMode.Rewards.Clear();
        foreach (var reward in ParentCenter.Rewards)
            ChildMode.Rewards.Add(reward);

        ChildMode.RefreshDerivedState();
    }

    private void PersistState()
    {
        _workspaceState.Language = ParentCenter.Language;
        _workspaceState.ThemePreference = ParentCenter.ThemePreference;
        _workspaceState.FamilyName = ParentCenter.FamilyName;
        _workspaceState.ParentEmail = ParentCenter.ParentEmail;
        _workspaceState.PairingCode = ParentCenter.PairingCode;
        _workspaceState.TotpSecret = ParentCenter.TotpSecret;
        _workspaceState.DeviceRole = ParentCenter.IsParentOnlyDevice ? DeviceRole.ParentOnlyDevice : _workspaceState.DeviceRole;
        _workspaceState.DeveloperMode = ParentCenter.IsDeveloperMode;
        _workspaceState.CoParentEmails = [.. ParentCenter.CoParentEmails];
        _workspaceState.AuditLog = [.. ParentCenter.AuditLog];
        _workspaceState.GlobalDailyBudgetMinutes = ParentCenter.GlobalDailyBudgetMinutes;
        _workspaceState.BedtimeStart = ParentCenter.BedtimeStart;
        _workspaceState.BedtimeEnd = ParentCenter.BedtimeEnd;
        _workspaceState.Children = [.. ParentCenter.Children];
        _workspaceState.AppRules = [.. ParentCenter.AppRules];
        _workspaceState.CategoryLimits = [.. ParentCenter.CategoryLimits];
        _workspaceState.WebFilter = new WebFilterSettings
        {
            IsEnabled = ParentCenter.IsWebFilterEnabled,
            SafeSearchEnabled = ParentCenter.IsSafeSearchEnabled,
            BlockedServices = [.. ParentCenter.WebServicePresets.Where(p => p.IsBlocked).Select(p => p.Id)],
            BlockedDomains = [.. ParentCenter.BlockedDomains]
        };
        _workspaceState.Routines = [.. ParentCenter.Routines];
        _workspaceState.CountryCode = ParentCenter.SelectedCountryCode;
        _workspaceState.Holidays = [.. ParentCenter.Holidays];
        _workspaceState.Quests = [.. ParentCenter.Quests];
        _workspaceState.Habits = [.. ParentCenter.Habits];
        _workspaceState.ParentMessages = [.. ParentCenter.ParentMessages];
        _workspaceState.Rewards = [.. ParentCenter.Rewards];
        _workspaceState.PendingRequests = [.. ParentCenter.PendingRequests];

        _stateStore.Save(_workspaceState);
        SyncCollectionsToChildMode();
    }
}
