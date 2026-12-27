using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;
using AegisQuest.Desktop.ViewModels;
using Xunit;

namespace AegisQuest.Desktop.Tests;

public sealed class OnboardingFlowTests
{
    [Fact]
    public void Onboarding_StartsAtAuthStep()
    {
        var vm = new OnboardingViewModel(
            new FakeAuthClient(),
            new DummyBridgeClient(),
            (_, _) => { });

        Assert.Equal(OnboardingStep.Auth, vm.CurrentStep);
        Assert.True(vm.IsAuthStep);
        Assert.Equal("Prihlásiť sa", vm.AuthSubmitButtonText);

        vm.ToggleAuthModeCommand.Execute(null);
        Assert.Equal("Vytvoriť účet", vm.AuthSubmitButtonText);
    }

    [Fact]
    public async Task Onboarding_EmailAuthAdvancesToSelectDeviceRole()
    {
        var vm = new OnboardingViewModel(
            new FakeAuthClient(),
            new DummyBridgeClient(),
            (_, _) => { })
        {
            Email = "mama@example.com",
            Password = "secretpassword"
        };

        await vm.SubmitAuthCommand.ExecuteAsync(null);

        Assert.Equal(OnboardingStep.SelectDeviceRole, vm.CurrentStep);
        Assert.Equal("mama@example.com", vm.SignedInEmail);
    }

    [Fact]
    public async Task Onboarding_GoogleAuthAdvancesToSelectDeviceRole()
    {
        var vm = new OnboardingViewModel(
            new FakeAuthClient(),
            new DummyBridgeClient(),
            (_, _) => { });

        await vm.SignInWithGoogleCommand.ExecuteAsync(null);

        Assert.Equal(OnboardingStep.SelectDeviceRole, vm.CurrentStep);
        Assert.Equal("google-parent@example.com", vm.SignedInEmail);
    }

    [Fact]
    public async Task Onboarding_ParentDeviceChoiceCreatesParentOnlyState()
    {
        FamilyWorkspaceState? completedState = null;
        AppMode? completedMode = null;

        var vm = new OnboardingViewModel(
            new FakeAuthClient(),
            new DummyBridgeClient(),
            (state, mode) =>
            {
                completedState = state;
                completedMode = mode;
            });

        await vm.SignInWithGoogleCommand.ExecuteAsync(null);
        vm.SelectParentDeviceCommand.Execute(null);
        Assert.Equal(OnboardingStep.CreateFamily, vm.CurrentStep);
        Assert.True(vm.IsParentDeviceSelected);

        vm.FamilyName = "Naša rodina";
        vm.CreateFamilyCommand.Execute(null);
        Assert.Equal(OnboardingStep.AddFirstChild, vm.CurrentStep);

        vm.SkipFirstChildAndOpenParentCommand.Execute(null);

        Assert.NotNull(completedState);
        Assert.Equal(AppMode.ParentCenter, completedMode);
        Assert.Equal(DeviceRole.ParentOnlyDevice, completedState.DeviceRole);
        Assert.False(completedState.IsPairedChildDevice);
        Assert.False(string.IsNullOrWhiteSpace(completedState.TotpSecret));
    }

    [Fact]
    public async Task Onboarding_ChildDeviceChoiceCreatesChildStateAndEntersChildMode()
    {
        FamilyWorkspaceState? completedState = null;
        AppMode? completedMode = null;

        var vm = new OnboardingViewModel(
            new FakeAuthClient(),
            new DummyBridgeClient(),
            (state, mode) =>
            {
                completedState = state;
                completedMode = mode;
            });

        await vm.SignInWithGoogleCommand.ExecuteAsync(null);
        vm.SelectChildDeviceCommand.Execute(null);
        Assert.Equal(OnboardingStep.CreateFamily, vm.CurrentStep);
        Assert.True(vm.IsChildDeviceSelected);

        vm.FamilyName = "Naša rodina";
        vm.CreateFamilyCommand.Execute(null);
        vm.FirstChildName = "Eli";
        await vm.FinishWithFirstChildCommand.ExecuteAsync(null);

        Assert.NotNull(completedState);
        Assert.Equal(AppMode.ChildMode, completedMode);
        Assert.Equal(DeviceRole.ChildDevice, completedState.DeviceRole);
        Assert.True(completedState.IsPairedChildDevice);
        Assert.False(string.IsNullOrWhiteSpace(completedState.TotpSecret));
        Assert.Single(completedState.Children);
    }

    private sealed class FakeAuthClient : IFirebaseAuthClient
    {
        public bool IsConfigured => true;

        public Task<AuthResult> SignInWithEmailAsync(string email, string password, CancellationToken ct = default) =>
            Task.FromResult(new AuthResult(true, new AuthSession("u1", email, "id-1", "ref-1", DateTimeOffset.UtcNow.AddHours(1))));

        public Task<AuthResult> SignUpWithEmailAsync(string email, string password, CancellationToken ct = default) =>
            Task.FromResult(new AuthResult(true, new AuthSession("u2", email, "id-2", "ref-2", DateTimeOffset.UtcNow.AddHours(1))));

        public Task<AuthResult> SignInWithGoogleAsync(CancellationToken ct = default) =>
            Task.FromResult(new AuthResult(true, new AuthSession("ug", "google-parent@example.com", "id-g", "ref-g", DateTimeOffset.UtcNow.AddHours(1))));

        public Task<AuthResult> SignInWithGoogleIdTokenAsync(string googleIdToken, CancellationToken ct = default) =>
            Task.FromResult(new AuthResult(true, new AuthSession("ug", "google-parent@example.com", "id-g", "ref-g", DateTimeOffset.UtcNow.AddHours(1))));
    }

    private sealed class DummyBridgeClient : ILocalAgentBridgeClient
    {
        public string BaseUrl => LocalAgentBridgeClient.DefaultBaseUrl;
        public bool HasBearerToken => true;
        public Task<AgentBridgeStatus> CheckHealthAsync(CancellationToken ct = default) =>
            Task.FromResult(new AgentBridgeStatus(false, false, "offline"));
        public Task<AgentBridgeStatus> GetStatusAsync(CancellationToken ct = default) =>
            Task.FromResult(new AgentBridgeStatus(false, false, "offline"));
    }
}
