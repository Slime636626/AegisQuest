using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using AegisQuest.Windows.Core;
using Xunit;

namespace AegisQuest.Windows.Tests;

public sealed class AegisQuestWindowsTests
{
    private sealed class FakeTickSource(long initialTick, string bootSessionId) : ITickSource
    {
        public long TickCount64 { get; set; } = initialTick;
        public string BootSessionId { get; set; } = bootSessionId;
    }

    private static string GetProtocolVectorPath(string fileName)
    {
        // Navigate from bin/Release/net10.0 up to repo root
        string dir = AppContext.BaseDirectory;
        for (int i = 0; i < 12; i++)
        {
            string candidate = Path.Combine(dir, "packages", "protocol", "test-vectors", fileName);
            if (File.Exists(candidate))
            {
                return candidate;
            }

            string? parent = Directory.GetParent(dir)?.FullName;
            if (parent is null)
            {
                break;
            }

            dir = parent;
        }

        throw new FileNotFoundException($"Could not locate protocol test vector '{fileName}'.");
    }

    // -------------------------------------------------------------------------
    // ES256 & Break-Glass Challenge-Response
    // -------------------------------------------------------------------------

    [Fact]
    public void Es256_CanonicalJson_MatchesGoldenVectors()
    {
        using var doc = JsonDocument.Parse(File.ReadAllText(GetProtocolVectorPath("crypto-es256-vectors.json")));
        foreach (var vec in doc.RootElement.GetProperty("canonicalizationVectors").EnumerateArray())
        {
            string inputJson = vec.GetProperty("input").GetRawText();
            string expected = vec.GetProperty("expectedCanonical").GetString()!;
            string actual = Es256Verifier.CanonicalizeJson(inputJson);
            Assert.Equal(expected, actual);
        }
    }

    [Fact]
    public void Es256_BreakGlassChallengeResponse_VerifiesValidAndRejectsTamperedOrReplayed()
    {
        using var ecdsa = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        string pubPem = ecdsa.ExportSubjectPublicKeyInfoPem();

        var verifier = new Es256Verifier([new KeyValuePair<string, string>("k-parent-1", pubPem)]);
        string deviceId = "dev-windows-1";
        string nonce = Es256Verifier.GenerateChallengeNonce();
        string message = Es256Verifier.BuildUnenrollMessage(deviceId, nonce);
        Assert.Equal($"{deviceId}||{nonce}||UNENROLL", message);

        string sig = Es256Verifier.SignData(ecdsa, Encoding.UTF8.GetBytes(message));
        var now = DateTimeOffset.UtcNow;
        var challenge = new UnenrollChallenge(
            DeviceId: deviceId,
            Nonce: nonce,
            Action: "UNENROLL",
            ExpiresAt: now.AddMinutes(5),
            SignatureB64Url: sig,
            KeyId: "k-parent-1");

        // Valid verification
        Assert.True(verifier.VerifyUnenrollChallenge(challenge, deviceId, nonce, now).IsValid);

        // Replay rejected
        var replay = verifier.VerifyUnenrollChallenge(challenge, deviceId, nonce, now);
        Assert.False(replay.IsValid);
        Assert.Contains("consumed", replay.ErrorReason, StringComparison.OrdinalIgnoreCase);

        // Expired rejected
        string nonce2 = Es256Verifier.GenerateChallengeNonce();
        string sig2 = Es256Verifier.SignData(ecdsa, Encoding.UTF8.GetBytes(Es256Verifier.BuildUnenrollMessage(deviceId, nonce2)));
        var expired = new UnenrollChallenge(deviceId, nonce2, "UNENROLL", now.AddSeconds(-1), sig2, "k-parent-1");
        Assert.False(verifier.VerifyUnenrollChallenge(expired, deviceId, nonce2, now).IsValid);

        // Wrong signature rejected
        string nonce3 = Es256Verifier.GenerateChallengeNonce();
        var badSig = new UnenrollChallenge(deviceId, nonce3, "UNENROLL", now.AddMinutes(5), sig2, "k-parent-1");
        Assert.False(verifier.VerifyUnenrollChallenge(badSig, deviceId, nonce3, now).IsValid);
    }

    // -------------------------------------------------------------------------
    // Offline Metering, Reboot Persistence & Dual-Device Overdraft
    // -------------------------------------------------------------------------

