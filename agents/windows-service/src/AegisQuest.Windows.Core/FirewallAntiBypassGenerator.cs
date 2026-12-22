using System.Text;

namespace AegisQuest.Windows.Core;

/// <summary>
/// Direction of a Windows Firewall / WFP anti-bypass rule.
/// </summary>
public enum FirewallRuleDirection
{
    Outbound,
    Inbound
}

/// <summary>
/// Action enforced by a Windows Firewall / WFP anti-bypass rule.
/// </summary>
public enum FirewallRuleAction
{
    Allow,
    Block
}

/// <summary>
/// Declarative specification for a Windows Firewall / WFP rule protecting AegisQuest DNS/SNI enforcement.
/// </summary>
public sealed record FirewallRuleSpec(
    string Name,
    string DisplayName,
    FirewallRuleDirection Direction,
    FirewallRuleAction Action,
    string Protocol,
    string? RemotePort = null,
    IReadOnlyList<string>? RemoteAddresses = null,
    string? ProgramPath = null,
    string? Description = null);

/// <summary>
/// Generates Windows Firewall / WFP anti-bypass rules blocking outbound UDP/TCP 53, 853, QUIC UDP/443,
/// and well-known public DoH resolver IP addresses outside <c>AegisQuestGuardService</c>.
/// </summary>
public static class FirewallAntiBypassGenerator
{
    /// <summary>
    /// Default Windows installation path for the AegisQuest LocalSystem service binary.
    /// </summary>
    public const string DefaultServiceBinaryPath = @"C:\Program Files\AegisQuest\AegisQuest.Windows.Service.exe";

    /// <summary>
    /// Rule name prefix used to manage and cleanly remove all AegisQuest anti-bypass rules.
    /// </summary>
    public const string RulePrefix = "AegisQuest-AntiBypass";

    /// <summary>
    /// Well-known public DNS-over-HTTPS (DoH) resolver IP addresses (IPv4 and IPv6).
    /// </summary>
    public static readonly IReadOnlyList<string> KnownDohResolverIps =
    [
        // Cloudflare
        "1.1.1.1", "1.0.0.1", "2606:4700:4700::1111", "2606:4700:4700::1001",
        // Google
        "8.8.8.8", "8.8.4.4", "2001:4860:4860::8888", "2001:4860:4860::8844",
        // Quad9
        "9.9.9.9", "149.112.112.112", "2620:fe::fe", "2620:fe::9",
        // AdGuard
        "94.140.14.14", "94.140.15.15", "2a10:50c0::ad1:ff", "2a10:50c0::ad2:ff",
        // OpenDNS / Cisco Umbrella
        "208.67.222.222", "208.67.220.220",
        // NextDNS
        "45.90.28.0", "45.90.30.0",
        // CleanBrowsing
        "185.228.168.168", "185.228.169.168"
    ];

    /// <summary>
    /// Builds the full declarative anti-bypass firewall rule set.
    /// </summary>
    /// <param name="serviceBinaryPath">Full path to <c>AegisQuest.Windows.Service.exe</c> allowed to bypass DNS/DoH blocks.</param>
    /// <returns>Ordered list of firewall rule specifications.</returns>
    public static IReadOnlyList<FirewallRuleSpec> BuildDefaultAntiBypassRules(
        string serviceBinaryPath = DefaultServiceBinaryPath)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(serviceBinaryPath);

