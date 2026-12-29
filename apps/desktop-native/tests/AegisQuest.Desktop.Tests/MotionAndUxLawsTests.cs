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
}
