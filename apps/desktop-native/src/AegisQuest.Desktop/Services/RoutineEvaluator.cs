using AegisQuest.Desktop.Models;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Provides ready-made unified routines (combining time, days, place, and quest/coin conditions)
/// and pure evaluation logic for determining active routines and blocked categories.
/// </summary>
public static class RoutineEvaluator
{
    /// <summary>
    /// Returns the 4 built-in Slovak routine templates:
    /// Škola, Večierka, Domáce úlohy, and Víkendová pohoda.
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
            EndTime = "13:30",
            ActiveDays = [DayOfWeek.Monday, DayOfWeek.Tuesday, DayOfWeek.Wednesday, DayOfWeek.Thursday, DayOfWeek.Friday],
            PlaceName = "Škola",
            BlockedCategories = [AppCategory.VideoGames, AppCategory.Social, AppCategory.VideoMedia]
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
            BlockedCategories = [AppCategory.VideoGames, AppCategory.Social, AppCategory.VideoMedia, AppCategory.Browsers]
        },
        new()
        {
            Id = "tpl-homework",
            Name = "Domáce úlohy",
            Icon = "📚",
            IsEnabled = false,
            StartTime = "15:00",
            EndTime = "17:00",
            ActiveDays = [DayOfWeek.Monday, DayOfWeek.Tuesday, DayOfWeek.Wednesday, DayOfWeek.Thursday],
            QuestCondition = "Splň domácu úlohu",
            BlockedCategories = [AppCategory.VideoGames, AppCategory.Social]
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
            PlaceName = "Doma",
            BlockedCategories = []
        }
    ];

    /// <summary>
    /// Evaluates whether <paramref name="routine"/> is active at the given local time and day of week.
    /// Correctly handles overnight windows such as <c>21:00–07:00</c>.
    /// </summary>
    public static bool IsRoutineActive(RoutineRule routine, TimeSpan localTime, DayOfWeek dayOfWeek)
    {
        ArgumentNullException.ThrowIfNull(routine);
        if (!routine.IsEnabled)
            return false;

        if (routine.ActiveDays.Count > 0 && !routine.ActiveDays.Contains(dayOfWeek))
            return false;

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
    /// Returns all currently active routines at the supplied time and day.
    /// </summary>
    public static List<RoutineRule> GetActiveRoutines(
        IEnumerable<RoutineRule> routines,
        TimeSpan localTime,
        DayOfWeek dayOfWeek) =>
        [.. routines.Where(r => IsRoutineActive(r, localTime, dayOfWeek))];

    /// <summary>
    /// Returns the union of all categories blocked by currently active routines.
    /// </summary>
    public static HashSet<AppCategory> GetBlockedCategories(
        IEnumerable<RoutineRule> routines,
        TimeSpan localTime,
        DayOfWeek dayOfWeek)
    {
        var blocked = new HashSet<AppCategory>();
        foreach (var routine in GetActiveRoutines(routines, localTime, dayOfWeek))
        {
            foreach (var category in routine.BlockedCategories)
                blocked.Add(category);
        }
        return blocked;
    }
}
