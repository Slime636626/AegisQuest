using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;
using AegisQuest.Desktop.ViewModels;
using Xunit;

namespace AegisQuest.Desktop.Tests;

public sealed class UiUxV10Tests
{
    private sealed class StubAgentBridge : ILocalAgentBridgeClient
    {
        public string BaseUrl => "http://127.0.0.1:47891";
        public bool HasBearerToken => true;

        public Task<AgentBridgeStatus> CheckHealthAsync(CancellationToken ct = default) =>
            Task.FromResult(new AgentBridgeStatus(true, true, "OK", 1000, DateTimeOffset.UtcNow));

        public Task<AgentBridgeStatus> GetStatusAsync(CancellationToken ct = default) =>
            Task.FromResult(new AgentBridgeStatus(true, true, "OK", 1000, DateTimeOffset.UtcNow));
    }

    private sealed class StubAppsScanner : IInstalledAppsScanner
    {
        public IReadOnlyList<DetectedDesktopApp> ScanInstalledApps() => [];
    }

    private sealed class StubFilePicker : IFilePickerService
    {
        public Task<SelectedProofPhoto?> PickImageProofAsync(CancellationToken ct = default) =>
            Task.FromResult<SelectedProofPhoto?>(null);
    }

    private static ParentCenterViewModel CreateParentVm() =>
        new(new StubAgentBridge(), new StubAppsScanner(), () => { }, () => { }, () => { });

    private static ChildModeViewModel CreateChildVm() =>
        new(new QuestProofValidator(), new StubFilePicker(), _ => { }, () => { }, () => { });

    [Fact]
    public void ChildMode_FourTabNavigation_AndSelfGoalToggle_Work()
    {
        var vm = CreateChildVm();
        vm.ActiveChild = new ChildProfile
        {
            Id = "c1",
            DisplayName = "Lukáš",
            Age = 10,
            DailyLimitMinutes = 120,
            UsedSecondsToday = 3600 // 50% used
        };
        vm.RefreshDerivedState();

        Assert.True(vm.IsHeroTab);
        Assert.Equal(50.0, vm.TimeGaugePercent, 1);
        Assert.Equal(135.0, vm.TimeGaugeSweepAngle, 1);

        vm.SelectChildTabCommand.Execute("Apps");
        Assert.True(vm.IsAppsTab);
        Assert.False(vm.IsHeroTab);

        vm.SelectChildTabCommand.Execute("Quests");
        Assert.True(vm.IsQuestsTab);

        vm.SelectChildTabCommand.Execute("Shop");
        Assert.True(vm.IsShopTab);

        Assert.False(vm.IsSelfGoalExpanded);
        vm.ToggleSelfGoalCommand.Execute(null);
        Assert.True(vm.IsSelfGoalExpanded);
    }

    [Fact]
    public void ParentCenter_AppSearchAndCategoryFiltering_Work()
    {
        var vm = CreateParentVm();
        vm.AppRules.Add(new AppAccessRule { Id = "1", Name = "Minecraft", TargetPattern = "minecraft", AppCategory = AppCategory.VideoGames, IsAllowed = true, DailyMinutes = 60 });
        vm.AppRules.Add(new AppAccessRule { Id = "2", Name = "YouTube", TargetPattern = "youtube.com", AppCategory = AppCategory.VideoMedia, IsAllowed = true, DailyMinutes = 45 });
        vm.AppRules.Add(new AppAccessRule { Id = "3", Name = "Duolingo", TargetPattern = "duolingo.com", AppCategory = AppCategory.Educational, IsAllowed = true, DailyMinutes = 120 });
        vm.AppRules.Add(new AppAccessRule { Id = "4", Name = "TikTok", TargetPattern = "tiktok.com", AppCategory = AppCategory.Social, IsAllowed = false, DailyMinutes = 0 });
        vm.RefreshFilteredApps();

        Assert.Equal(4, vm.FilteredAppRules.Count);

        vm.SetAppFilterCommand.Execute("Hry");
        Assert.Single(vm.FilteredAppRules);
        Assert.Equal("Minecraft", vm.FilteredAppRules[0].Name);

        vm.SetAppFilterCommand.Execute("Zablokované");
        Assert.Single(vm.FilteredAppRules);
        Assert.Equal("TikTok", vm.FilteredAppRules[0].Name);

        vm.SetAppFilterCommand.Execute("Všetky");
        vm.AppSearchQuery = "duo";
        Assert.Single(vm.FilteredAppRules);
        Assert.Equal("Duolingo", vm.FilteredAppRules[0].Name);
    }

