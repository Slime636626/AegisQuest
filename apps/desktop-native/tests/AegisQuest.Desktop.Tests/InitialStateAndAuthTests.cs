using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;
using AegisQuest.Desktop.ViewModels;
using Xunit;

namespace AegisQuest.Desktop.Tests;

public sealed class InitialStateAndAuthTests
{
    [Fact]
    public void MainWindowViewModel_StartsCleanAndEmpty_WithoutFakeFamily()
    {
        var store = new InMemoryStateStore();
        var vm = new MainWindowViewModel(
            new UnconfiguredAuthClient(),
            new QuestProofValidator(),
            new DummyBridgeClient(),
            new DummyAppsScanner(),
            new NullFilePickerService(),
            store);

        Assert.Equal(AppMode.Onboarding, vm.CurrentMode);
        Assert.True(vm.IsOnboardingMode);
        Assert.Empty(vm.ParentCenter.FamilyName);
        Assert.Empty(vm.ParentCenter.Children);
        Assert.Empty(vm.ParentCenter.AppRules);
        Assert.Empty(vm.ParentCenter.Quests);
        Assert.Empty(vm.ParentCenter.Rewards);
        Assert.Empty(vm.ChildMode.MyApps);
        Assert.Empty(vm.ChildMode.Quests);
        Assert.Empty(vm.ChildMode.Rewards);
    }

    [Fact]
    public void LocalAgentBridgeClient_RejectsNonLoopbackHost()
    {
        using var http = new HttpClient();
        Assert.Throws<ArgumentException>(() =>
            new LocalAgentBridgeClient(http, baseUrl: "https://example.com:47891"));
    }

    [Fact]
    public void LocalAgentBridgeClient_GeneratesCsprngBearerToken()
    {
        var token1 = LocalAgentBridgeClient.GenerateCsprngBearerToken();
        var token2 = LocalAgentBridgeClient.GenerateCsprngBearerToken();

        Assert.NotEqual(token1, token2);
        Assert.True(token1.Length >= 40);
    }

    private sealed class InMemoryStateStore : ILocalStateStore
    {
        private FamilyWorkspaceState _state = new();
        public FamilyWorkspaceState Load() => _state;
        public void Save(FamilyWorkspaceState state) => _state = state;
        public void Clear() => _state = new FamilyWorkspaceState();
    }

    private sealed class UnconfiguredAuthClient : IFirebaseAuthClient
    {
        public bool IsConfigured => false;
        public Task<AuthResult> SignInWithEmailAsync(string email, string password, CancellationToken ct = default) =>
            Task.FromResult(new AuthResult(false, ErrorCode: "FIREBASE_API_KEY_MISSING"));
        public Task<AuthResult> SignUpWithEmailAsync(string email, string password, CancellationToken ct = default) =>
            Task.FromResult(new AuthResult(false, ErrorCode: "FIREBASE_API_KEY_MISSING"));
        public Task<AuthResult> SignInWithGoogleAsync(CancellationToken ct = default) =>
            Task.FromResult(new AuthResult(false, ErrorCode: "FIREBASE_API_KEY_MISSING"));
        public Task<AuthResult> SignInWithGoogleIdTokenAsync(string googleIdToken, CancellationToken ct = default) =>
            Task.FromResult(new AuthResult(false, ErrorCode: "FIREBASE_API_KEY_MISSING"));
    }

    private sealed class DummyAppsScanner : IInstalledAppsScanner
    {
        public IReadOnlyList<DetectedDesktopApp> ScanInstalledApps() => [];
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

    private sealed class NullFilePickerService : IFilePickerService
    {
        public Task<SelectedProofPhoto?> PickImageProofAsync(CancellationToken ct = default) =>
            Task.FromResult<SelectedProofPhoto?>(null);
    }
}
