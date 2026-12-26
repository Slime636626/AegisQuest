using AegisQuest.Desktop.Models;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Strict guard enforcing that child self-limits can only ever be stricter than
/// (or equal to) the parent's limit, and can never unblock a parent-blocked app.
/// </summary>
public static class ChildSelfLimitGuard
{
    /// <summary>
    /// Clamps a requested child self-limit against the parent's rule.
    /// Returns <c>null</c> when the app is blocked by the parent.
    /// </summary>
    public static int? ClampChildSelfCap(
        bool parentBlocked,
        bool parentUnlimited,
        int parentCapMinutes,
        int requestedChildCapMinutes)
    {
        if (parentBlocked || (!parentUnlimited && parentCapMinutes <= 0))
            return null;

        if (parentUnlimited)
            return Math.Max(5, requestedChildCapMinutes);

        return Math.Clamp(requestedChildCapMinutes, 5, parentCapMinutes);
    }

    /// <summary>
    /// Computes the effective daily minute cap for an app rule (0 if blocked by parent).
    /// </summary>
    public static int EffectiveCapMinutes(AppAccessRule rule)
    {
        ArgumentNullException.ThrowIfNull(rule);

        if (!rule.IsAllowed || (!rule.IsUnlimited && rule.DailyMinutes <= 0))
            return 0;

        if (rule.IsUnlimited)
            return rule.ChildSelfCapMinutes.HasValue ? Math.Max(5, rule.ChildSelfCapMinutes.Value) : -1;

        if (rule.ChildSelfCapMinutes.HasValue)
            return Math.Min(rule.DailyMinutes, Math.Max(5, rule.ChildSelfCapMinutes.Value));

        return rule.DailyMinutes;
    }

    /// <summary>
    /// Computes the effective daily limit for a child profile, honoring a stricter voluntary goal.
    /// </summary>
    public static int EffectiveChildDailyLimit(ChildProfile child)
    {
        ArgumentNullException.ThrowIfNull(child);

        if (!child.ChildSelfDailyLimitMinutes.HasValue)
            return child.DailyLimitMinutes;

        return Math.Min(child.DailyLimitMinutes, Math.Max(15, child.ChildSelfDailyLimitMinutes.Value));
    }

    /// <summary>
    /// Attempts to delete a habit/goal. Rejects if a child tries to delete a parent-assigned habit.
    /// </summary>
    public static bool CanDeleteHabit(HabitGoal habit, CreatedByRole actor)
    {
        ArgumentNullException.ThrowIfNull(habit);
        return actor == CreatedByRole.Parent || habit.CreatedBy == CreatedByRole.Child;
    }
}