    [Fact]
    public void LeaseStateMachine_RebootPersistence_PreservesConsumedTimeWithoutFalseLockout()
    {
        byte[] key = RandomNumberGenerator.GetBytes(32);
        var store = new InMemoryLedgerStore();
        var ticks = new FakeTickSource(initialTick: 10_000, bootSessionId: "boot-1");

        var machine1 = new LeaseStateMachine("dev-windows-1", key, store, ticks);
        machine1.ApplyGrant(grantedPoolSec: 3600, serverUsedSec: 0);

        // Consume 600 seconds before reboot
        ticks.TickCount64 += 600_000;
        var stateBeforeReboot = machine1.Tick(isActiveUsage: true);
        Assert.Equal(LeaseState.Enforcing, stateBeforeReboot);
        Assert.Equal(600, machine1.TotalConsumedSec);
        Assert.Equal(3000, machine1.RemainingSec);

        // Simulate OS reboot: TickCount64 resets low & new boot session ID
        var rebootTicks = new FakeTickSource(initialTick: 500, bootSessionId: "boot-2");
        var machine2 = new LeaseStateMachine("dev-windows-1", key, store, rebootTicks);

        Assert.True(machine2.IsRebootRecovered);
        Assert.False(machine2.IsTampered);
        Assert.Equal(LeaseState.Enforcing, machine2.CurrentState); // NO false lockout
        Assert.Equal(600, machine2.TotalConsumedSec); // NO reset of used budget
        Assert.Equal(3000, machine2.RemainingSec);

        // Continue metering after reboot: consume 120 more seconds
        rebootTicks.TickCount64 += 120_000;
        Assert.Equal(LeaseState.Enforcing, machine2.Tick(isActiveUsage: true));
        Assert.Equal(720, machine2.TotalConsumedSec);
        Assert.Equal(2880, machine2.RemainingSec);
    }

    [Fact]
    public void LeaseStateMachine_TamperedLedger_EntersTamperedState()
    {
        byte[] key = RandomNumberGenerator.GetBytes(32);
        var store = new InMemoryLedgerStore();
        var ticks = new FakeTickSource(1000, "boot-1");

        var machine = new LeaseStateMachine("dev-windows-1", key, store, ticks);
        machine.ApplyGrant(grantedPoolSec: 3600);

        // Tamper with persisted consumed time without updating HMAC
        store.Save(store.Record! with { TotalConsumedSec = 1234 });

        var reloaded = new LeaseStateMachine("dev-windows-1", key, store, ticks);
        Assert.True(reloaded.IsTampered);
        Assert.Equal(LeaseState.Tampered, reloaded.CurrentState);
    }

    [Fact]
    public void LeaseStateMachine_DualDeviceOverdraft_MatchesGoldenVectors()
    {
        using var doc = JsonDocument.Parse(File.ReadAllText(GetProtocolVectorPath("budget-vectors.json")));

        // Verify effectiveRemainingCases
        foreach (var c in doc.RootElement.GetProperty("effectiveRemainingCases").EnumerateArray())
        {
            var inp = c.GetProperty("input");
            var exp = c.GetProperty("expected");

            var snapshot = new BudgetSnapshot(
                ChildId: inp.GetProperty("childId").GetString()!,
                DeviceId: inp.GetProperty("deviceId").GetString()!,
                GlobalSharedPoolSec: inp.GetProperty("globalSharedPoolSec").GetInt64(),
                GlobalSharedUsedSec: inp.GetProperty("globalSharedUsedSec").GetInt64(),
                CategorySharedPoolSec: inp.GetProperty("categorySharedPoolSec").GetInt64(),
                CategorySharedUsedSec: inp.GetProperty("categorySharedUsedSec").GetInt64(),
                DeviceDailyCapSec: inp.GetProperty("deviceDailyCapSec").GetInt64(),
                DeviceDailyUsedSec: inp.GetProperty("deviceDailyUsedSec").GetInt64(),
                AppDailyCapSec: inp.GetProperty("appDailyCapSec").ValueKind == JsonValueKind.Null
                    ? null
                    : inp.GetProperty("appDailyCapSec").GetInt64(),
                AppDailyUsedSec: inp.GetProperty("appDailyUsedSec").GetInt64(),
                Category: inp.GetProperty("category").GetString()!,
                ConsumesPool: inp.GetProperty("consumesPool").GetBoolean());

            var actual = LeaseStateMachine.ComputeEffectiveRemaining(snapshot);
            Assert.Equal(exp.GetProperty("exempt").GetBoolean(), actual.Exempt);
            Assert.Equal(exp.GetProperty("allowed").GetBoolean(), actual.Allowed);

            if (exp.TryGetProperty("effectiveRemainingSec", out var remEl))
            {
                Assert.Equal(remEl.GetInt64(), actual.EffectiveRemainingSec);
            }
        }

        // Verify reconcileCases (dual-device-overdraft)
        foreach (var c in doc.RootElement.GetProperty("reconcileCases").EnumerateArray())
        {
            var server = c.GetProperty("serverState");
            var exp = c.GetProperty("expected");

            var deltas = c.GetProperty("deltas").EnumerateArray()
                .Select(d => new OfflineUsageDelta(
                    d.GetProperty("deviceId").GetString()!,
                    d.GetProperty("seq").GetInt64(),
                    d.GetProperty("deltaSec").GetInt64(),
                    d.GetProperty("category").GetString()!,
                    d.GetProperty("appId").GetString()!,
                    d.GetProperty("consumesPool").GetBoolean()))
                .ToList();

            var actual = LeaseStateMachine.ReconcileOfflineDeltas(
                server.GetProperty("globalSharedPoolSec").GetInt64(),
                server.GetProperty("globalSharedUsedSec").GetInt64(),
                server.GetProperty("categorySharedPoolsSec").GetProperty("entertainment").GetInt64(),
                server.GetProperty("categorySharedUsedSec").GetProperty("entertainment").GetInt64(),
                deltas);

            Assert.Equal(exp.GetProperty("remainingGlobalSec").GetInt64(), actual.RemainingGlobalSec);
            Assert.Equal(exp.GetProperty("remainingEntertainmentSec").GetInt64(), actual.RemainingCategorySec);
            Assert.Equal(exp.GetProperty("overdraftSec").GetInt64(), actual.OverdraftSec);
            Assert.Contains("OFFLINE_OVERDRAFT", actual.AlertTypes);
        }
    }