    [Fact]
    public void ParentCenter_QuickActions_GrantMinutesAndTogglePause()
    {
        var vm = CreateParentVm();
        vm.Children.Add(new ChildProfile
        {
            Id = "c1",
            DisplayName = "Ema",
            Age = 9,
            DailyLimitMinutes = 90,
            RemainingMinutesToday = 90
        });
        vm.RefreshOverviewStats();

        Assert.Equal(270.0, vm.PrimaryChildSweepAngle, 1);

        vm.GrantQuickMinutesCommand.Execute("15");
        Assert.Equal(105, vm.Children[0].DailyLimitMinutes);
        Assert.Equal(105, vm.Children[0].RemainingMinutesToday);

        Assert.False(vm.IsPaused);
        Assert.Equal("Pauza", vm.PauseButtonLabel);

        vm.TogglePauseCommand.Execute(null);
        Assert.True(vm.IsPaused);
        Assert.Equal("Pokračovať", vm.PauseButtonLabel);
    }

    [Fact]
    public void ParentCenter_CommandPalette_FiltersAndExecutes()
    {
        var vm = CreateParentVm();
        vm.OpenCommandPaletteCommand.Execute(null);
        Assert.True(vm.IsCommandPaletteOpen);
        Assert.True(vm.CommandResults.Count >= 10);

        vm.CommandSearchQuery = "Rutiny";
        Assert.Contains(vm.CommandResults, c => c.Id == "nav_routines");

        var routinesCmd = vm.CommandResults.First(c => c.Id == "nav_routines");
        vm.ExecuteCommandResultCommand.Execute(routinesCmd);

        Assert.False(vm.IsCommandPaletteOpen);
        Assert.True(vm.IsRoutinesTab);
    }

    [Fact]
    public void ParentCenter_BuildTimelineSegments_SplitsOvernightRoutines()
    {
        var routines = new[]
        {
            new RoutineRule
            {
                Id = "r1",
                Name = "Škola",
                Icon = "🏫",
                IsEnabled = true,
                StartTime = "08:00",
                EndTime = "14:00",
                CategoryMode = RoutineCategoryMode.Block
            },
            new RoutineRule
            {
                Id = "r2",
                Name = "Večierka",
                Icon = "🌙",
                IsEnabled = true,
                StartTime = "21:00",
                EndTime = "07:00",
                CategoryMode = RoutineCategoryMode.AllowOnly
            },
            new RoutineRule
            {
                Id = "r3",
                Name = "Vypnutá",
                Icon = "⏸",
                IsEnabled = false,
                StartTime = "15:00",
                EndTime = "16:00"
            }
        };

        var segments = ParentCenterViewModel.BuildTimelineSegments(routines);
        Assert.Equal(3, segments.Count); // 1 for Škola + 2 split segments for Večierka
        Assert.Contains(segments, s => s.Name == "Škola" && Math.Abs(s.WidthFraction - 0.25) < 0.01);
        Assert.Contains(segments, s => s.Name == "Večierka" && Math.Abs(s.StartFraction - (21.0 / 24.0)) < 0.01);
        Assert.Contains(segments, s => s.Name == "Večierka" && s.StartFraction == 0.0);
    }
}
