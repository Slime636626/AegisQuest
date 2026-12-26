using AegisQuest.Desktop.Models;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Smart app classification result with category and friendly Slovak tags.
/// </summary>
public sealed record AppClassification(
    AppCategory Category,
    string LabelSk,
    IReadOnlyList<string> Tags);

/// <summary>
/// Automatically classifies apps into Videohry, Edukatívne, Sociálne siete, Video a hudba,
/// Prehliadače, Nástroje a tvorba, or Ostatné, and provides sensible default category limit presets.
/// </summary>
public static class DesktopAppCategorizer
{
    private static readonly string[] GameKeywords =
    [
        "roblox", "minecraft", "brawlstars", "brawl stars", "clash", "fortnite",
        "amongus", "among us", "subway", "steam", "epicgames", "epic games",
        "lutris", "heroic", "valorant", "counter-strike", "cs2", "dota", "game", "hra"
    ];

    private static readonly string[] EducationalKeywords =
    [
        "duolingo", "khan", "scratch", "photomath", "geogebra", "quizlet",
        "kahoot", "wikipedia", "anki", "brilliant", "moodle", "classroom",
        "edupage", "alfbook", "bez kriedy", "edu", "school", "škola", "study"
    ];

    private static readonly string[] SocialKeywords =
    [
        "tiktok", "instagram", "snapchat", "discord", "whatsapp", "messenger",
        "telegram", "signal", "viber", "facebook", "reddit", "twitter", "x.com"
    ];

    private static readonly string[] VideoMediaKeywords =
    [
        "youtube", "netflix", "twitch", "spotify", "vlc", "disney", "hbo",
        "max", "prime video", "tiktok", "music", "video", "media", "player"
    ];

    private static readonly string[] BrowserKeywords =
    [
        "firefox", "chrome", "chromium", "brave", "edge", "safari", "opera", "vivaldi", "browser"
    ];

    private static readonly string[] ToolsKeywords =
    [
        "code", "vscode", "rider", "gimp", "blender", "inkscape", "libreoffice",
        "word", "excel", "powerpoint", "notion", "obsidian", "figma", "canva",
        "paint", "notes", "calculator", "kalkulačka", "terminal", "studio"
    ];

    /// <summary>
    /// Classifies a single desktop app based on executable pattern, display name, and optional OS category.
    /// Educational keywords are checked before generic game/media keywords so learning apps are never mislabeled.
    /// </summary>
    public static AppClassification Classify(string name, string pattern, string? osCategory = null)
    {
        var haystack = $"{name} {pattern} {osCategory}".ToLowerInvariant();

        if (ContainsAny(haystack, EducationalKeywords) ||
            string.Equals(osCategory, "Učenie", StringComparison.OrdinalIgnoreCase))
        {
            return new AppClassification(AppCategory.Educational, "Edukatívne", ["Škola", "Učenie"]);
        }

        if (ContainsAny(haystack, GameKeywords) ||
            string.Equals(osCategory, "Hry", StringComparison.OrdinalIgnoreCase))
        {
            return new AppClassification(AppCategory.VideoGames, "Videohry", ["Hry", "Zábava"]);
        }

        if (ContainsAny(haystack, SocialKeywords))
        {
            return new AppClassification(AppCategory.Social, "Sociálne siete", ["Správy", "Komunita"]);
        }

        if (ContainsAny(haystack, BrowserKeywords) ||
            string.Equals(osCategory, "Prehliadač", StringComparison.OrdinalIgnoreCase))
        {
            return new AppClassification(AppCategory.Browsers, "Prehliadače", ["Internet"]);
        }

        if (ContainsAny(haystack, VideoMediaKeywords) ||
            string.Equals(osCategory, "Video", StringComparison.OrdinalIgnoreCase))
        {
            return new AppClassification(AppCategory.VideoMedia, "Video a hudba", ["Video", "Hudba"]);
        }

        if (ContainsAny(haystack, ToolsKeywords) ||
            string.Equals(osCategory, "Nástroje", StringComparison.OrdinalIgnoreCase))
        {
            return new AppClassification(AppCategory.ToolsCreativity, "Nástroje a tvorba", ["Tvorba", "Práca"]);
        }

        return new AppClassification(AppCategory.Other, "Ostatné", ["Aplikácia"]);
    }

    /// <summary>
    /// Returns the default smart category limits preset:
    /// Videohry 45m, Sociálne siete 30m, Video a hudba 60m, Prehliadače 60m,
    /// Edukatívne unlimited (-1), Nástroje a tvorba unlimited (-1), Ostatné 60m.
    /// </summary>
    public static List<CategoryLimit> BuildDefaultCategoryLimits() =>
    [
        new() { Category = AppCategory.VideoGames, LabelSk = "Videohry", DailyLimitMinutes = 45 },
        new() { Category = AppCategory.Educational, LabelSk = "Edukatívne", DailyLimitMinutes = -1 },
        new() { Category = AppCategory.Social, LabelSk = "Sociálne siete", DailyLimitMinutes = 30 },
        new() { Category = AppCategory.VideoMedia, LabelSk = "Video a hudba", DailyLimitMinutes = 60 },
        new() { Category = AppCategory.Browsers, LabelSk = "Prehliadače", DailyLimitMinutes = 60 },
        new() { Category = AppCategory.ToolsCreativity, LabelSk = "Nástroje a tvorba", DailyLimitMinutes = -1 },
        new() { Category = AppCategory.Other, LabelSk = "Ostatné", DailyLimitMinutes = 60 }
    ];

    /// <summary>
    /// Categorizes every rule in <paramref name="rules"/> and optionally applies the category limit preset.
    /// </summary>
    public static void AutoCategorizeRules(
        IEnumerable<AppAccessRule> rules,
        IEnumerable<CategoryLimit>? categoryLimits = null,
        bool applyLimitPreset = true)
    {
        ArgumentNullException.ThrowIfNull(rules);

        var limitMap = (categoryLimits ?? BuildDefaultCategoryLimits())
            .ToDictionary(c => c.Category, c => c);

        foreach (var rule in rules)
        {
            var classification = Classify(rule.Name, rule.TargetPattern, rule.Category);
            rule.AppCategory = classification.Category;
            rule.Category = classification.LabelSk;
            rule.Tags = [.. classification.Tags];

            if (applyLimitPreset && limitMap.TryGetValue(classification.Category, out var limit))
            {
                if (limit.IsBlocked || limit.DailyLimitMinutes == 0)
                {
                    rule.IsAllowed = false;
                    rule.IsUnlimited = false;
                    rule.DailyMinutes = 0;
                }
                else if (limit.DailyLimitMinutes < 0)
                {
                    rule.IsAllowed = true;
                    rule.IsUnlimited = true;
                }
                else
                {
                    rule.IsAllowed = true;
                    rule.IsUnlimited = false;
                    rule.DailyMinutes = limit.DailyLimitMinutes;
                }
            }
        }
    }

    private static bool ContainsAny(string haystack, string[] keywords)
    {
        foreach (var keyword in keywords)
        {
            if (haystack.Contains(keyword, StringComparison.Ordinal))
                return true;
        }
        return false;
    }
}
