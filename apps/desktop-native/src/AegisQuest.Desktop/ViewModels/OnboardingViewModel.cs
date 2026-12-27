using System.Security.Cryptography;
using System.Text;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;

namespace AegisQuest.Desktop.ViewModels;

/// <summary>
/// Onboarding steps for initial unconfigured startup (zero fake/mock families).
/// </summary>
public enum OnboardingStep
{
    Auth,
    CreateFamily,
    AddFirstChild,
    PairChildDevice
}

/// <summary>
/// ViewModel guiding parents through Firebase Auth sign-in/registration, family creation,
/// adding their first child, or pairing a child device.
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
    public partial bool IsRegisterMode { get; set; }

    [ObservableProperty]
    public partial string Email { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string Password { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string FamilyName { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string ParentPin { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string FirstChildName { get; set; } = string.Empty;

    [ObservableProperty]
    public partial int FirstChildAge { get; set; } = 9;

    [ObservableProperty]
    public partial int FirstChildDailyLimitMinutes { get; set; } = 90;

    [ObservableProperty]
    public partial string PairingCodeInput { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string ChildDeviceNickname { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string StatusMessage { get; set; } = string.Empty;

    [ObservableProperty]
    public partial string ErrorMessage { get; set; } = string.Empty;

    [ObservableProperty]
    public partial bool IsBusy { get; set; }

    /// <summary>True when a Firebase Web API key is available from environment or .env.local.</summary>
    public bool IsFirebaseConfigured => _authClient.IsConfigured;

    public bool IsAuthStep => CurrentStep == OnboardingStep.Auth;
    public bool IsCreateFamilyStep => CurrentStep == OnboardingStep.CreateFamily;
    public bool IsAddFirstChildStep => CurrentStep == OnboardingStep.AddFirstChild;
    public bool IsPairChildDeviceStep => CurrentStep == OnboardingStep.PairChildDevice;

    partial void OnCurrentStepChanged(OnboardingStep value)
    {
        OnPropertyChanged(nameof(IsAuthStep));
        OnPropertyChanged(nameof(IsCreateFamilyStep));
        OnPropertyChanged(nameof(IsAddFirstChildStep));
        OnPropertyChanged(nameof(IsPairChildDeviceStep));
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
    private void ShowPairDeviceStep() => CurrentStep = OnboardingStep.PairChildDevice;

    [RelayCommand]
    private void BackToAuthStep() => CurrentStep = OnboardingStep.Auth;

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
            StatusMessage = "Prihlásenie úspešné. Vytvorte svoju rodinu.";
            CurrentStep = OnboardingStep.CreateFamily;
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
            StatusMessage = "Prihlásenie cez Google úspešné. Vytvorte svoju rodinu.";
            CurrentStep = OnboardingStep.CreateFamily;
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

        if (!string.IsNullOrWhiteSpace(ParentPin) && ParentPin.Trim().Length < 4)
        {
            ErrorMessage = "Rodičovský PIN musí mať aspoň 4 znaky.";
            return;
        }

        CurrentStep = OnboardingStep.AddFirstChild;
    }

    [RelayCommand]
    private void FinishWithFirstChild()
    {
        ErrorMessage = string.Empty;
        if (string.IsNullOrWhiteSpace(FirstChildName))
        {
            ErrorMessage = "Zadajte meno dieťaťa alebo pokračujte bez neho.";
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

        _onOnboardingComplete(state, AppMode.ParentCenter);
    }

    [RelayCommand]
    private void SkipFirstChildAndOpenParent()
    {
        var state = BuildNewFamilyState();
        _onOnboardingComplete(state, AppMode.ParentCenter);
    }

    [RelayCommand]
    private async Task PairChildDeviceAsync(CancellationToken ct)
    {
        ErrorMessage = string.Empty;
        StatusMessage = string.Empty;

        var code = PairingCodeInput.Trim().ToUpperInvariant();
        if (code.Length < 6)
        {
            ErrorMessage = "Zadajte párovací kód (aspoň 6 znakov).";
            return;
        }

        IsBusy = true;
        try
        {
            var bridgeStatus = await _agentBridge.CheckHealthAsync(ct);
            StatusMessage = bridgeStatus.IsReachable
                ? "Zariadenie je pripravené a spárované."
                : "Kód uložený. Ochrana sa pripojí hneď po spustení.";

            var state = new FamilyWorkspaceState
            {
                FamilyId = $"paired-{code}",
                FamilyName = string.Empty,
                TotpSecret = TotpAuthenticator.GenerateSecretBase32(),
                DeviceRole = DeviceRole.ChildDevice,
                PairingCode = code,
                IsPairedChildDevice = true,
                Children = string.IsNullOrWhiteSpace(ChildDeviceNickname)
                    ? []
                    :
                    [
                        new ChildProfile
                        {
                            Id = Guid.NewGuid().ToString("N"),
                            DisplayName = ChildDeviceNickname.Trim(),
                            Age = 10,
                            DailyLimitMinutes = 90,
                            RemainingMinutesToday = 90
                        }
                    ]
            };

            _onOnboardingComplete(state, AppMode.ChildMode);
        }
        finally
        {
            IsBusy = false;
        }
    }

    /// <summary>
    /// Computes a deterministic SHA-256 hex digest for the optional parent PIN.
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
        ParentEmail = _currentSession?.Email ?? (string.IsNullOrWhiteSpace(Email) ? null : Email.Trim()),
        ParentPinHash = string.IsNullOrWhiteSpace(ParentPin) ? null : HashPin(ParentPin),
        PairingCode = GeneratePairingCode(),
        IsPairedChildDevice = false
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
