using AegisQuest.Desktop.Models;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Provides ready-made unified routines (combining exact 7-day weekdays, time windows,
/// public/school holidays, place, and quest/coin conditions) and pure evaluation logic.
/// </summary>
public static class RoutineEvaluator
{
    /// <summary>
    /// Converts a .NET <see cref="DayOfWeek"/> into an ISO weekday (1=Mon .. 7=Sun).
    /// </summary>
    public static int ToIsoWeekday(DayOfWeek dayOfWeek) =>
        dayOfWeek == DayOfWeek.Sunday ? 7 : (int)dayOfWeek;

    /// <summary>
    /// Returns the 5 built-in Slovak routine templates:
    /// Škola, Večierka, Domáce úlohy, Prázdniny, and Víkendová pohoda.
    /// </summary>
    public static List<RoutineRule> BuildTemplates() =>
    [
        new()
        {
            Id = "tpl-school",
            Name = "Škola",
            Icon = "🏫",
            IsEnabled = true,
            StartTime = "08:00",
            EndTime = "14:00",
            ActiveDays = [DayOfWeek.Monday, DayOfWeek.Tuesday, DayOfWeek.Wednesday, DayOfWeek.Thursday, DayOfWeek.Friday],
            SelectedDays = [1, 2, 3, 4, 5],
            PublicHolidayRule = HolidayMatchRule.SkipOn,
            SchoolHolidayRule = HolidayMatchRule.SkipOn,
            PlaceName = "Škola",
            CategoryMode = RoutineCategoryMode.Block,
            BlockedCategories = [AppCategory.VideoGames, AppCategory.Social, AppCategory.VideoMedia],
            TargetCategories = [AppCategory.VideoGames, AppCategory.Social, AppCategory.VideoMedia]
        },
        new()
        {
            Id = "tpl-bedtime",
            Name = "Večierka",
            Icon = "🌙",
            IsEnabled = true,
            StartTime = "21:00",
            EndTime = "07:00",
            ActiveDays = [DayOfWeek.Monday, DayOfWeek.Tuesday, DayOfWeek.Wednesday, DayOfWeek.Thursday, DayOfWeek.Friday, DayOfWeek.Saturday, DayOfWeek.Sunday],
            SelectedDays = [1, 2, 3, 4, 5, 6, 7],
            CategoryMode = RoutineCategoryMode.AllowOnly,
            BlockedCategories = [AppCategory.VideoGames, AppCategory.Social, AppCategory.VideoMedia, AppCategory.Browsers],
            TargetCategories = [AppCategory.ToolsCreativity]
        },
        new()
        {
            Id = "tpl-homework",
            Name = "Domáce úlohy",
            Icon = "📚",
            IsEnabled = false,
            StartTime = "15:00",
            EndTime = "17:00",
            ActiveDays = [DayOfWeek.Monday, DayOfWeek.Tuesday, DayOfWeek.Wednesday, DayOfWeek.Thursday, DayOfWeek.Friday],
            SelectedDays = [1, 2, 3, 4, 5],
            PublicHolidayRule = HolidayMatchRule.SkipOn,
            SchoolHolidayRule = HolidayMatchRule.SkipOn,
            QuestCondition = "Splň domácu úlohu",
            MinCompletedQuests = 1,
            CategoryMode = RoutineCategoryMode.Block,
            BlockedCategories = [AppCategory.VideoGames, AppCategory.Social],
            TargetCategories = [AppCategory.VideoGames, AppCategory.Social]
        },
        new()
        {
            Id = "tpl-holidays",
            Name = "Prázdniny",
            Icon = "🎉",
            IsEnabled = false,
            SelectedDays = [1, 2, 3, 4, 5, 6, 7],
            PublicHolidayRule = HolidayMatchRule.Ignore,
            SchoolHolidayRule = HolidayMatchRule.OnlyOn,
            CategoryMode = RoutineCategoryMode.None,
            OverrideCategory = AppCategory.VideoGames,
            OverrideCategoryLimitMinutes = 90,
            BonusMinutes = 30
        },
        new()
        {
            Id = "tpl-weekend",
            Name = "Víkendová pohoda",
            Icon = "☀️",
            IsEnabled = false,
            StartTime = "10:00",
            EndTime = "19:00",
            ActiveDays = [DayOfWeek.Saturday, DayOfWeek.Sunday],
            SelectedDays = [6, 7],
            PlaceName = "Doma",
            CategoryMode = RoutineCategoryMode.None,
            OverrideCategory = AppCategory.VideoGames,
            OverrideCategoryLimitMinutes = 90,
            BonusMinutes = 30
        }
    ];

    /// <summary>
    /// Evaluates whether <paramref name="routine"/> is active at the given local time, day of week,
    /// and optional calendar date / holiday list. Correctly handles overnight windows such as <c>21:00–07:00</c>.
    /// </summary>
    public static bool IsRoutineActive(
        RoutineRule routine,
        TimeSpan localTime,
        DayOfWeek dayOfWeek,
        string? isoDate = null,
        IEnumerable<HolidayEntry>? holidays = null)
    {
        ArgumentNullException.ThrowIfNull(routine);
        if (!routine.IsEnabled)
            return false;

        // Evaluate ISO weekdays (1..7) if set, otherwise fallback to ActiveDays
        var isoDay = ToIsoWeekday(dayOfWeek);
        if (routine.SelectedDays.Count > 0)
        {
            if (!routine.SelectedDays.Contains(isoDay))
                return false;
        }
        else if (routine.ActiveDays.Count > 0 && !routine.ActiveDays.Contains(dayOfWeek))
        {
            return false;
        }

        // Evaluate holiday rules when an ISO date is provided (or default to today)
        var effectiveDate = isoDate ?? DateTime.Now.ToString("yyyy-MM-dd");
        var holidayList = holidays ?? [];
        if (routine.PublicHolidayRule != HolidayMatchRule.Ignore)
        {
            var isPublic = HolidayCalendarService.IsDateInHolidayKind(effectiveDate, holidayList, HolidayKind.PublicHoliday);
            if (routine.PublicHolidayRule == HolidayMatchRule.SkipOn && isPublic)
                return false;
            if (routine.PublicHolidayRule == HolidayMatchRule.OnlyOn && !isPublic)
                return false;
        }

        if (routine.SchoolHolidayRule != HolidayMatchRule.Ignore)
        {
            var isSchool = HolidayCalendarService.IsDateInHolidayKind(effectiveDate, holidayList, HolidayKind.SchoolHoliday);
            if (routine.SchoolHolidayRule == HolidayMatchRule.SkipOn && isSchool)
                return false;
            if (routine.SchoolHolidayRule == HolidayMatchRule.OnlyOn && !isSchool)
                return false;
        }

        if (string.IsNullOrWhiteSpace(routine.StartTime) || string.IsNullOrWhiteSpace(routine.EndTime))
            return true;

        if (!TimeSpan.TryParse(routine.StartTime, out var start) ||
            !TimeSpan.TryParse(routine.EndTime, out var end))
            return false;

        if (start <= end)
            return localTime >= start && localTime < end;

        // Overnight window (e.g. 21:00 -> 07:00)
        return localTime >= start || localTime < end;
    }

    /// <summary>
    /// Returns all currently active routines at the supplied time, day, and holiday list.
    /// </summary>
    public static List<RoutineRule> GetActiveRoutines(
        IEnumerable<RoutineRule> routines,
        TimeSpan localTime,
        DayOfWeek dayOfWeek,
        string? isoDate = null,
        IEnumerable<HolidayEntry>? holidays = null) =>
        [.. routines.Where(r => IsRoutineActive(r, localTime, dayOfWeek, isoDate, holidays))];

    /// <summary>
    /// Returns the union of all categories blocked by currently active routines.
    /// </summary>
    public static HashSet<AppCategory> GetBlockedCategories(
        IEnumerable<RoutineRule> routines,
        TimeSpan localTime,
        DayOfWeek dayOfWeek,
        string? isoDate = null,
        IEnumerable<HolidayEntry>? holidays = null)
    {
        var blocked = new HashSet<AppCategory>();
        foreach (var routine in GetActiveRoutines(routines, localTime, dayOfWeek, isoDate, holidays))
        {
            foreach (var category in routine.BlockedCategories)
                blocked.Add(category);
        }
        return blocked;
    }
}
