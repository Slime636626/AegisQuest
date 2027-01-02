using System.Collections.ObjectModel;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;

namespace AegisQuest.Desktop.ViewModels;

/// <summary>
/// Active tab in the unified 4-tab Child Mode Adventure Hub.
/// </summary>
public enum ChildTab
{
    Hero,
    Apps,
    Quests,
    Shop
}

/// <summary>
/// Kid-friendly Child Mode ViewModel. Strictly avoids technical jargon so children see
/// only warm, simple Slovak/English language.
/// </summary>
public sealed partial class ChildModeViewModel(
    QuestProofValidator proofValidator,
    IFilePickerService filePicker,
    Action<ParentRequestItem> onAskParent,
    Action onRequestParentZone,
    Action onStateChanged) : ObservableObject
{
    private readonly QuestProofValidator _proofValidator = proofValidator ?? throw new ArgumentNullException(nameof(proofValidator));
    private readonly IFilePickerService _filePicker = filePicker ?? throw new ArgumentNullException(nameof(filePicker));
    private readonly Action<ParentRequestItem> _onAskParent = onAskParent ?? throw new ArgumentNullException(nameof(onAskParent));
    private readonly Action _onRequestParentZone = onRequestParentZone ?? throw new ArgumentNullException(nameof(onRequestParentZone));
    private readonly Action _onStateChanged = onStateChanged ?? throw new ArgumentNullException(nameof(onStateChanged));

    [ObservableProperty]
    public partial AppLanguage Language { get; set; } = AppLanguage.Sk;

    [ObservableProperty]
    public partial ChildTab SelectedChildTab { get; set; } = ChildTab.Hero;

    [ObservableProperty]
    public partial bool IsSelfGoalExpanded { get; set; }

    public bool IsHeroTab => SelectedChildTab == ChildTab.Hero;
    public bool IsAppsTab => SelectedChildTab == ChildTab.Apps;
    public bool IsQuestsTab => SelectedChildTab == ChildTab.Quests;
    public bool IsShopTab => SelectedChildTab == ChildTab.Shop;

    public string HeroTabLabel => Language == AppLanguage.Sk ? "Hrdina" : "Hero";
    public string AppsTabLabel => Language == AppLanguage.Sk ? "Appky" : "Apps";
    public string QuestsTabLabel => Language == AppLanguage.Sk ? "Úlohy" : "Quests";
    public string ShopTabLabel => Language == AppLanguage.Sk ? "Obchod" : "Shop";
    public string AskParentHeading => Language == AppLanguage.Sk ? "Potrebuješ viac času?" : "Need more time?";
    public string TimeGaugeSubtitle => Language == AppLanguage.Sk ? "zostáva dnes" : "left today";
    public string SelfGoalToggleText => IsSelfGoalExpanded
        ? (Language == AppLanguage.Sk ? "Skryť vlastný cieľ" : "Hide my goal")
        : (Language == AppLanguage.Sk ? "Môj vlastný cieľ" : "My own goal");

    /// <summary>Remaining screen time percentage (0..100) for the Hero arc gauge.</summary>
    public double TimeGaugePercent
    {
        get
        {
            if (ActiveChild is null || ActiveChild.DailyLimitMinutes <= 0)
                return 0;

            var limitSeconds = ActiveChild.DailyLimitMinutes * 60.0;
            var remainingSeconds = Math.Max(0, limitSeconds - ActiveChild.UsedSecondsToday);
            return Math.Clamp((remainingSeconds / limitSeconds) * 100.0, 0, 100);
        }
    }

    /// <summary>Sweep angle (0..270 degrees) for the Hero Avalonia Arc screen-time gauge.</summary>
    public double TimeGaugeSweepAngle => Math.Round(TimeGaugePercent * 2.7, 1);

    partial void OnSelectedChildTabChanged(ChildTab value)
    {
        OnPropertyChanged(nameof(IsHeroTab));
        OnPropertyChanged(nameof(IsAppsTab));
        OnPropertyChanged(nameof(IsQuestsTab));
        OnPropertyChanged(nameof(IsShopTab));
    }

    partial void OnIsSelfGoalExpandedChanged(bool value) =>
        OnPropertyChanged(nameof(SelfGoalToggleText));

    [RelayCommand]
    private void SelectChildTab(string tabName)
    {
        if (Enum.TryParse<ChildTab>(tabName, ignoreCase: true, out var tab))
            SelectedChildTab = tab;
    }

    [RelayCommand]
    private void ToggleSelfGoal() => IsSelfGoalExpanded = !IsSelfGoalExpanded;

    [ObservableProperty]
    public partial ChildProfile? ActiveChild { get; set; }

    [ObservableProperty]
    public partial AppAccessRule? SelectedAppDetail { get; set; }

    [ObservableProperty]
    public partial bool IsSafeWebEnabled { get; set; } = true;

    [ObservableProperty]
    public partial string AskParentMessage { get; set; } = string.Empty;

    [ObservableProperty]
    public partial AppAccessRule? SelectedTimeRequestApp { get; set; }

    [ObservableProperty]
    public partial int RequestedExtraMinutes { get; set; } = 15;

    [ObservableProperty]
    public partial string FeedbackMessage { get; set; } = string.Empty;

    [ObservableProperty]
    public partial bool IsFeedbackError { get; set; }

    [ObservableProperty]
    public partial bool IsBusy { get; set; }

    /// <summary>All tracked apps with color-coded remaining time bars.</summary>
    public ObservableCollection<AppAccessRule> MyApps { get; } = [];

    /// <summary>Active routines affecting the child right now.</summary>
    public ObservableCollection<RoutineRule> ActiveRoutines { get; } = [];

    /// <summary>Quests assigned to the child.</summary>
    public ObservableCollection<QuestItem> Quests { get; } = [];

    /// <summary>Rewards available for redemption with earned coins.</summary>
    public ObservableCollection<RewardShopItem> Rewards { get; } = [];

    /// <summary>Habitica-style cosmetics catalog purchasable with earned coins.</summary>
    public ObservableCollection<CosmeticItem> Cosmetics { get; } = [.. CosmeticCatalog.All];

    /// <summary>Daily habits and goals tracked by the child (and assigned by parent).</summary>
    public ObservableCollection<HabitGoal> Habits { get; } = [];

    /// <summary>Warm encouraging messages sent by the parent.</summary>
    public ObservableCollection<ParentMessage> ParentMessages { get; } = [];

    [ObservableProperty]
    public partial string NewHabitTitle { get; set; } = string.Empty;

    [ObservableProperty]
    public partial int ChildSelfDailyGoalMinutes { get; set; } = 90;

    [ObservableProperty]
    public partial int SelectedAppSelfCapMinutes { get; set; } = 60;

    public ParentMessage? LatestUnreadMessage => ParentMessages.FirstOrDefault(m => !m.IsAcknowledged);
    public bool HasUnreadMessage => LatestUnreadMessage is not null;
    public bool HasNoHabits => Habits.Count == 0;

    public string HeroHatIcon => CosmeticCatalog.FindById(ActiveChild?.Avatar.EquippedHat)?.Icon ?? string.Empty;
    public string HeroOutfitIcon => CosmeticCatalog.FindById(ActiveChild?.Avatar.EquippedOutfit)?.Icon ?? "🧭";
    public string HeroPetIcon => CosmeticCatalog.FindById(ActiveChild?.Avatar.EquippedPet)?.Icon ?? "🦊";
    public string HeroAuraIcon => CosmeticCatalog.FindById(ActiveChild?.Avatar.EquippedAura)?.Icon ?? "★";
    public Avalonia.Media.Imaging.WriteableBitmap HeroAvatarBitmap =>
        PixelArtSpriteRenderer.RenderHeroBitmap(ActiveChild?.Avatar, scale: 4);
    public string HeroMoodCaption => (ActiveChild?.StreakDays ?? 0) >= 3
        ? (Language == AppLanguage.Sk ? "Skvelá séria! Tvoj hrdina žiari!" : "Great streak! Your hero is shining!")
        : (Language == AppLanguage.Sk ? "Pripravený na dnešné dobrodružstvo!" : "Ready for today's adventure!");

    public string CosmeticsHeading => Language == AppLanguage.Sk ? "Kozmetický obchod" : "Hero shop";
    public string HabitsHeading => Language == AppLanguage.Sk ? "Návyky a ciele" : "Habits & goals";
    public string ParentMessageHeading => Language == AppLanguage.Sk ? "Odkaz od rodiča" : "Note from parent";
    public string AckMessageButtonText => Language == AppLanguage.Sk ? "Pochopil som" : "Got it";
    public string MyOwnLimitLabel => Language == AppLanguage.Sk ? "Môj vlastný limit" : "My own limit";

    // Kid-friendly localized labels (zero technical jargon!)
    public string GreetingTitle => ActiveChild is not null && !string.IsNullOrWhiteSpace(ActiveChild.DisplayName)
        ? (Language == AppLanguage.Sk ? $"Ahoj, {ActiveChild.DisplayName}!" : $"Hi, {ActiveChild.DisplayName}!")
        : (Language == AppLanguage.Sk ? "Ahoj, dobrodruh!" : "Hi, explorer!");

    public string TimeTodayHeading => Language == AppLanguage.Sk ? "Tvoj čas dnes" : "Your time today";
    public string MyAppsHeading => Language == AppLanguage.Sk ? "Moje appky" : "My apps";
    public string QuestsHeading => Language == AppLanguage.Sk ? "Úlohy" : "Quests";
    public string RewardsHeading => Language == AppLanguage.Sk ? "Odmeny" : "Rewards";
    public string ChoosePhotoButtonText => Language == AppLanguage.Sk ? "Vybrať fotku" : "Choose photo";
    public string SubmitQuestButtonText => Language == AppLanguage.Sk ? "Odoslať úlohu" : "Send quest";
    public string PhotoRequiredLabel => Language == AppLanguage.Sk ? "Pridaj fotku" : "Photo needed";
    public string AskParentButtonText => Language == AppLanguage.Sk ? "Požiadať o viac času" : "Ask for more time";
    public string AskParentPlaceholder => Language == AppLanguage.Sk
        ? "Napríklad: Môžem ešte 15 minút?"
        : "For example: Can I have 15 more minutes?";
    public string ParentZoneButtonText => Language == AppLanguage.Sk ? "Rodičovská zóna" : "Parent zone";
    public string EmptyAppsText => Language == AppLanguage.Sk
        ? "Rodič ti čoskoro pridá povolené appky."
        : "Your parent will add allowed apps soon.";
    public string EmptyQuestsText => Language == AppLanguage.Sk
        ? "Zatiaľ tu nemáš žiadne úlohy."
        : "No quests waiting right now.";
    public string EmptyRewardsText => Language == AppLanguage.Sk
        ? "Rodič ti tu pridá odmeny za hviezdičky a mince."
        : "Your parent will add rewards here soon.";
    public string RedeemButtonText => Language == AppLanguage.Sk ? "Vybrať odmenu" : "Get reward";
    public string WebSafetyPillText => IsSafeWebEnabled
        ? (Language == AppLanguage.Sk ? "Bezpečný internet zapnutý" : "Safe internet is on")
        : (Language == AppLanguage.Sk ? "Ochrana internetu vypnutá" : "Safe internet is off");
    public string ActiveRoutinesBannerText => ActiveRoutines.Count == 0
        ? string.Empty
        : (Language == AppLanguage.Sk
            ? $"Aktívne režimy: {string.Join(" · ", ActiveRoutines.Select(r => r.Name))}"
            : $"Active modes: {string.Join(" · ", ActiveRoutines.Select(r => r.Name))}");
    public string CloseDetailButtonText => Language == AppLanguage.Sk ? "Zavrieť" : "Close";
    public string RemainingTimeDisplay => ActiveChild is not null
        ? ActiveChild.RemainingClockDisplay
        : "0m 00s";
    public string HeroEnergyDisplay => ActiveChild is not null
        ? (Language == AppLanguage.Sk ? $"Energia: {ActiveChild.HeroEnergy}" : $"Energy: {ActiveChild.HeroEnergy}")
        : (Language == AppLanguage.Sk ? "Energia: 0" : "Energy: 0");
    public string PlayMiniGameButtonText => Language == AppLanguage.Sk ? "Blesková výzva (1 energia)" : "Flash challenge (1 energy)";
    public string LevelDisplay => ActiveChild is not null
        ? (Language == AppLanguage.Sk ? $"Úroveň {ActiveChild.Level}" : $"Level {ActiveChild.Level}")
        : (Language == AppLanguage.Sk ? "Úroveň 1" : "Level 1");
    public string XpDisplay => ActiveChild is not null ? $"{ActiveChild.Xp} XP" : "0 XP";
    public string CoinsDisplay => ActiveChild is not null
        ? $"💎 {ActiveChild.Coins} Time Gems"
        : "💎 0 Time Gems";
    public string CosmeticGemsDisplay => ActiveChild is not null
        ? $"🪙 {ActiveChild.CosmeticGems} Coins"
        : "🪙 0 Coins";
    public string StreakDisplay => ActiveChild is not null
        ? (Language == AppLanguage.Sk ? $"Séria: {ActiveChild.StreakDays} dní" : $"Streak: {ActiveChild.StreakDays} days")
        : (Language == AppLanguage.Sk ? "Séria: 0 dní" : "Streak: 0 days");

    public bool HasNoApps => MyApps.Count == 0;
    public bool HasNoQuests => Quests.Count == 0;
    public bool HasNoRewards => Rewards.Count == 0;
    public bool HasActiveRoutines => ActiveRoutines.Count > 0;
    public bool IsAppDetailOpen => SelectedAppDetail is not null;

    public string SelectedAppRoutinesText
    {
        get
        {
            if (SelectedAppDetail is null || ActiveRoutines.Count == 0)
                return Language == AppLanguage.Sk ? "Žiadne obmedzenia režimom" : "No mode limits right now";

            var matching = ActiveRoutines
                .Where(r => r.BlockedCategories.Contains(SelectedAppDetail.AppCategory))
                .Select(r => r.Name)
                .ToList();

            return matching.Count == 0
                ? (Language == AppLanguage.Sk ? "Žiadne obmedzenia režimom" : "No mode limits right now")
                : string.Join(" · ", matching);
        }
    }

    partial void OnLanguageChanged(AppLanguage value) => NotifyLabelsChanged();

    partial void OnIsSafeWebEnabledChanged(bool value) => OnPropertyChanged(nameof(WebSafetyPillText));

    partial void OnSelectedAppDetailChanged(AppAccessRule? value)
    {
        OnPropertyChanged(nameof(IsAppDetailOpen));
        OnPropertyChanged(nameof(SelectedAppRoutinesText));
    }

    partial void OnActiveChildChanged(ChildProfile? value)
    {
        OnPropertyChanged(nameof(GreetingTitle));
        OnPropertyChanged(nameof(RemainingTimeDisplay));
        OnPropertyChanged(nameof(TimeGaugePercent));
        OnPropertyChanged(nameof(TimeGaugeSweepAngle));
        OnPropertyChanged(nameof(HeroEnergyDisplay));
        OnPropertyChanged(nameof(LevelDisplay));
        OnPropertyChanged(nameof(XpDisplay));
        OnPropertyChanged(nameof(CoinsDisplay));
        OnPropertyChanged(nameof(CosmeticGemsDisplay));
        OnPropertyChanged(nameof(StreakDisplay));
    }

    /// <summary>Refreshes empty-state flags and stats after collection or child updates.</summary>
    public void RefreshDerivedState()
    {
        OnPropertyChanged(nameof(HasNoApps));
        OnPropertyChanged(nameof(HasNoQuests));
        OnPropertyChanged(nameof(HasNoRewards));
        OnPropertyChanged(nameof(HasNoHabits));
        OnPropertyChanged(nameof(LatestUnreadMessage));
        OnPropertyChanged(nameof(HasUnreadMessage));
        OnPropertyChanged(nameof(HeroHatIcon));
        OnPropertyChanged(nameof(HeroOutfitIcon));
        OnPropertyChanged(nameof(HeroPetIcon));
        OnPropertyChanged(nameof(HeroAuraIcon));
        OnPropertyChanged(nameof(HeroAvatarBitmap));
        OnPropertyChanged(nameof(HeroMoodCaption));
        OnPropertyChanged(nameof(HasActiveRoutines));
        OnPropertyChanged(nameof(ActiveRoutinesBannerText));
        OnPropertyChanged(nameof(WebSafetyPillText));
        OnPropertyChanged(nameof(SelectedAppRoutinesText));
        OnPropertyChanged(nameof(GreetingTitle));
        OnPropertyChanged(nameof(RemainingTimeDisplay));
        OnPropertyChanged(nameof(TimeGaugePercent));
        OnPropertyChanged(nameof(TimeGaugeSweepAngle));
        OnPropertyChanged(nameof(HeroEnergyDisplay));
        OnPropertyChanged(nameof(LevelDisplay));
        OnPropertyChanged(nameof(XpDisplay));
        OnPropertyChanged(nameof(CoinsDisplay));
        OnPropertyChanged(nameof(CosmeticGemsDisplay));
        OnPropertyChanged(nameof(StreakDisplay));
    }

    /// <summary>
    /// Returns all static kid-facing strings in the active language for automated jargon checks.
    /// </summary>
    public IReadOnlyList<string> GetAllVisibleCopy() =>
    [
        GreetingTitle,
        TimeTodayHeading,
        MyAppsHeading,
        QuestsHeading,
        RewardsHeading,
        ChoosePhotoButtonText,
        SubmitQuestButtonText,
        PhotoRequiredLabel,
        AskParentButtonText,
        AskParentPlaceholder,
        ParentZoneButtonText,
        EmptyAppsText,
        EmptyQuestsText,
        EmptyRewardsText,
        RedeemButtonText,
        WebSafetyPillText,
        CloseDetailButtonText,
        CosmeticsHeading,
        HabitsHeading,
        ParentMessageHeading,
        AckMessageButtonText,
        MyOwnLimitLabel,
        HeroEnergyDisplay,
        PlayMiniGameButtonText,
        RemainingTimeDisplay,
        LevelDisplay,
        XpDisplay,
        CoinsDisplay,
        CosmeticGemsDisplay,
        StreakDisplay
    ];

    [RelayCommand]
    private void OpenAppDetail(AppAccessRule? app)
    {
        SelectedAppDetail = app;
        if (app is not null)
        {
            SelectedAppSelfCapMinutes = app.ChildSelfCapMinutes ?? (app.IsUnlimited ? 60 : Math.Max(5, app.DailyMinutes));
        }
    }

    [RelayCommand]
    private void SaveSelectedAppSelfCap()
    {
        if (SelectedAppDetail is null)
            return;

        var clamped = ChildSelfLimitGuard.ClampChildSelfCap(
            !SelectedAppDetail.IsAllowed,
            SelectedAppDetail.IsUnlimited,
            SelectedAppDetail.DailyMinutes,
            SelectedAppSelfCapMinutes);

        if (!clamped.HasValue)
        {
            IsFeedbackError = true;
            FeedbackMessage = Language == AppLanguage.Sk
                ? "Túto appku zamkol rodič."
                : "Your parent locked this app.";
            return;
        }

        SelectedAppDetail.ChildSelfCapMinutes = clamped.Value;
        SelectedAppSelfCapMinutes = clamped.Value;
        IsFeedbackError = false;
        FeedbackMessage = Language == AppLanguage.Sk
            ? $"Tvoj vlastný limit pre {SelectedAppDetail.Name}: {clamped.Value} min."
            : $"Your own limit for {SelectedAppDetail.Name}: {clamped.Value} min.";
        _onStateChanged();
    }

    [RelayCommand]
    private void SaveChildDailyGoal()
    {
        if (ActiveChild is null)
            return;

        var clamped = Math.Clamp(ChildSelfDailyGoalMinutes, 15, Math.Max(15, ActiveChild.DailyLimitMinutes));
        ActiveChild.ChildSelfDailyLimitMinutes = clamped;
        ChildSelfDailyGoalMinutes = clamped;
        IsFeedbackError = false;
        FeedbackMessage = Language == AppLanguage.Sk
            ? $"Tvoj vlastný denný cieľ: {clamped} min."
            : $"Your own daily goal: {clamped} min.";
        _onStateChanged();
    }

    [RelayCommand]
    private void AcknowledgeParentMessage(ParentMessage? message)
    {
        var target = message ?? LatestUnreadMessage;
        if (target is null)
            return;

        target.AcknowledgedAtUtc = DateTimeOffset.UtcNow;
        OnPropertyChanged(nameof(LatestUnreadMessage));
        OnPropertyChanged(nameof(HasUnreadMessage));
        _onStateChanged();
    }

    [RelayCommand]
    private void BuyOrEquipCosmetic(CosmeticItem? item)
    {
        if (item is null || ActiveChild is null)
            return;

        var avatar = ActiveChild.Avatar;
        if (!avatar.OwnedCosmeticIds.Contains(item.Id, StringComparer.OrdinalIgnoreCase))
        {
            if (ActiveChild.CosmeticGems < item.CostCoins)
            {
                IsFeedbackError = true;
                FeedbackMessage = Language == AppLanguage.Sk
                    ? "Ešte ti chýba pár Coins. Splň návyk alebo Bleskovú výzvu!"
                    : "You need a few more Coins. Complete a habit or Flash challenge!";
                return;
            }

            ActiveChild.CosmeticGems -= item.CostCoins;
            avatar.OwnedCosmeticIds.Add(item.Id);
        }

        switch (item.Slot)
        {
            case CosmeticSlot.Hat:
                avatar.EquippedHat = item.Id;
                break;
            case CosmeticSlot.Outfit:
                avatar.EquippedOutfit = item.Id;
                break;
            case CosmeticSlot.Pet:
                avatar.EquippedPet = item.Id;
                break;
            case CosmeticSlot.Aura:
                avatar.EquippedAura = item.Id;
                break;
        }

        IsFeedbackError = false;
        FeedbackMessage = Language == AppLanguage.Sk
            ? $"Nasadené: {item.NameSk} {item.Icon}"
            : $"Equipped: {item.NameEn} {item.Icon}";
        RefreshDerivedState();
        _onStateChanged();
    }

    [RelayCommand]
    private void AddChildHabit()
    {
        if (string.IsNullOrWhiteSpace(NewHabitTitle))
            return;

        Habits.Add(new HabitGoal
        {
            Id = Guid.NewGuid().ToString("N"),
            Title = NewHabitTitle.Trim(),
            Icon = "⭐",
            Kind = HabitKind.Habit,
            TrackingMode = HabitTrackingMode.SimpleCheck,
            ValuationStatus = ValuationStatus.PendingParentValuation,
            CreatedBy = CreatedByRole.Child,
            RewardXp = 20,
            RewardCoins = 0
        });

        NewHabitTitle = string.Empty;
        IsFeedbackError = false;
        FeedbackMessage = Language == AppLanguage.Sk
            ? "Nový návyk pridaný! Čaká na ohodnotenie rodiča."
            : "New habit added! Waiting for parent review.";
        RefreshDerivedState();
        _onStateChanged();
    }

    [RelayCommand]
    private void PlayMiniGame()
    {
        if (ActiveChild is null)
            return;

        if (ActiveChild.HeroEnergy < 1)
        {
            IsFeedbackError = true;
            FeedbackMessage = Language == AppLanguage.Sk
                ? "Potrebuješ aspoň 1 energiu. Splň návyk alebo úlohu!"
                : "You need at least 1 energy. Finish a habit or quest!";
            return;
        }

        ActiveChild.HeroEnergy--;
        var (coinMult, xpMult) = CosmeticCatalog.ComputeBonusMultipliers(ActiveChild.Avatar);
        var earnedGems = (int)Math.Round(12 * coinMult);
        var earnedXp = (int)Math.Round(25 * xpMult);
        ActiveChild.CosmeticGems += earnedGems;
        ActiveChild.Xp += earnedXp;
        ActiveChild.Level = Math.Max(1, 1 + (ActiveChild.Xp / 100));

        IsFeedbackError = false;
        FeedbackMessage = Language == AppLanguage.Sk
            ? $"Blesková výzva splnená! +{earnedXp} XP a +{earnedGems} Coins!"
            : $"Flash challenge complete! +{earnedXp} XP and +{earnedGems} Coins!";
        RefreshDerivedState();
        _onStateChanged();
    }

    [RelayCommand]
    private void CheckInHabit(HabitGoal? habit)
    {
        if (habit is null || ActiveChild is null)
            return;

        var today = DateTime.Now.ToString("yyyy-MM-dd");
        if (habit.CompletedDates.Contains(today))
        {
            IsFeedbackError = false;
            FeedbackMessage = Language == AppLanguage.Sk ? "Dnes už máš splnené!" : "Already checked in today!";
            return;
        }

        habit.CompletedDates.Add(today);
        habit.StreakDays++;
        var (coinMult, xpMult) = CosmeticCatalog.ComputeBonusMultipliers(ActiveChild.Avatar);
        var coinsToAward = habit.ValuationStatus == ValuationStatus.ValuedWithCoins
            ? (int)Math.Round(habit.RewardCoins * coinMult)
            : 0;
        var gemsToAward = (int)Math.Round(10 * coinMult);
        var xpToAward = (int)Math.Round(habit.RewardXp * xpMult);

        ActiveChild.Xp += xpToAward;
        ActiveChild.Coins += coinsToAward;
        ActiveChild.CosmeticGems += gemsToAward;
        ActiveChild.HeroEnergy = Math.Min(10, ActiveChild.HeroEnergy + 1);
        ActiveChild.Level = Math.Max(1, 1 + (ActiveChild.Xp / 100));

        IsFeedbackError = false;
        FeedbackMessage = coinsToAward > 0
            ? (Language == AppLanguage.Sk
                ? $"Paráda! +{xpToAward} XP, +{coinsToAward} Time Gems a +1 energia!"
                : $"Awesome! +{xpToAward} XP, +{coinsToAward} Time Gems and +1 energy!")
            : (Language == AppLanguage.Sk
                ? $"Paráda! +{xpToAward} XP, +{gemsToAward} Coins a +1 energia!"
                : $"Awesome! +{xpToAward} XP, +{gemsToAward} Coins and +1 energy!");
        RefreshDerivedState();
        _onStateChanged();
    }

    [RelayCommand]
    private void DeleteChildHabit(HabitGoal? habit)
    {
        if (habit is null)
            return;

        if (!ChildSelfLimitGuard.CanDeleteHabit(habit, CreatedByRole.Child))
        {
            IsFeedbackError = true;
            FeedbackMessage = Language == AppLanguage.Sk
                ? "Tento návyk pridal rodič, môže ho zmazať len rodič."
                : "Your parent added this habit, so only your parent can remove it.";
            return;
        }

        Habits.Remove(habit);
        RefreshDerivedState();
        _onStateChanged();
    }

    [RelayCommand]
    private void CloseAppDetail() => SelectedAppDetail = null;

    [RelayCommand]
    private void SetRequestedMinutes(string minutesStr)
    {
        if (int.TryParse(minutesStr, out var minutes))
            RequestedExtraMinutes = Math.Clamp(minutes, 1, 180);
    }

    [RelayCommand]
    private void AskParentAboutSelectedApp()
    {
        if (SelectedAppDetail is null)
            return;

        SelectedTimeRequestApp = SelectedAppDetail;
        if (string.IsNullOrWhiteSpace(AskParentMessage))
        {
            AskParentMessage = Language == AppLanguage.Sk
                ? $"Môžem prosím viac času na {SelectedAppDetail.Name}?"
                : $"Can I please have more time for {SelectedAppDetail.Name}?";
        }
        AskParent();
        SelectedAppDetail = null;
    }

    [RelayCommand]
    private async Task PickPhotoProofAsync(QuestItem? quest, CancellationToken ct)
    {
        if (quest is null)
            return;

        IsBusy = true;
        try
        {
            var picked = await _filePicker.PickImageProofAsync(ct);
            if (picked is null)
                return;

            quest.ProofFileName = picked.FileName;
            quest.ProofFilePath = picked.FilePath;
            quest.ProofBytes = picked.Bytes;

            IsFeedbackError = false;
            FeedbackMessage = Language == AppLanguage.Sk
                ? $"Fotka pridaná: {picked.FileName}"
                : $"Photo added: {picked.FileName}";
            _onStateChanged();
        }
        finally
        {
            IsBusy = false;
        }
    }

    [RelayCommand]
    private void SubmitQuest(QuestItem? quest)
    {
        if (quest is null)
            return;

        var validation = _proofValidator.ValidateQuest(quest);
        if (!validation.IsValid)
        {
            IsFeedbackError = true;
            FeedbackMessage = validation.ErrorMessage ??
                (Language == AppLanguage.Sk
                    ? "Najprv vyber fotku ako dôkaz splnenia úlohy."
                    : "Please add a photo before sending this quest.");
            return;
        }

        quest.Status = QuestStatus.PendingApproval;
        quest.SubmittedAtUtc = DateTimeOffset.UtcNow;
        IsFeedbackError = false;
        FeedbackMessage = Language == AppLanguage.Sk
            ? $"Skvelé! Úloha „{quest.Title}“ bola odoslaná rodičovi."
            : $"Awesome! Quest \"{quest.Title}\" was sent to your parent.";
        _onStateChanged();
    }

    [RelayCommand]
    private void RedeemReward(RewardShopItem? reward)
    {
        if (reward is null || ActiveChild is null)
            return;

        if (ActiveChild.Coins < reward.CostCoins)
        {
            IsFeedbackError = true;
            FeedbackMessage = Language == AppLanguage.Sk
                ? "Ešte ti chýba pár Time Gems. Splň úlohu a získaš viac!"
                : "You need a few more Time Gems. Complete a quest to earn more!";
            return;
        }

        ActiveChild.Coins -= reward.CostCoins;
        if (reward.ExtraMinutes > 0)
            ActiveChild.RemainingMinutesToday += reward.ExtraMinutes;

        IsFeedbackError = false;
        FeedbackMessage = Language == AppLanguage.Sk
            ? $"Odmena „{reward.Title}“ je tvoja!"
            : $"Reward \"{reward.Title}\" is yours!";
        RefreshDerivedState();
        _onStateChanged();
    }

    [RelayCommand]
    private void AskParent()
    {
        var minutes = Math.Clamp(RequestedExtraMinutes, 1, 180);
        var targetApp = SelectedTimeRequestApp;
        var text = string.IsNullOrWhiteSpace(AskParentMessage)
            ? (Language == AppLanguage.Sk
                ? $"Môžem prosím ešte +{minutes} min ({targetApp?.Name ?? "Denný limit"})?"
                : $"Can I please have +{minutes} min ({targetApp?.Name ?? "Daily limit"})?")
            : AskParentMessage.Trim();

        _onAskParent(new ParentRequestItem
        {
            Id = Guid.NewGuid().ToString("N"),
            ChildName = ActiveChild?.DisplayName ?? (Language == AppLanguage.Sk ? "Dieťa" : "Child"),
            TargetAppPattern = targetApp?.TargetPattern,
            TargetAppLabel = targetApp?.Name,
            RequestedMinutes = minutes,
            Message = text
        });

        AskParentMessage = string.Empty;
        IsFeedbackError = false;
        FeedbackMessage = Language == AppLanguage.Sk
            ? $"Žiadosť o +{minutes} min odoslaná rodičovi!"
            : $"Request for +{minutes} min sent to your parent!";
        _onStateChanged();
    }

    [RelayCommand]
    private void OpenParentZone() => _onRequestParentZone();

    private void NotifyLabelsChanged()
    {
        OnPropertyChanged(nameof(GreetingTitle));
        OnPropertyChanged(nameof(TimeTodayHeading));
        OnPropertyChanged(nameof(MyAppsHeading));
        OnPropertyChanged(nameof(QuestsHeading));
        OnPropertyChanged(nameof(RewardsHeading));
        OnPropertyChanged(nameof(ChoosePhotoButtonText));
        OnPropertyChanged(nameof(SubmitQuestButtonText));
        OnPropertyChanged(nameof(PhotoRequiredLabel));
        OnPropertyChanged(nameof(AskParentButtonText));
        OnPropertyChanged(nameof(AskParentPlaceholder));
        OnPropertyChanged(nameof(ParentZoneButtonText));
        OnPropertyChanged(nameof(EmptyAppsText));
        OnPropertyChanged(nameof(EmptyQuestsText));
        OnPropertyChanged(nameof(EmptyRewardsText));
        OnPropertyChanged(nameof(RedeemButtonText));
        OnPropertyChanged(nameof(WebSafetyPillText));
        OnPropertyChanged(nameof(ActiveRoutinesBannerText));
        OnPropertyChanged(nameof(CloseDetailButtonText));
        OnPropertyChanged(nameof(HeroTabLabel));
        OnPropertyChanged(nameof(AppsTabLabel));
        OnPropertyChanged(nameof(QuestsTabLabel));
        OnPropertyChanged(nameof(ShopTabLabel));
        OnPropertyChanged(nameof(AskParentHeading));
        OnPropertyChanged(nameof(TimeGaugeSubtitle));
        OnPropertyChanged(nameof(SelfGoalToggleText));
        OnPropertyChanged(nameof(LevelDisplay));
        OnPropertyChanged(nameof(CoinsDisplay));
        OnPropertyChanged(nameof(CosmeticGemsDisplay));
        OnPropertyChanged(nameof(StreakDisplay));
    }
}