        return
        [
            new FirewallRuleSpec(
                Name: $"{RulePrefix}-Allow-Service-UDP53",
                DisplayName: "AegisQuest Guard Service Allow Outbound DNS UDP",
                Direction: FirewallRuleDirection.Outbound,
                Action: FirewallRuleAction.Allow,
                Protocol: "UDP",
                RemotePort: "53",
                ProgramPath: serviceBinaryPath,
                Description: "Allows AegisQuestGuardService to forward permitted DNS queries upstream."),
            new FirewallRuleSpec(
                Name: $"{RulePrefix}-Allow-Service-TCP53",
                DisplayName: "AegisQuest Guard Service Allow Outbound DNS TCP",
                Direction: FirewallRuleDirection.Outbound,
                Action: FirewallRuleAction.Allow,
                Protocol: "TCP",
                RemotePort: "53",
                ProgramPath: serviceBinaryPath,
                Description: "Allows AegisQuestGuardService to forward permitted TCP DNS queries upstream."),
            new FirewallRuleSpec(
                Name: $"{RulePrefix}-Block-UDP53",
                DisplayName: "AegisQuest Block Bypass Outbound DNS UDP/53",
                Direction: FirewallRuleDirection.Outbound,
                Action: FirewallRuleAction.Block,
                Protocol: "UDP",
                RemotePort: "53",
                Description: "Prevents child apps from bypassing the local AegisQuest DNS proxy via UDP/53."),
            new FirewallRuleSpec(
                Name: $"{RulePrefix}-Block-TCP53",
                DisplayName: "AegisQuest Block Bypass Outbound DNS TCP/53",
                Direction: FirewallRuleDirection.Outbound,
                Action: FirewallRuleAction.Block,
                Protocol: "TCP",
                RemotePort: "53",
                Description: "Prevents child apps from bypassing the local AegisQuest DNS proxy via TCP/53."),
            new FirewallRuleSpec(
                Name: $"{RulePrefix}-Block-DoT-TCP853",
                DisplayName: "AegisQuest Block Outbound DoT TCP/853",
                Direction: FirewallRuleDirection.Outbound,
                Action: FirewallRuleAction.Block,
                Protocol: "TCP",
                RemotePort: "853",
                Description: "Blocks DNS-over-TLS (TCP/853) outside AegisQuestGuardService."),
            new FirewallRuleSpec(
                Name: $"{RulePrefix}-Block-DoQ-UDP853",
                DisplayName: "AegisQuest Block Outbound DoQ UDP/853",
                Direction: FirewallRuleDirection.Outbound,
                Action: FirewallRuleAction.Block,
                Protocol: "UDP",
                RemotePort: "853",
                Description: "Blocks DNS-over-QUIC (UDP/853) outside AegisQuestGuardService."),
            new FirewallRuleSpec(
                Name: $"{RulePrefix}-Block-QUIC-UDP443",
                DisplayName: "AegisQuest Block Outbound QUIC UDP/443",
                Direction: FirewallRuleDirection.Outbound,
                Action: FirewallRuleAction.Block,
                Protocol: "UDP",
                RemotePort: "443",
                Description: "Disables HTTP/3 QUIC so browsers gracefully fall back to inspectable TLS/TCP."),
            new FirewallRuleSpec(
                Name: $"{RulePrefix}-Block-DoH-IPs-TCP443",
                DisplayName: "AegisQuest Block Known DoH Resolvers TCP/443",
                Direction: FirewallRuleDirection.Outbound,
                Action: FirewallRuleAction.Block,
                Protocol: "TCP",
                RemotePort: "443",
                RemoteAddresses: KnownDohResolverIps,
                Description: "Blocks direct DNS-over-HTTPS connections to known public DoH resolver IP addresses."),
            new FirewallRuleSpec(
                Name: $"{RulePrefix}-Block-DoH-IPs-UDP443",
                DisplayName: "AegisQuest Block Known DoH Resolvers UDP/443",
                Direction: FirewallRuleDirection.Outbound,
                Action: FirewallRuleAction.Block,
                Protocol: "UDP",
                RemotePort: "443",
                RemoteAddresses: KnownDohResolverIps,
                Description: "Blocks HTTP/3 DNS-over-HTTPS connections to known public DoH resolver IP addresses.")
        ];
    }

    /// <summary>
    /// Generates an idempotent PowerShell script using <c>New-NetFirewallRule</c> to apply all anti-bypass rules.
    /// </summary>
    /// <param name="serviceBinaryPath">Full path to <c>AegisQuest.Windows.Service.exe</c>.</param>
    /// <returns>PowerShell script text ready for execution with Administrator privileges.</returns>
    public static string GeneratePowerShellScript(string serviceBinaryPath = DefaultServiceBinaryPath)
    {
        var rules = BuildDefaultAntiBypassRules(serviceBinaryPath);
        var sb = new StringBuilder();
        sb.AppendLine("# AegisQuest Windows Firewall / WFP Anti-Bypass Rules");
        sb.AppendLine($"Get-NetFirewallRule -Name '{RulePrefix}-*' -ErrorAction SilentlyContinue | Remove-NetFirewallRule");

        foreach (var rule in rules)
        {
            sb.Append($"New-NetFirewallRule -Name '{rule.Name}' -DisplayName '{rule.DisplayName}' ");
            sb.Append($"-Direction {rule.Direction} -Action {rule.Action} -Protocol {rule.Protocol} -Profile Any -Enabled True");

            if (!string.IsNullOrWhiteSpace(rule.RemotePort))
            {
                sb.Append($" -RemotePort {rule.RemotePort}");
            }

            if (rule.RemoteAddresses is { Count: > 0 })
            {
                string addrList = string.Join(",", rule.RemoteAddresses.Select(ip => $"'{ip}'"));
                sb.Append($" -RemoteAddress @({addrList})");
            }

            if (!string.IsNullOrWhiteSpace(rule.ProgramPath))
            {
                sb.Append($" -Program '{rule.ProgramPath}'");
            }

            if (!string.IsNullOrWhiteSpace(rule.Description))
            {
                sb.Append($" -Description '{rule.Description}'");
            }

            sb.AppendLine(" | Out-Null");
        }

        return sb.ToString();
    }

    /// <summary>
    /// Generates <c>netsh advfirewall firewall</c> commands equivalent to the PowerShell rule set.
    /// </summary>
    /// <param name="serviceBinaryPath">Full path to <c>AegisQuest.Windows.Service.exe</c>.</param>
    /// <returns>Newline-delimited <c>netsh</c> commands.</returns>
    public static string GenerateNetshCommands(string serviceBinaryPath = DefaultServiceBinaryPath)
    {
        var rules = BuildDefaultAntiBypassRules(serviceBinaryPath);
        var sb = new StringBuilder();

        foreach (var rule in rules)
        {
            string dir = rule.Direction == FirewallRuleDirection.Outbound ? "out" : "in";
            string action = rule.Action == FirewallRuleAction.Allow ? "allow" : "block";
            sb.Append($"netsh advfirewall firewall add rule name=\"{rule.Name}\" dir={dir} action={action} protocol={rule.Protocol}");

            if (!string.IsNullOrWhiteSpace(rule.RemotePort))
            {
                sb.Append($" remoteport={rule.RemotePort}");
            }

            if (rule.RemoteAddresses is { Count: > 0 })
            {
                sb.Append($" remoteip={string.Join(",", rule.RemoteAddresses)}");
            }

            if (!string.IsNullOrWhiteSpace(rule.ProgramPath))
            {
                sb.Append($" program=\"{rule.ProgramPath}\"");
            }

            sb.AppendLine(" enable=yes profile=any");
        }

        return sb.ToString();
    }

    /// <summary>
    /// Generates PowerShell cleanup commands to remove all AegisQuest anti-bypass firewall rules on break-glass unenroll.
    /// </summary>
    public static string GenerateRemovalCommands()
    {
        return $"Get-NetFirewallRule -Name '{RulePrefix}-*' -ErrorAction SilentlyContinue | Remove-NetFirewallRule";
    }
}
