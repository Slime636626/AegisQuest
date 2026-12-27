using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;
using AegisQuest.Desktop.ViewModels;
using Xunit;

namespace AegisQuest.Desktop.Tests;

public sealed class ThemePreferenceTests
{
    [Fact]
    public void ParentCenterViewModel_DefaultsToSystemTheme_AndSwitchesPersistently()
    {
        var savedCount = 0;
        var vm = new ParentCenterViewModel(
            new DummyBridgeClient(),
            new DummyAppsScanner(),
            () => { },
            () => { },
            () => savedCount++);

        Assert.Equal(ThemePreference.System, vm.ThemePreference);

        vm.SetThemeLightCommand.Execute(null);
        Assert.Equal(ThemePreference.Light, vm.ThemePreference);
        Assert.Equal(1, savedCount);

        vm.SetThemeDarkCommand.Execute(null);
        Assert.Equal(ThemePreference.Dark, vm.ThemePreference);
        Assert.Equal(2, savedCount);

        vm.SetThemeSystemCommand.Execute(null);
        Assert.Equal(ThemePreference.System, vm.ThemePreference);
        Assert.Equal(3, savedCount);
    }

    [Fact]
    public void FamilyWorkspaceState_DefaultsToSystemTheme()
    {
        var state = new FamilyWorkspaceState();
        Assert.Equal(ThemePreference.System, state.ThemePreference);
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

    private sealed class DummyAppsScanner : IInstalledAppsScanner
    {
        public IReadOnlyList<DetectedDesktopApp> ScanInstalledApps() => [];
    }
}
