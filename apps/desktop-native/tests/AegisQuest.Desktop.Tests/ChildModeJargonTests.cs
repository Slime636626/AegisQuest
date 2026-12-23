using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;
using AegisQuest.Desktop.ViewModels;
using Xunit;

namespace AegisQuest.Desktop.Tests;

public sealed class ChildModeJargonTests
{
    private static readonly string[] BannedTechnicalTerms =
    [
        "IPC",
        "android-webview",
        "Policy Version",
        "Nonce",
        "ES256",
        "Geofence",
        "Agent nedostupný",
        "Device ID",
        "Offline náhľad",
        "SSID",
        "DNS",
        "SNI",
        "DoH",
        "QUIC",
        "VPN",
        "daemon",
        "localhost",
        "bearer",
        "heartbeat",
        "nftables",
        "WFP",
        "firewall",
        "telemetry",
        "webhook",
        "CSPRNG"
    ];

    [Theory]
    [InlineData(AppLanguage.Sk)]
    [InlineData(AppLanguage.En)]
    public void ChildModeCopy_ContainsZeroBannedTechnicalJargon(AppLanguage language)
    {
        var vm = new ChildModeViewModel(
            new QuestProofValidator(),
            new NullFilePickerService(),
            _ => { },
            () => { },
            () => { })
        {
            Language = language
        };

        var allCopy = vm.GetAllVisibleCopy();
        Assert.NotEmpty(allCopy);

        foreach (var text in allCopy)
        {
            foreach (var banned in BannedTechnicalTerms)
            {
                Assert.DoesNotContain(banned, text, StringComparison.OrdinalIgnoreCase);
            }
        }
    }

    private sealed class NullFilePickerService : IFilePickerService
    {
        public Task<SelectedProofPhoto?> PickImageProofAsync(CancellationToken ct = default) =>
            Task.FromResult<SelectedProofPhoto?>(null);
    }
}
