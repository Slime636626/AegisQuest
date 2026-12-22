using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using AegisQuest.Windows.Core;
using Xunit;

namespace AegisQuest.Windows.Tests;

public sealed class V1ComponentTests
{
    private sealed class StubHttpMessageHandler(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> handler)
        : HttpMessageHandler
    {
        public HttpRequestMessage? LastRequest { get; private set; }
        public string? LastRequestBody { get; private set; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            LastRequest = request;
            if (request.Content is not null)
            {
                LastRequestBody = await request.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
            }

            return await handler(request, cancellationToken).ConfigureAwait(false);
        }
    }

    // -------------------------------------------------------------------------
    // BackendSyncClient
    // -------------------------------------------------------------------------

    [Fact]
    public async Task BackendSyncClient_EnrollAndVerifySignedPolicy_Succeeds()
    {
        using var serverKey = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        string pubPem = serverKey.ExportSubjectPublicKeyInfoPem();

        string snapshotJson = "{\"browserMode\":\"BLOCKLIST_PLUS_SERVICES\",\"version\":3}";
        string canonical = Es256Verifier.CanonicalizeJson(snapshotJson);
        string signature = Es256Verifier.SignData(serverKey, Encoding.UTF8.GetBytes(canonical));

        var handler = new StubHttpMessageHandler((req, _) =>
        {
            string payload = JsonSerializer.Serialize(new
            {
                deviceId = "dev-win-42",
                deviceToken = "tok-device-secret",
                serverPublicKeyPem = pubPem,
                keyId = "srv-k1",
                signedPolicy = new
                {
                    snapshot = JsonDocument.Parse(snapshotJson).RootElement,
                    signature,
                    keyId = "srv-k1"
                }
            });

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(payload, Encoding.UTF8, "application/json")
            });
        });

        using var http = new HttpClient(handler);
        var verifier = new Es256Verifier();
        var client = new BackendSyncClient(http, verifier, "http://localhost:4000");

        var result = await client.EnrollAsync(new DeviceEnrollmentRequest("CODE-1234", "Kids-PC"));

        Assert.True(result.Succeeded);
        Assert.Equal("dev-win-42", result.DeviceId);
        Assert.Equal("tok-device-secret", result.DeviceToken);
        Assert.True(result.SignatureVerified);
        Assert.NotNull(result.SignedPolicy);
        Assert.Equal("http://localhost:4000/api/devices/enroll", handler.LastRequest!.RequestUri!.ToString());
    }

    [Fact]
    public async Task BackendSyncClient_FetchSignedPolicy_RejectsTamperedSignature()
    {
        using var serverKey = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        string pubPem = serverKey.ExportSubjectPublicKeyInfoPem();

        var handler = new StubHttpMessageHandler((_, _) =>
        {
            string payload = JsonSerializer.Serialize(new
            {
                snapshot = new { version = 99, browserMode = "ALLOWLIST_ONLY" },
                signature = "AAAA_INVALID_SIGNATURE_AAAA",
                keyId = "srv-k1"
            });

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(payload, Encoding.UTF8, "application/json")
            });
        });

        using var http = new HttpClient(handler);
        var verifier = new Es256Verifier([new KeyValuePair<string, string>("srv-k1", pubPem)]);
        var client = new BackendSyncClient(http, verifier, "http://localhost:4000");

        var result = await client.FetchSignedPolicyAsync("dev-win-42", "tok-device-secret");

        Assert.False(result.Succeeded);
        Assert.False(result.SignatureVerified);
        Assert.Contains("ES256", result.ErrorMessage, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task BackendSyncClient_SyncOfflineLedger_PostsDeltasAndVerifiesPolicy()
    {
        using var serverKey = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        string pubPem = serverKey.ExportSubjectPublicKeyInfoPem();
        string snapshotJson = "{\"globalSharedPoolSec\":3600,\"version\":5}";
        string sig = Es256Verifier.SignData(serverKey, Encoding.UTF8.GetBytes(Es256Verifier.CanonicalizeJson(snapshotJson)));

        var handler = new StubHttpMessageHandler((_, _) =>
        {
            string response = JsonSerializer.Serialize(new
            {
                remainingGlobalSec = 1200,
                remainingCategorySec = 900,
                alerts = new[] { "OFFLINE_OVERDRAFT" },
                signedPolicy = new
                {
                    snapshot = JsonDocument.Parse(snapshotJson).RootElement,
                    signature = sig,
                    keyId = "srv-k1"
                }
            });

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(response, Encoding.UTF8, "application/json")
            });
        });

        using var http = new HttpClient(handler);
        var verifier = new Es256Verifier([new KeyValuePair<string, string>("srv-k1", pubPem)]);
        var client = new BackendSyncClient(http, verifier, "http://localhost:4000");

        var syncReq = new DeviceSyncRequest(
            DeviceId: "dev-win-42",
            UsageDeltas: [new OfflineUsageDelta("dev-win-42", 1, 300, "entertainment", "youtube", true)],
            TamperEvents: [new DeviceTamperEvent("CLOCK_DRIFT", "Clock jumped +2h", DateTimeOffset.UtcNow)],
            LocationPing: new DeviceLocationPing(48.1486, 17.1077, 12.5));

        var result = await client.SyncOfflineLedgerAsync(syncReq, "tok-device-secret");

        Assert.True(result.Succeeded);
        Assert.True(result.SignatureVerified);
        Assert.Equal(1200, result.RemainingGlobalSec);
        Assert.Equal(900, result.RemainingCategorySec);
        Assert.Contains("OFFLINE_OVERDRAFT", result.Alerts!);
        Assert.Equal("Bearer", handler.LastRequest!.Headers.Authorization!.Scheme);
        Assert.Equal("tok-device-secret", handler.LastRequest.Headers.Authorization.Parameter);
        Assert.Contains("CLOCK_DRIFT", handler.LastRequestBody);
    }

    // -------------------------------------------------------------------------
    // FirewallAntiBypassGenerator
    // -------------------------------------------------------------------------

    [Fact]
    public void FirewallAntiBypassGenerator_BlocksDnsDotDoqQuicAndDohOutsideService()
    {
        var rules = FirewallAntiBypassGenerator.BuildDefaultAntiBypassRules();
        Assert.Contains(rules, r => r.Action == FirewallRuleAction.Allow && r.Protocol == "UDP" && r.RemotePort == "53" && r.ProgramPath == FirewallAntiBypassGenerator.DefaultServiceBinaryPath);
        Assert.Contains(rules, r => r.Action == FirewallRuleAction.Allow && r.Protocol == "TCP" && r.RemotePort == "53" && r.ProgramPath == FirewallAntiBypassGenerator.DefaultServiceBinaryPath);
        Assert.Contains(rules, r => r.Action == FirewallRuleAction.Block && r.Protocol == "UDP" && r.RemotePort == "53");
        Assert.Contains(rules, r => r.Action == FirewallRuleAction.Block && r.Protocol == "TCP" && r.RemotePort == "53");
        Assert.Contains(rules, r => r.Action == FirewallRuleAction.Block && r.Protocol == "TCP" && r.RemotePort == "853");
        Assert.Contains(rules, r => r.Action == FirewallRuleAction.Block && r.Protocol == "UDP" && r.RemotePort == "853");
        Assert.Contains(rules, r => r.Action == FirewallRuleAction.Block && r.Protocol == "UDP" && r.RemotePort == "443");
        Assert.Contains(rules, r => r.Action == FirewallRuleAction.Block && r.Protocol == "TCP" && r.RemotePort == "443" && r.RemoteAddresses!.Contains("1.1.1.1"));

        string ps = FirewallAntiBypassGenerator.GeneratePowerShellScript();
        Assert.Contains("New-NetFirewallRule", ps);
        Assert.Contains("AegisQuest.Windows.Service.exe", ps);
        Assert.Contains("853", ps);
        Assert.Contains("443", ps);
        Assert.Contains("1.1.1.1", ps);
        Assert.Contains("8.8.8.8", ps);

        string netsh = FirewallAntiBypassGenerator.GenerateNetshCommands();
        Assert.Contains("netsh advfirewall firewall add rule", netsh);
        Assert.Contains("protocol=UDP", netsh);
        Assert.Contains("remoteport=853", netsh);

        string remove = FirewallAntiBypassGenerator.GenerateRemovalCommands();
        Assert.Contains("Remove-NetFirewallRule", remove);
    }

    // -------------------------------------------------------------------------
    // LockOverlayCoordinator
    // -------------------------------------------------------------------------

    [Fact]
    public void LockOverlayCoordinator_LocksChildOnZeroOrHardGate_WithBreakGlassNonce_AndNeverLocksParent()
    {
        var router = new SidPolicyRouter();
        string parentSid = "S-1-5-21-1000-2000-3000-1001";
        string childSid = "S-1-5-21-1000-2000-3000-1002";
        router.RegisterMapping(new SidPolicyMapping(parentSid, SidAccountRole.ParentAdmin));
        router.RegisterMapping(new SidPolicyMapping(childSid, SidAccountRole.ChildStandard, ChildId: "child-alex"));

        var coordinator = new LockOverlayCoordinator();
        var events = new List<LockOverlayState>();
        coordinator.LockStateChanged += events.Add;

        // Parent is never locked even if remaining time is 0 or hard gate active
        var parentState = coordinator.EvaluateWithRouter(router, parentSid, remainingSec: 0, hardGateActive: true, hardGateLabel: "Bedtime");
        Assert.False(parentState.IsLocked);
        Assert.Equal(LockReason.None, parentState.Reason);
        Assert.Null(parentState.BreakGlassNonce);

        // Child unlocked while time remains
        var unlockedChild = coordinator.EvaluateWithRouter(router, childSid, remainingSec: 600);
        Assert.False(unlockedChild.IsLocked);
        Assert.Equal(LockReason.None, unlockedChild.Reason);

        // Child locked when time hits 0
        var exhaustedChild = coordinator.EvaluateWithRouter(router, childSid, remainingSec: 0);
        Assert.True(exhaustedChild.IsLocked);
        Assert.Equal(LockReason.TimeExhausted, exhaustedChild.Reason);
        Assert.NotNull(exhaustedChild.BreakGlassNonce);
        Assert.True(exhaustedChild.BreakGlassNonce!.Length >= Es256Verifier.MinimumNonceLength);

        // Hard Gate takes precedence and keeps Break-Glass nonce stable
        var hardGateChild = coordinator.EvaluateWithRouter(router, childSid, remainingSec: 1200, hardGateActive: true, hardGateLabel: "Bedtime");
        Assert.True(hardGateChild.IsLocked);
        Assert.Equal(LockReason.HardGate, hardGateChild.Reason);
        Assert.Equal("Bedtime", hardGateChild.HardGateLabel);
        Assert.Equal(exhaustedChild.BreakGlassNonce, hardGateChild.BreakGlassNonce);

        // Rotating nonce updates state and emits change event
        var rotated = coordinator.RefreshBreakGlassNonce(childSid);
        Assert.NotNull(rotated);
        Assert.NotEqual(hardGateChild.BreakGlassNonce, rotated!.BreakGlassNonce);

        // Clearing lock unlocks session
        Assert.Single(coordinator.GetLockedSessions());
        Assert.True(coordinator.ClearLock(childSid));
        Assert.Empty(coordinator.GetLockedSessions());
        Assert.True(events.Count >= 4);
    }
}
