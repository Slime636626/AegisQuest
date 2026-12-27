using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;
using AegisQuest.Desktop.ViewModels;
using Xunit;

namespace AegisQuest.Desktop.Tests;

public sealed class LiveMeterValuationAndMiniGameTests
{
    [Fact]
    public void LiveScreenTimeMeter_TicksOnlyInChildModeAndUpdatesClockDisplay()
    {
        var child = new ChildProfile
        {
            Id = "c1",
            DisplayName = "Tester",
            DailyLimitMinutes = 10,
            RemainingMinutesToday = 10
        };

        Assert.False(LiveScreenTimeMeter.TickSecond(child, AppMode.ParentCenter));
        Assert.Equal(0, child.UsedSecondsToday);

        for (var i = 0; i < 65; i++)
            Assert.True(LiveScreenTimeMeter.TickSecond(child, AppMode.ChildMode));

        Assert.Equal(65, child.UsedSecondsToday);
        Assert.Equal(9, child.RemainingMinutesToday);
        Assert.Equal("8m 55s", child.RemainingClockDisplay);
    }

    [Fact]
    public void CosmeticCatalog_ComputesEquippedBonusMultipliers()
    {
        var avatar = new HeroAvatarConfig
        {
            EquippedHat = "hat_crown",       // +15% coins
            EquippedOutfit = "outfit_star",  // +5% coins, +20% XP
            EquippedPet = "pet_dragon",      // +20% coins, +10% XP
            EquippedAura = "aura_gold"       // +15% coins
        };

        var (coinMult, xpMult) = CosmeticCatalog.ComputeBonusMultipliers(avatar);

        Assert.Equal(1.55, coinMult, precision: 2);
        Assert.Equal(1.30, xpMult, precision: 2);
    }

    [Fact]
    public void ChildHabitStartsPendingParentValuation_AndAwardsNoCoinsUntilValued()
    {
        var vm = CreateChildVm(energy: 2);
        vm.NewHabitTitle = "Ustlať posteľ";
        vm.AddChildHabitCommand.Execute(null);

        var habit = Assert.Single(vm.Habits);
        Assert.Equal(ValuationStatus.PendingParentValuation, habit.ValuationStatus);
        Assert.Equal(0, habit.RewardCoins);

        vm.CheckInHabitCommand.Execute(habit);
        Assert.Equal(0, vm.ActiveChild!.Coins);
        Assert.True(vm.ActiveChild.Xp > 0);
        Assert.Equal(3, vm.ActiveChild.HeroEnergy);
    }

    [Fact]
    public void ParentCenterViewModel_ValuatesHabitWithCoinsOrTrackingOnly()
    {
        var parentVm = new ParentCenterViewModel(
            new DummyBridgeClient(),
            new DummyAppsScanner(),
            () => { },
            () => { },
            () => { });

        var h1 = new HabitGoal { Id = "h1", Title = "Cvičenie", ValuationStatus = ValuationStatus.PendingParentValuation, RewardCoins = 0 };
        var h2 = new HabitGoal { Id = "h2", Title = "Voda", ValuationStatus = ValuationStatus.PendingParentValuation, RewardCoins = 0 };
        parentVm.Habits.Add(h1);
        parentVm.Habits.Add(h2);
        parentVm.SyncPendingQuests();

        Assert.Equal(2, parentVm.PendingValuationHabits.Count);

        parentVm.ValuateHabit(h1, 20);
        parentVm.ValuateHabit(h2, 0);

        Assert.Equal(ValuationStatus.ValuedWithCoins, h1.ValuationStatus);
        Assert.Equal(20, h1.RewardCoins);
        Assert.Equal(ValuationStatus.TrackingOnly, h2.ValuationStatus);
        Assert.Equal(0, h2.RewardCoins);
        Assert.Empty(parentVm.PendingValuationHabits);
    }

    [Fact]
    public void MiniGame_ConsumesEnergyAndAwardsCosmeticGemsNotParentCoins()
    {
        var vm = CreateChildVm(energy: 1);
        vm.ActiveChild!.Avatar.EquippedHat = "hat_crown"; // +15% bonus
        var gemsBefore = vm.ActiveChild.CosmeticGems;

        vm.PlayMiniGameCommand.Execute(null);
        Assert.Equal(0, vm.ActiveChild.HeroEnergy);
        Assert.Equal(0, vm.ActiveChild.Coins); // Mini-game NEVER awards parent coins!
        Assert.True(vm.ActiveChild.CosmeticGems > gemsBefore + 12); // boosted by crown + starter fox
        Assert.True(vm.ActiveChild.Xp > 0);

        var gemsAfterFirst = vm.ActiveChild.CosmeticGems;
        vm.PlayMiniGameCommand.Execute(null); // no energy left
        Assert.Equal(gemsAfterFirst, vm.ActiveChild.CosmeticGems);
    }

    private static ChildModeViewModel CreateChildVm(int energy) =>
        new(
            new QuestProofValidator(),
            new NullFilePickerService(),
            _ => { },
            () => { },
            () => { })
        {
            ActiveChild = new ChildProfile
            {
                Id = "c1",
                DisplayName = "Tester",
                Coins = 0,
                HeroEnergy = energy,
                DailyLimitMinutes = 90
            }
        };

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
