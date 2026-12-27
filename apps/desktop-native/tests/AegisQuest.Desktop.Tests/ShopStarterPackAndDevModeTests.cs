using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;
using AegisQuest.Desktop.ViewModels;
using Xunit;

namespace AegisQuest.Desktop.Tests;

public sealed class ShopStarterPackAndDevModeTests
{
    [Fact]
    public void AddStarterPack_Adds5CuratedItemsWithoutDuplicates()
    {
        var vm = CreateParentVm();

        vm.AddStarterPackCommand.Execute(null);
        Assert.Equal(5, vm.Rewards.Count);

        // Calling again must not duplicate items
        vm.AddStarterPackCommand.Execute(null);
        Assert.Equal(5, vm.Rewards.Count);
    }

    [Fact]
    public void RewardCrud_StartEditSaveAndDeleteWorkInPlace()
    {
        var vm = CreateParentVm();
        vm.AddStarterPackCommand.Execute(null);

        var first = vm.Rewards[0];
        var originalId = first.Id;

        vm.StartEditRewardCommand.Execute(first);
        Assert.True(vm.IsEditingReward);

        vm.NewRewardTitle = "+20 min extra";
        vm.NewRewardCostCoins = 25;
        vm.NewRewardExtraMinutes = 20;
        vm.SaveEditRewardCommand.Execute(null);

        Assert.False(vm.IsEditingReward);
        Assert.Equal(5, vm.Rewards.Count);
        Assert.Equal(originalId, vm.Rewards[0].Id);
        Assert.Equal("+20 min extra", vm.Rewards[0].Title);
        Assert.Equal(25, vm.Rewards[0].CostCoins);
        Assert.Equal(20, vm.Rewards[0].ExtraMinutes);

        vm.DeleteRewardCommand.Execute(vm.Rewards[0]);
        Assert.Equal(4, vm.Rewards.Count);
    }

    [Fact]
    public void DeveloperMode_DefaultsToFalseAndToggles()
    {
        var vm = CreateParentVm();
        Assert.False(vm.IsDeveloperMode);

        vm.IsDeveloperMode = true;
        Assert.True(vm.IsDeveloperMode);
    }

    [Fact]
    public void ChildMode_CurrencyLabelsUseCoinsAndTimeGems()
    {
        var vm = new ChildModeViewModel(
            new QuestProofValidator(),
            new NullFilePickerService(),
            _ => { },
            () => { },
            () => { })
        {
            ActiveChild = new ChildProfile { Id = "c1", DisplayName = "Eli", Coins = 35, CosmeticGems = 120 }
        };

        Assert.Contains("Time Gems", vm.CoinsDisplay);
        Assert.Contains("35", vm.CoinsDisplay);
        Assert.Contains("Coins", vm.CosmeticGemsDisplay);
        Assert.Contains("120", vm.CosmeticGemsDisplay);
    }

    private static ParentCenterViewModel CreateParentVm() =>
        new(
            new DummyBridgeClient(),
            new DummyAppsScanner(),
            () => { },
            () => { },
            () => { });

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
