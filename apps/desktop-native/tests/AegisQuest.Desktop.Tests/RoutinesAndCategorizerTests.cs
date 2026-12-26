using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;
using Xunit;

namespace AegisQuest.Desktop.Tests;

public sealed class RoutinesAndCategorizerTests
{
    [Theory]
    [InlineData("Duolingo", "duolingo", AppCategory.Educational)]
    [InlineData("GeoGebra", "geogebra", AppCategory.Educational)]
    [InlineData("Minecraft", "minecraft", AppCategory.VideoGames)]
    [InlineData("Roblox", "roblox", AppCategory.VideoGames)]
    [InlineData("TikTok", "tiktok", AppCategory.Social)]
    [InlineData("Firefox", "firefox", AppCategory.Browsers)]
    [InlineData("YouTube", "youtube", AppCategory.VideoMedia)]
    [InlineData("Blender", "blender", AppCategory.ToolsCreativity)]
    public void Classify_AssignsExpectedCategory(string name, string pattern, AppCategory expected)
    {
        var result = DesktopAppCategorizer.Classify(name, pattern);
        Assert.Equal(expected, result.Category);
        Assert.NotEmpty(result.Tags);
    }

    [Fact]
    public void BuildDefaultCategoryLimits_SetsGamesLimitedAndEducationalUnlimited()
    {
        var presets = DesktopAppCategorizer.BuildDefaultCategoryLimits();

        var games = presets.Single(p => p.Category == AppCategory.VideoGames);
        var edu = presets.Single(p => p.Category == AppCategory.Educational);
        var social = presets.Single(p => p.Category == AppCategory.Social);

        Assert.Equal(45, games.DailyLimitMinutes);
        Assert.Equal(-1, edu.DailyLimitMinutes);
        Assert.Equal(30, social.DailyLimitMinutes);
    }

    [Fact]
    public void AppAccessRule_ColorTierReflectsRemainingPercentage()
    {
        var greenRule = new AppAccessRule { Id = "1", Name = "Game", DailyMinutes = 100, UsedMinutesToday = 20, IsAllowed = true };
        var amberRule = new AppAccessRule { Id = "2", Name = "Game", DailyMinutes = 100, UsedMinutesToday = 70, IsAllowed = true };
        var redRule = new AppAccessRule { Id = "3", Name = "Game", DailyMinutes = 100, UsedMinutesToday = 90, IsAllowed = true };
        var blockedRule = new AppAccessRule { Id = "4", Name = "Game", DailyMinutes = 60, UsedMinutesToday = 0, IsAllowed = false };
        var unlimitedRule = new AppAccessRule { Id = "5", Name = "Duolingo", IsUnlimited = true, IsAllowed = true };

        Assert.Equal("#22C55E", greenRule.TimeStatusColorHex);
        Assert.Equal("#EAB308", amberRule.TimeStatusColorHex);
        Assert.Equal("#EF4444", redRule.TimeStatusColorHex);
        Assert.Equal("#EF4444", blockedRule.TimeStatusColorHex);
        Assert.Equal("#22C55E", unlimitedRule.TimeStatusColorHex);
        Assert.Equal("Bez limitu", unlimitedRule.StatusDisplaySk);
        Assert.Equal("Zamknutá", blockedRule.StatusDisplaySk);
    }

    [Fact]
    public void RoutineEvaluator_HandlesOvernightBedtimeWindow()
    {
        var bedtime = RoutineEvaluator.BuildTemplates().Single(r => r.Name == "Večierka");

        Assert.True(RoutineEvaluator.IsRoutineActive(bedtime, new TimeSpan(22, 30, 0), DayOfWeek.Monday));
        Assert.True(RoutineEvaluator.IsRoutineActive(bedtime, new TimeSpan(6, 15, 0), DayOfWeek.Tuesday));
        Assert.False(RoutineEvaluator.IsRoutineActive(bedtime, new TimeSpan(14, 0, 0), DayOfWeek.Tuesday));

        var blocked = RoutineEvaluator.GetBlockedCategories([bedtime], new TimeSpan(23, 0, 0), DayOfWeek.Friday);
        Assert.Contains(AppCategory.VideoGames, blocked);
        Assert.Contains(AppCategory.Social, blocked);
    }

    [Fact]
    public void RoutineEvaluator_SchoolRoutineRespectsWeekdayAndHours()
    {
        var school = RoutineEvaluator.BuildTemplates().Single(r => r.Name == "Škola");

        Assert.True(RoutineEvaluator.IsRoutineActive(school, new TimeSpan(9, 0, 0), DayOfWeek.Wednesday));
        Assert.False(RoutineEvaluator.IsRoutineActive(school, new TimeSpan(9, 0, 0), DayOfWeek.Saturday));
        Assert.False(RoutineEvaluator.IsRoutineActive(school, new TimeSpan(16, 0, 0), DayOfWeek.Wednesday));
    }
}