    // -------------------------------------------------------------------------
    // Per-SID Routing
    // -------------------------------------------------------------------------

    [Fact]
    public void SidPolicyRouter_ParentUnrestricted_ChildEnforced_GuestRestricted()
    {
        var router = new SidPolicyRouter();
        string parentSid = "S-1-5-21-1000-2000-3000-1001";
        string childSid = "S-1-5-21-1000-2000-3000-1002";
        string guestSid = "S-1-5-21-1000-2000-3000-501";

        router.RegisterMapping(new SidPolicyMapping(parentSid, SidAccountRole.ParentAdmin));
        router.RegisterMapping(new SidPolicyMapping(childSid, SidAccountRole.ChildStandard, ChildId: "child-alex"));

        var parentDecision = router.Route(parentSid);
        Assert.False(parentDecision.IsEnforced);
        Assert.Equal(SidAccountRole.ParentAdmin, parentDecision.Role);

        var childDecision = router.Route(childSid);
        Assert.True(childDecision.IsEnforced);
        Assert.Equal("child-alex", childDecision.ChildId);

        var guestDecision = router.Route(guestSid);
        Assert.True(guestDecision.IsEnforced);
        Assert.Equal(SidAccountRole.Guest, guestDecision.Role);
    }

    // -------------------------------------------------------------------------
    // DNS/SNI + QUIC/DoH Blocking + ALLOWLIST_ONLY
    // -------------------------------------------------------------------------

    [Fact]
    public void DnsSniFilterEngine_MatchesGoldenVectors()
    {
        var engine = new DnsSniFilterEngine();
        using var doc = JsonDocument.Parse(File.ReadAllText(GetProtocolVectorPath("domain-sni-vectors.json")));

        foreach (var c in doc.RootElement.GetProperty("cases").EnumerateArray())
        {
            string domain = c.GetProperty("domain").GetString()!;
            var pol = c.GetProperty("policy");
            string modeStr = pol.GetProperty("browserMode").GetString()!;
            var mode = modeStr == "ALLOWLIST_ONLY"
                ? BrowserFilterMode.AllowlistOnly
                : BrowserFilterMode.BlocklistPlusServices;

            var policy = new FilterPolicy(
                BrowserMode: mode,
                BlockedServices: pol.GetProperty("blockedServices").EnumerateArray().Select(x => x.GetString()!).ToList(),
                BlockedDomains: pol.GetProperty("blockedDomains").EnumerateArray().Select(x => x.GetString()!).ToList(),
                AllowlistDomains: pol.GetProperty("allowlistDomains").EnumerateArray().Select(x => x.GetString()!).ToList(),
                BlockDoh: pol.GetProperty("blockDoh").GetBoolean(),
                BlockQuic: pol.GetProperty("blockQuic").GetBoolean());

            var decision = engine.EvaluateDomain(domain, policy);
            Assert.Equal(c.GetProperty("expectedBlocked").GetBoolean(), decision.IsBlocked);

            if (c.TryGetProperty("expectedMatchedService", out var svcEl))
            {
                Assert.Equal(svcEl.GetString(), decision.MatchedService);
            }
        }
    }

