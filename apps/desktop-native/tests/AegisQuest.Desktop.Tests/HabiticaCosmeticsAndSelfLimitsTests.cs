using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;
using AegisQuest.Desktop.ViewModels;
using Xunit;

namespace AegisQuest.Desktop.Tests;

public sealed class HabiticaCosmeticsAndSelfLimitsTests
{
    [Fact]
    public void CosmeticCatalog_Has14ItemsAnd2FreeStarters()
    {
        Assert.Equal(14, CosmeticCatalog.All.Count);
        Assert.Equal(2, CosmeticCatalog.All.Count(i => i.CostCoins == 0));
        Assert.NotNull(CosmeticCatalog.FindById("outfit_explorer"));
        Assert.NotNull(CosmeticCatalog.FindById("pet_fox"));
    }

    [Fact]
    public void ChildSelfLimitGuard_NeverExceedsParentLimitOrUnblocksBlockedApp()
    {
        // Parent blocked -> child cannot set limit
        Assert.Null(ChildSelfLimitGuard.ClampChildSelfCap(parentBlocked: true, parentUnlimited: false, parentCapMinutes: 0, requestedChildCapMinutes: 30));
        // Parent cap 45m, child requests 90m -> clamped to 45m
        Assert.Equal(45, ChildSelfLimitGuard.ClampChildSelfCap(parentBlocked: false, parentUnlimited: false, parentCapMinutes: 45, requestedChildCapMinutes: 90));
        // Parent cap 45m, child requests 20m -> allowed (stricter!)
        Assert.Equal(20, ChildSelfLimitGuard.ClampChildSelfCap(parentBlocked: false, parentUnlimited: false, parentCapMinutes: 45, requestedChildCapMinutes: 20));
        // Parent unlimited, child requests 30m -> allowed
        Assert.Equal(30, ChildSelfLimitGuard.ClampChildSelfCap(parentBlocked: false, parentUnlimited: true, parentCapMinutes: -1, requestedChildCapMinutes: 30));
    }

    [Fact]
    public void ChildSelfLimitGuard_PreventsChildFromDeletingParentHabit()
    {
        var parentHabit = new HabitGoal { Id = "h1", Title = "Čítanie", CreatedBy = CreatedByRole.Parent };
        var childHabit = new HabitGoal { Id = "h2", Title = "Kreslenie", CreatedBy = CreatedByRole.Child };

        Assert.False(ChildSelfLimitGuard.CanDeleteHabit(parentHabit, CreatedByRole.Child));
        Assert.True(ChildSelfLimitGuard.CanDeleteHabit(parentHabit, CreatedByRole.Parent));
        Assert.True(ChildSelfLimitGuard.CanDeleteHabit(childHabit, CreatedByRole.Child));
    }

    [Fact]
    public void ChildModeViewModel_BuyAndEquipCosmeticDeductsCosmeticGemsNotParentCoins()
    {
        var vm = CreateChildVm(coins: 50);
        vm.ActiveChild!.CosmeticGems = 100;
        var crown = CosmeticCatalog.FindById("hat_crown")!;

        vm.BuyOrEquipCosmeticCommand.Execute(crown);

        Assert.Equal(20, vm.ActiveChild.CosmeticGems);
        Assert.Equal(50, vm.ActiveChild.Coins); // Parent coins untouched!
        Assert.Contains("hat_crown", vm.ActiveChild.Avatar.OwnedCosmeticIds);
        Assert.Equal("hat_crown", vm.ActiveChild.Avatar.EquippedHat);
    }

    [Fact]
    public void ChildModeViewModel_CheckInHabitAwardsXpAndCoinsOncePerDay()
    {
        var vm = CreateChildVm(coins: 0);
        var habit = new HabitGoal { Id = "h1", Title = "Voda", RewardXp = 20, RewardCoins = 10 };
        vm.Habits.Add(habit);

        vm.CheckInHabitCommand.Execute(habit);
        vm.CheckInHabitCommand.Execute(habit); // duplicate same day ignored

        Assert.Equal(1, habit.StreakDays);
        Assert.Equal(21, vm.ActiveChild!.Xp); // 20 base XP * 1.05 (+5% Explorer Cape starter perk)
        Assert.Equal(10, vm.ActiveChild.Coins);
    }

    [Fact]
    public void ChildModeViewModel_AcknowledgeParentMessageMarksItRead()
    {
        var vm = CreateChildVm(coins: 0);
        var msg = new ParentMessage { Id = "m1", Text = "Skvelá práca dnes!" };
        vm.ParentMessages.Add(msg);

        Assert.True(vm.HasUnreadMessage);
        vm.AcknowledgeParentMessageCommand.Execute(msg);
        Assert.False(vm.HasUnreadMessage);
        Assert.True(msg.IsAcknowledged);
    }

    private static ChildModeViewModel CreateChildVm(int coins) =>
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
                Coins = coins,
                DailyLimitMinutes = 90
            }
        };

    private sealed class NullFilePickerService : IFilePickerService
    {
        public Task<SelectedProofPhoto?> PickImageProofAsync(CancellationToken ct = default) =>
            Task.FromResult<SelectedProofPhoto?>(null);
    }
}
