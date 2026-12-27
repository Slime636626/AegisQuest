using System.Security.Cryptography;
using System.Text;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;

namespace AegisQuest.Desktop.ViewModels;

/// <summary>
/// Account-first onboarding steps for initial unconfigured startup (zero fake/mock families, no 6-digit pairing step).
/// </summary>
public enum OnboardingStep
{
    Auth,
    SelectDeviceRole,
    CreateFamily,
    AddFirstChild
}

/// <summary>
/// ViewModel guiding parents through Account-First onboarding:
/// Auth (Google or Email/Password) → SelectDeviceRole (Parent vs Child device) → CreateFamily → AddFirstChild.
/// </summary>
public sealed partial class OnboardingViewModel(
    IFirebaseAuthClient authClient,
    ILocalAgentBridgeClient agentBridge,
    Action<FamilyWorkspaceState, AppMode> onOnboardingComplete) : ObservableObject
{
    private readonly IFirebaseAuthClient _authClient = authClient ?? throw new ArgumentNullException(nameof(authClient));
    private readonly ILocalAgentBridgeClient _agentBridge = agentBridge ?? throw new ArgumentNullException(nameof(agentBridge));
    private readonly Action<FamilyWorkspaceState, AppMode> _onOnboardingComplete =
        onOnboardingComplete ?? throw new ArgumentNullException(nameof(onOnboardingComplete));

    private AuthSession? _currentSession;

    [ObservableProperty]
    public partial OnboardingStep CurrentStep { get; set; } = OnboardingStep.Auth;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(AuthSubmitButtonText))]
    public partial bool IsRegisterMode { get; set; }

    [ObservableProperty]
    public partial string Email { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string Password { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string SignedInEmail { get; set; } = string.Empty;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(IsParentDeviceSelected), nameof(IsChildDeviceSelected), nameof(FinishButtonText))]
    public partial DeviceRole SelectedDeviceRole { get; set; } = DeviceRole.ParentOnlyDevice;

    [ObservableProperty]
    public partial string FamilyName { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string FirstChildName { get; set; } = string.Empty;

    [ObservableProperty]
    public partial int FirstChildAge { get; set; } = 9;

    [ObservableProperty]
    public partial int FirstChildDailyLimitMinutes { get; set; } = 90;

    [ObservableProperty]
    public partial string StatusMessage { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string ErrorMessage { get; set; } = string.Empty;

    [ObservableProperty]
    public partial bool IsBusy { get; set; }

    /// <summary>True when a Firebase Web API key is available from environment or .env.local.</summary>
    public bool IsFirebaseConfigured => _authClient.IsConfigured;

    public bool IsAuthStep => CurrentStep == OnboardingStep.Auth;
    public bool IsSelectDeviceRoleStep => CurrentStep == OnboardingStep.SelectDeviceRole;
    public bool IsCreateFamilyStep => CurrentStep == OnboardingStep.CreateFamily;
    public bool IsAddFirstChildStep => CurrentStep == OnboardingStep.AddFirstChild;

    public bool IsParentDeviceSelected => SelectedDeviceRole == DeviceRole.ParentOnlyDevice;
    public bool IsChildDeviceSelected => SelectedDeviceRole == DeviceRole.ChildDevice;

    public string AuthSubmitButtonText => IsRegisterMode ? "Vytvoriť účet" : "Prihlásiť sa";
    public string FinishButtonText => IsChildDeviceSelected
        ? "Dokončiť a spustiť detský režim"
        : "Dokončiť a otvoriť prehľad";

    partial void OnCurrentStepChanged(OnboardingStep value)
    {
        OnPropertyChanged(nameof(IsAuthStep));
        OnPropertyChanged(nameof(IsSelectDeviceRoleStep));
        OnPropertyChanged(nameof(IsCreateFamilyStep));
        OnPropertyChanged(nameof(IsAddFirstChildStep));
        ErrorMessage = string.Empty;
    }

    [RelayCommand]
    private void ToggleAuthMode()
    {
        IsRegisterMode = !IsRegisterMode;
        ErrorMessage = string.Empty;
        StatusMessage = string.Empty;
    }

    [RelayCommand]
    private void BackToAuthStep()
    {
        _currentSession = null;
        SignedInEmail = string.Empty;
        CurrentStep = OnboardingStep.Auth;
    }

    [RelayCommand]
    private void SelectParentDevice()
    {
        SelectedDeviceRole = DeviceRole.ParentOnlyDevice;
        CurrentStep = OnboardingStep.CreateFamily;
    }

    [RelayCommand]
    private void SelectChildDevice()
    {
        SelectedDeviceRole = DeviceRole.ChildDevice;
        CurrentStep = OnboardingStep.CreateFamily;
    }

    [RelayCommand]
    private void BackToSelectRoleStep() => CurrentStep = OnboardingStep.SelectDeviceRole;

    [RelayCommand]
    private async Task SubmitAuthAsync(CancellationToken ct)
    {
        ErrorMessage = string.Empty;
        StatusMessage = string.Empty;
        IsBusy = true;

        try
        {
            var result = IsRegisterMode
                ? await _authClient.SignUpWithEmailAsync(Email, Password, ct)
                : await _authClient.SignInWithEmailAsync(Email, Password, ct);

            if (!result.Succeeded || result.Session is null)
            {
                ErrorMessage = result.ErrorMessage ?? "Prihlásenie sa nepodarilo.";
                return;
            }

            _currentSession = result.Session;
            SignedInEmail = result.Session.Email;
            StatusMessage = string.Empty;
            CurrentStep = OnboardingStep.SelectDeviceRole;
        }
        finally
        {
            IsBusy = false;
        }
    }

    [RelayCommand]
    private async Task SignInWithGoogleAsync(CancellationToken ct)
    {
        ErrorMessage = string.Empty;
        StatusMessage = string.Empty;
        IsBusy = true;

        try
        {
            var result = await _authClient.SignInWithGoogleAsync(ct);
            if (!result.Succeeded || result.Session is null)
            {
                ErrorMessage = result.ErrorMessage ?? "Prihlásenie cez Google sa nepodarilo.";
                return;
            }

            _currentSession = result.Session;
            Email = result.Session.Email;
            SignedInEmail = result.Session.Email;
            StatusMessage = string.Empty;
            CurrentStep = OnboardingStep.SelectDeviceRole;
        }
        finally
        {
            IsBusy = false;
        }
    }

    [RelayCommand]
    private void CreateFamily()
    {
        ErrorMessage = string.Empty;

        if (string.IsNullOrWhiteSpace(FamilyName))
        {
            ErrorMessage = "Zadajte názov rodiny.";
            return;
        }

        CurrentStep = OnboardingStep.AddFirstChild;
    }

    [RelayCommand]
    private async Task FinishWithFirstChildAsync(CancellationToken ct)
    {
        ErrorMessage = string.Empty;
        if (string.IsNullOrWhiteSpace(FirstChildName))
        {
            ErrorMessage = IsChildDeviceSelected
                ? "Zadajte meno dieťaťa pre detské zariadenie."
                : "Zadajte meno dieťaťa alebo pokračujte bez neho.";
            return;
        }

        var state = BuildNewFamilyState();
        state.Children.Add(new ChildProfile
        {
            Id = Guid.NewGuid().ToString("N"),
            DisplayName = FirstChildName.Trim(),
            Age = Math.Clamp(FirstChildAge, 3, 18),
            DailyLimitMinutes = Math.Clamp(FirstChildDailyLimitMinutes, 15, 600),
            RemainingMinutesToday = Math.Clamp(FirstChildDailyLimitMinutes, 15, 600)
        });

        if (IsChildDeviceSelected)
        {
            _ = await _agentBridge.CheckHealthAsync(ct);
            _onOnboardingComplete(state, AppMode.ChildMode);
            return;
        }

        _onOnboardingComplete(state, AppMode.ParentCenter);
    }

    [RelayCommand]
    private void SkipFirstChildAndOpenParent()
    {
        if (IsChildDeviceSelected)
        {
            ErrorMessage = "Zadajte meno dieťaťa pre detské zariadenie.";
            return;
        }

        var state = BuildNewFamilyState();
        _onOnboardingComplete(state, AppMode.ParentCenter);
    }

    /// <summary>
    /// Computes a deterministic SHA-256 hex digest (kept for backward compatibility with legacy state checks).
    /// </summary>
    public static string HashPin(string pin)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(pin.Trim()));
        return Convert.ToHexString(bytes);
    }

    private FamilyWorkspaceState BuildNewFamilyState() => new()
    {
        FamilyId = Guid.NewGuid().ToString("N"),
        FamilyName = FamilyName.Trim(),
        ParentEmail = _currentSession?.Email ?? (string.IsNullOrWhiteSpace(SignedInEmail) ? (string.IsNullOrWhiteSpace(Email) ? null : Email.Trim()) : SignedInEmail.Trim()),
        TotpSecret = TotpAuthenticator.GenerateSecretBase32(),
        DeviceRole = SelectedDeviceRole,
        PairingCode = GeneratePairingCode(),
        IsPairedChildDevice = SelectedDeviceRole == DeviceRole.ChildDevice
    };

    private static string GeneratePairingCode()
    {
        const string alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        Span<byte> random = stackalloc byte[6];
        RandomNumberGenerator.Fill(random);
        var chars = new char[6];
        for (var i = 0; i < chars.Length; i++)
        {
            chars[i] = alphabet[random[i] % alphabet.Length];
        }
        return new string(chars);
    }
}
