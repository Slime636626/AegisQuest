using AegisQuest.Desktop.ViewModels;
using Xunit;

namespace AegisQuest.Desktop.Tests;

public sealed class MotionAndUxLawsTests
{
    [Theory]
    [InlineData("HTTPS://www.Example.com/path?a=1", "example.com")]
    [InlineData("  http://poki.com/en/games  ", "poki.com")]
    [InlineData("www.YouTube.com:443/", "youtube.com")]
    [InlineData("tiktok.com.", "tiktok.com")]
    [InlineData("   ", "")]
    [InlineData(null, "")]
    public void NormalizeDomainInput_ForgivinglyNormalizesMessyInput(string? raw, string expected)
    {
        Assert.Equal(expected, ParentCenterViewModel.NormalizeDomainInput(raw));
    }

    [Theory]
    [InlineData(10, "Práve teraz")]
    [InlineData(180, "Pred 3 min")]
    [InlineData(7200, "Pred 2 h")]
    [InlineData(90000, "Včera")]
    [InlineData(259200, "Pred 3 d")]
    public void FormatRelativeTimeSk_ReturnsExpectedSlovakLabel(int secondsAgo, string expected)
    {
        var now = DateTimeOffset.FromUnixTimeSeconds(1_700_000_000);
        var ts = now.AddSeconds(-secondsAgo);
        Assert.Equal(expected, ParentCenterViewModel.FormatRelativeTimeSk(ts, now));
    }
}
