using AegisQuest.Windows.Core;

namespace AegisQuest.Windows.Service;

/// <summary>
/// Entry point for <c>AegisQuestGuardService</c>, the <c>LocalSystem</c> Windows enforcement daemon.
/// </summary>
public static class Program
{
    public const string ServiceName = "AegisQuestGuardService";
    public const string ServiceAccount = "LocalSystem";

    public static async Task<int> Main(string[] args)
    {
        if (args.Contains("--dump-browser-policies", StringComparer.OrdinalIgnoreCase))
        {
            Console.WriteLine(BrowserPolicyGenerator.GenerateRegFile());
            return 0;
        }

        if (args.Contains("--harden-dacl", StringComparer.OrdinalIgnoreCase))
        {
            bool hardened = ServiceDaclHardener.TryApplySelfProtectionDacl(ServiceName, out string detail);
            Console.WriteLine(hardened ? $"DACL hardened: {detail}" : $"DACL skipped/failed: {detail}");
            return hardened ? 0 : 1;
        }

        using var cts = new CancellationTokenSource();
        Console.CancelKeyPress += (_, e) =>
        {
            e.Cancel = true;
            cts.Cancel();
        };

        var sidRouter = new SidPolicyRouter();
        var filterEngine = new DnsSniFilterEngine();
        var policy = new FilterPolicy(
            BrowserFilterMode.BlocklistPlusServices,
            BlockedServices: [],
            BlockedDomains: [],
            AllowlistDomains: [],
            BlockDoh: true,
            BlockQuic: true);

        string ledgerPath = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData),
            "AegisQuest",
            "ledger.json");
        var ledgerKey = DeriveOrLoadMachineKey();
        var lease = new LeaseStateMachine(
            deviceId: Environment.MachineName,
            ledgerKey: ledgerKey,
            store: new FileLedgerStore(ledgerPath));

        using var dnsProxy = new LocalDnsProxyServer(filterEngine, () => policy);
        using var bridge = new AuthenticatedLocalhostBridge(sidRouter, lease);
        var processEnforcer = new ProcessAndUwpEnforcer(sidRouter);
        var tamperWatchdog = new TamperWatchdog(sidRouter);

        ServiceDaclHardener.TryApplySelfProtectionDacl(ServiceName, out _);

        Console.WriteLine($"[{ServiceName}] Starting under {ServiceAccount} (State={lease.CurrentState})");

        Task dnsTask = dnsProxy.StartAsync(cts.Token);
        Task bridgeTask = bridge.StartAsync(cts.Token);

        try
        {
            using var timer = new PeriodicTimer(TimeSpan.FromSeconds(5));
            while (await timer.WaitForNextTickAsync(cts.Token).ConfigureAwait(false))
            {
                var tamperAlerts = tamperWatchdog.RunChecks();
                if (tamperAlerts.Count > 0)
                {
                    foreach (var alert in tamperAlerts)
                    {
                        Console.Error.WriteLine($"[{ServiceName}] TAMPER: {alert.Type} - {alert.Details}");
                    }
                }

                bool hasActiveChildSession = tamperWatchdog.LastActiveSid is not null &&
                                             sidRouter.Route(tamperWatchdog.LastActiveSid).IsEnforced;
                var state = lease.Tick(hasActiveChildSession);
                if (state is LeaseState.Exhausted or LeaseState.Expired or LeaseState.Tampered)
                {
                    processEnforcer.EnforceBlockedProcesses(tamperWatchdog.LastActiveSid ?? string.Empty);
                }
            }
        }
        catch (OperationCanceledException)
        {
            // Graceful shutdown requested.
        }

        await Task.WhenAll(dnsTask, bridgeTask).ConfigureAwait(false);
        return 0;
    }

    private static byte[] DeriveOrLoadMachineKey()
    {
        string keyDir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData),
            "AegisQuest");
        Directory.CreateDirectory(keyDir);
        string keyFile = Path.Combine(keyDir, "ledger.key");
        if (File.Exists(keyFile))
        {
            byte[] existing = File.ReadAllBytes(keyFile);
            if (existing.Length >= 32)
            {
                return existing;
            }
        }

        byte[] generated = System.Security.Cryptography.RandomNumberGenerator.GetBytes(32);
        File.WriteAllBytes(keyFile, generated);
        return generated;
    }
}
