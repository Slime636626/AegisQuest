using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;
using AegisQuest.Desktop.ViewModels;
using Xunit;

namespace AegisQuest.Desktop.Tests;

public sealed class TimeRequestAndNotificationTests
{
    [Fact]
    public void ChildMode_TimeRequestTargetsDailyLimitOrSpecificApp()
    {
        ParentRequestItem? captured = null;
        var vm = new ChildModeViewModel(
            new QuestProofValidator(),
            new NullFilePickerService(),
            req => captured = req,
            () => { },
            () => { })
        {
            ActiveChild = new ChildProfile { Id = "c1", DisplayName = "Eli", DailyLimitMinutes = 90 }
        };

        var minecraft = new AppAccessRule { Id = "a1", Name = "Minecraft", TargetPattern = "minecraft", DailyMinutes = 45 };
        vm.MyApps.Add(minecraft);

        // 1. Daily limit request
        vm.SetRequestedMinutesCommand.Execute("30");
        vm.AskParentMessage = "Dokončím úlohu";
        vm.AskParentCommand.Execute(null);

        Assert.NotNull(captured);
        Assert.Equal(30, captured.RequestedMinutes);
        Assert.Null(captured.TargetAppPattern);
        Assert.Equal("Eli žiada o +30 min (Denný limit)", captured.HeaderSummary);

        // 2. Specific app request
        vm.SelectedTimeRequestApp = minecraft;
        vm.SetRequestedMinutesCommand.Execute("45");
        vm.AskParentCommand.Execute(null);

        Assert.Equal(45, captured.RequestedMinutes);
        Assert.Equal("minecraft", captured.TargetAppPattern);
        Assert.Equal("Minecraft", captured.TargetAppLabel);
        Assert.Equal("Eli žiada o +45 min (Minecraft)", captured.HeaderSummary);
    }

    [Fact]
    public void ParentCenter_NotificationBannerShownOnlyOnParentOnlyDevice()
    {
        var vm = new ParentCenterViewModel(
            new DummyBridgeClient(),
            new DummyAppsScanner(),
            () => { },
            () => { },
            () => { });

        vm.PendingRequests.Add(new ParentRequestItem
        {
            Id = "r1",
            ChildName = "Eli",
            RequestedMinutes = 30,
            Message = "Prosím +30 min"
        });
        vm.SyncPendingQuests();

        // Child device must suppress notification banner
        vm.IsParentOnlyDevice = false;
        Assert.False(vm.ShowParentNotificationBanner);

        // Parent-only device must display notification banner
        vm.IsParentOnlyDevice = true;
        Assert.True(vm.ShowParentNotificationBanner);
    }

    [Fact]
    public void ParentCenter_ApprovingAppTimeRequestAddsExactMinutesToTargetApp()
    {
        var vm = new ParentCenterViewModel(
            new DummyBridgeClient(),
            new DummyAppsScanner(),
            () => { },
            () => { },
            () => { })
        {
            IsParentOnlyDevice = true
        };

        var rule = new AppAccessRule { Id = "a1", Name = "Minecraft", TargetPattern = "minecraft", DailyMinutes = 45, IsAllowed = true };
        vm.AppRules.Add(rule);

        var req = new ParentRequestItem
        {
            Id = "r2",
            ChildName = "Eli",
            TargetAppPattern = "minecraft",
            TargetAppLabel = "Minecraft",
            RequestedMinutes = 25,
            Message = "Ešte 25 min na stavbu"
        };
        vm.PendingRequests.Add(req);

        vm.ResolveRequestCommand.Execute(req);

        Assert.Equal(70, rule.DailyMinutes);
        Assert.Empty(vm.PendingRequests);
        Assert.False(vm.ShowParentNotificationBanner);
        Assert.Single(vm.AuditLog);
        Assert.Equal("TIME_REQUEST_APPROVED", vm.AuditLog[0].ActionType);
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

    private sealed class NullFilePickerService : IFilePickerService
    {
        public Task<SelectedProofPhoto?> PickImageProofAsync(CancellationToken ct = default) =>
            Task.FromResult<SelectedProofPhoto?>(null);
    }
}
