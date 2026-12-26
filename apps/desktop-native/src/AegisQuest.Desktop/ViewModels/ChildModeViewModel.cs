using System.Collections.ObjectModel;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;

namespace AegisQuest.Desktop.ViewModels;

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
    public partial ChildProfile? ActiveChild { get; set; }

    [ObservableProperty]
    public partial AppAccessRule? SelectedAppDetail { get; set; }

    [ObservableProperty]
    public partial bool IsSafeWebEnabled { get; set; } = true;

    [ObservableProperty]
    public partial string AskParentMessage { get; set; } = string.Empty;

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
    public string AskParentButtonText => Language == AppLanguage.Sk ? "Opýtať sa rodiča" : "Ask parent";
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
        ? $"{ActiveChild.RemainingMinutesToday} min"
        : "0 min";
    public string LevelDisplay => ActiveChild is not null
        ? (Language == AppLanguage.Sk ? $"Úroveň {ActiveChild.Level}" : $"Level {ActiveChild.Level}")
        : (Language == AppLanguage.Sk ? "Úroveň 1" : "Level 1");
    public string XpDisplay => ActiveChild is not null ? $"{ActiveChild.Xp} XP" : "0 XP";
    public string CoinsDisplay => ActiveChild is not null
        ? (Language == AppLanguage.Sk ? $"{ActiveChild.Coins} mincí" : $"{ActiveChild.Coins} coins")
        : (Language == AppLanguage.Sk ? "0 mincí" : "0 coins");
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
        OnPropertyChanged(nameof(LevelDisplay));
        OnPropertyChanged(nameof(XpDisplay));
        OnPropertyChanged(nameof(CoinsDisplay));
        OnPropertyChanged(nameof(StreakDisplay));
    }

    /// <summary>Refreshes empty-state flags and stats after collection or child updates.</summary>
    public void RefreshDerivedState()
    {
        OnPropertyChanged(nameof(HasNoApps));
        OnPropertyChanged(nameof(HasNoQuests));
        OnPropertyChanged(nameof(HasNoRewards));
        OnPropertyChanged(nameof(HasActiveRoutines));
        OnPropertyChanged(nameof(ActiveRoutinesBannerText));
        OnPropertyChanged(nameof(WebSafetyPillText));
        OnPropertyChanged(nameof(SelectedAppRoutinesText));
        OnPropertyChanged(nameof(GreetingTitle));
        OnPropertyChanged(nameof(RemainingTimeDisplay));
        OnPropertyChanged(nameof(LevelDisplay));
        OnPropertyChanged(nameof(XpDisplay));
        OnPropertyChanged(nameof(CoinsDisplay));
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
        RemainingTimeDisplay,
        LevelDisplay,
        XpDisplay,
        CoinsDisplay,
        StreakDisplay
    ];

    [RelayCommand]
    private void OpenAppDetail(AppAccessRule? app) => SelectedAppDetail = app;

    [RelayCommand]
    private void CloseAppDetail() => SelectedAppDetail = null;

    [RelayCommand]
    private void AskParentAboutSelectedApp()
    {
        if (SelectedAppDetail is null)
            return;

        AskParentMessage = Language == AppLanguage.Sk
            ? $"Môžem prosím viac času na {SelectedAppDetail.Name}?"
            : $"Can I please have more time for {SelectedAppDetail.Name}?";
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
                ? "Ešte ti chýba pár mincí. Splň úlohu a získaš viac!"
                : "You need a few more coins. Complete a quest to earn more!";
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
        var text = string.IsNullOrWhiteSpace(AskParentMessage)
            ? (Language == AppLanguage.Sk ? "Môžem prosím ešte chvíľu času navyše?" : "Can I please have a little extra time?")
            : AskParentMessage.Trim();

        _onAskParent(new ParentRequestItem
        {
            Id = Guid.NewGuid().ToString("N"),
            ChildName = ActiveChild?.DisplayName ?? (Language == AppLanguage.Sk ? "Dieťa" : "Child"),
            Message = text
        });

        AskParentMessage = string.Empty;
        IsFeedbackError = false;
        FeedbackMessage = Language == AppLanguage.Sk
            ? "Správa bola odoslaná rodičovi."
            : "Your message was sent to your parent.";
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
        OnPropertyChanged(nameof(LevelDisplay));
        OnPropertyChanged(nameof(CoinsDisplay));
        OnPropertyChanged(nameof(StreakDisplay));
    }
}
