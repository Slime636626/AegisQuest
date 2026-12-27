using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;
using AegisQuest.Desktop.ViewModels;
using Xunit;

namespace AegisQuest.Desktop.Tests;

public sealed class TotpDualCurrencyAuditTests
{
    [Fact]
    public void TotpAuthenticator_VerifiesCurrentAndAdjacentWindow_RejectsExpired()
    {
        var secret = TotpAuthenticator.GenerateSecretBase32();
        var now = DateTimeOffset.FromUnixTimeSeconds(1_700_000_000);

        var currentCode = TotpAuthenticator.GenerateCode(secret, now);
        var prevCode = TotpAuthenticator.GenerateCode(secret, now.AddSeconds(-300));
        var expiredCode = TotpAuthenticator.GenerateCode(secret, now.AddSeconds(-900));

        Assert.Equal(6, currentCode.Length);
        Assert.True(TotpAuthenticator.VerifyCode(secret, currentCode, now));
        Assert.True(TotpAuthenticator.VerifyCode(secret, prevCode, now, window: 1));
        Assert.False(TotpAuthenticator.VerifyCode(secret, expiredCode, now, window: 1));
        Assert.False(TotpAuthenticator.VerifyCode(secret, "abcdef", now));
    }

    [Fact]
    public void TotpAuthenticator_BuildOtpAuthUri_ContainsPeriod300AndDigits6()
    {
        var secret = TotpAuthenticator.GenerateSecretBase32();
        var uri = TotpAuthenticator.BuildOtpAuthUri(secret, "parent@example.com");

        Assert.StartsWith("otpauth://totp/", uri);
        Assert.Contains("period=300", uri);
        Assert.Contains("digits=6", uri);
        Assert.Contains($"secret={secret}", uri);
    }

    [Fact]
    public void ParentCenterViewModel_ParentOnlyDeviceHidesChildModeAndRecordsAudit()
    {
        var vm = new ParentCenterViewModel(
            new DummyBridgeClient(),
            new DummyAppsScanner(),
            () => { },
            () => { },
            () => { })
        {
            ParentEmail = "mama@example.com",
            IsParentOnlyDevice = true
        };

        vm.Children.Add(new ChildProfile { Id = "c1", DisplayName = "Eli", Coins = 0 });
        Assert.False(vm.ShowChildModeButton);

        vm.GrantCoins10Command.Execute(null);
        vm.NewCoParentEmail = "tata@example.com";
        vm.AddCoParentCommand.Execute(null);

        Assert.Equal(10, vm.Children[0].Coins);
        Assert.Contains("tata@example.com", vm.CoParentEmails);
        Assert.Equal(2, vm.AuditLog.Count);
        Assert.All(vm.AuditLog, entry => Assert.Equal("mama@example.com", entry.ActorEmail));
    }

    private sealed class DummyBridgeClient : ILocalAgentBridgeClient
    {
        public string BaseUrl => LocalAgentBridgeClient.DefaultBaseUrl;
        public bool HasBearerToken => true;
        public Task<AgentBridgeStatus> CheckHealthAsync(CancellationToken ct = default) =>
            Task.FromResult(new AgentBridgeStatus(false, false, "offline"));
        public Task<AgentBridgeStatus> GetStatusAsync(CancellationToken ct = default) =>
            Task.FromResult(new AgentBridgeStatus(false, false, "offline"));
    }

    private sealed class DummyAppsScanner : IInstalledAppsScanner
    {
        public IReadOnlyList<DetectedDesktopApp> ScanInstalledApps() => [];
    }
}
