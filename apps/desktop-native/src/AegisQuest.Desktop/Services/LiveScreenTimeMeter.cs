using AegisQuest.Desktop.Models;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Pure per-second screen-time metering engine for Child Mode.
/// Counts elapsed seconds in Child Mode (including AegisQuest itself) and pauses in Parent Center.
/// </summary>
public sealed class LiveScreenTimeMeter
{
    /// <summary>
    /// Advances the active child's screen-time counter by one second when in <see cref="AppMode.ChildMode"/>.
    /// </summary>
    /// <returns><c>true</c> if the counter changed.</returns>
    public static bool TickSecond(ChildProfile? child, AppMode mode)
    {
        if (child is null || mode != AppMode.ChildMode)
            return false;

        child.UsedSecondsToday++;
        var effectiveLimit = ChildSelfLimitGuard.EffectiveChildDailyLimit(child);
        var usedMinutes = child.UsedSecondsToday / 60;
        child.RemainingMinutesToday = Math.Max(0, effectiveLimit - usedMinutes);
        return true;
    }
}