    [Fact]
    public void DnsSniFilterEngine_ExtractsDnsQueryAndTlsSniAndBlocksQuic()
    {
        // Build minimal DNS query for "m.youtube.com"
        byte[] dnsQuery = BuildMinimalDnsQuery("m.youtube.com");
        Assert.True(DnsSniFilterEngine.TryExtractDnsQueryDomain(dnsQuery, out string extractedDomain));
        Assert.Equal("m.youtube.com", extractedDomain);

        byte[] nxDomain = DnsSniFilterEngine.BuildNxDomainResponse(dnsQuery);
        Assert.Equal(0x83, nxDomain[3]);

        // Build minimal TLS ClientHello with SNI "rr1---sn-abcd.googlevideo.com"
        byte[] clientHello = BuildMinimalTlsClientHello("rr1---sn-abcd.googlevideo.com");
        Assert.True(DnsSniFilterEngine.TryExtractTlsSni(clientHello, out string extractedSni));
        Assert.Equal("rr1---sn-abcd.googlevideo.com", extractedSni);

        // QUIC UDP/443 blocked when policy.BlockQuic is true
        var policy = new FilterPolicy(BrowserFilterMode.BlocklistPlusServices, ["youtube"], [], [], BlockDoh: true, BlockQuic: true);
        Assert.True(DnsSniFilterEngine.ShouldBlockQuic(443, policy));
        Assert.False(DnsSniFilterEngine.ShouldBlockQuic(53, policy));
    }

    // -------------------------------------------------------------------------
    // Browser HKLM Policies
    // -------------------------------------------------------------------------

    [Fact]
    public void BrowserPolicyGenerator_DisablesDohForChromeEdgeAndFirefox()
    {
        string reg = BrowserPolicyGenerator.GenerateRegFile();
        Assert.Contains(@"HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Google\Chrome", reg);
        Assert.Contains(@"HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Microsoft\Edge", reg);
        Assert.Contains(@"HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Mozilla\Firefox", reg);
        Assert.Contains("\"DnsOverHttpsMode\"=\"off\"", reg);

        string ps = BrowserPolicyGenerator.GeneratePowerShellCommands();
        Assert.Contains("DnsOverHttpsMode", ps);
        Assert.Contains("off", ps);
    }

    // -------------------------------------------------------------------------
    // Packet Builders
    // -------------------------------------------------------------------------

    private static byte[] BuildMinimalDnsQuery(string domain)
    {
        using var ms = new MemoryStream();
        ms.Write([0x12, 0x34, 0x01, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
        foreach (string label in domain.Split('.'))
        {
            ms.WriteByte((byte)label.Length);
            ms.Write(Encoding.ASCII.GetBytes(label));
        }

        ms.WriteByte(0x00); // root terminator
        ms.Write([0x00, 0x01, 0x00, 0x01]); // QTYPE=A, QCLASS=IN
        return ms.ToArray();
    }

    private static byte[] BuildMinimalTlsClientHello(string hostname)
    {
        byte[] hostBytes = Encoding.ASCII.GetBytes(hostname);
        int sniListLen = 1 + 2 + hostBytes.Length;
        int sniExtPayloadLen = 2 + sniListLen;
        int extensionsLen = 4 + sniExtPayloadLen;

        using var body = new MemoryStream();
        body.Write([0x03, 0x03]); // TLS 1.2 legacy version
        body.Write(new byte[32]); // Random
        body.WriteByte(0x00); // Session ID length
        body.Write([0x00, 0x02, 0x13, 0x01]); // Cipher suites (TLS_AES_128_GCM_SHA256)
        body.Write([0x01, 0x00]); // Compression methods

        Span<byte> u16 = stackalloc byte[2];
        BinaryPrimitives.WriteUInt16BigEndian(u16, (ushort)extensionsLen);
        body.Write(u16);
        BinaryPrimitives.WriteUInt16BigEndian(u16, 0x0000); // server_name extension
        body.Write(u16);
        BinaryPrimitives.WriteUInt16BigEndian(u16, (ushort)sniExtPayloadLen);
        body.Write(u16);
        BinaryPrimitives.WriteUInt16BigEndian(u16, (ushort)sniListLen);
        body.Write(u16);
        body.WriteByte(0x00); // host_name
        BinaryPrimitives.WriteUInt16BigEndian(u16, (ushort)hostBytes.Length);
        body.Write(u16);
        body.Write(hostBytes);

        byte[] bodyBytes = body.ToArray();
        int handshakeLen = 4 + bodyBytes.Length;

        using var record = new MemoryStream();
        record.WriteByte(0x16); // Handshake
        record.Write([0x03, 0x01]); // Record version
        BinaryPrimitives.WriteUInt16BigEndian(u16, (ushort)handshakeLen);
        record.Write(u16);
        record.WriteByte(0x01); // ClientHello
        record.Write([(byte)((bodyBytes.Length >> 16) & 0xFF), (byte)((bodyBytes.Length >> 8) & 0xFF), (byte)(bodyBytes.Length & 0xFF)]);
        record.Write(bodyBytes);
        return record.ToArray();
    }
}
