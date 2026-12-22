using System.Text;

namespace AegisQuest.Windows.Core;

/// <summary>
/// Registry value type used by <see cref="BrowserPolicyGenerator"/>.
/// </summary>
public enum RegistryPolicyValueKind
{
    String,
    DWord
}

/// <summary>
/// Represents a single HKLM registry policy entry disabling browser DNS-over-HTTPS bypass.
/// </summary>
public sealed record RegistryPolicyEntry(
    string Browser,
    string Hive,
    string KeyPath,
    string ValueName,
    RegistryPolicyValueKind ValueKind,
    string Value);

/// <summary>
/// Generates HKLM registry policy definitions setting <c>DnsOverHttpsMode=off</c> for Chrome, Edge, and Firefox
/// so browsers cannot bypass local DNS filtering.
/// </summary>
public static class BrowserPolicyGenerator
{
    public const string DnsOverHttpsModeValueName = "DnsOverHttpsMode";
    public const string DnsOverHttpsModeOff = "off";

    /// <summary>
    /// Returns the complete set of HKLM policy entries for Google Chrome, Microsoft Edge, and Mozilla Firefox.
    /// </summary>
    public static IReadOnlyList<RegistryPolicyEntry> GetAllEntries()
    {
        return
        [
            new(
                Browser: "Chrome",
                Hive: "HKEY_LOCAL_MACHINE",
                KeyPath: @"SOFTWARE\Policies\Google\Chrome",
                ValueName: DnsOverHttpsModeValueName,
                ValueKind: RegistryPolicyValueKind.String,
                Value: DnsOverHttpsModeOff),
            new(
                Browser: "Edge",
                Hive: "HKEY_LOCAL_MACHINE",
                KeyPath: @"SOFTWARE\Policies\Microsoft\Edge",
                ValueName: DnsOverHttpsModeValueName,
                ValueKind: RegistryPolicyValueKind.String,
                Value: DnsOverHttpsModeOff),
            new(
                Browser: "Firefox",
                Hive: "HKEY_LOCAL_MACHINE",
                KeyPath: @"SOFTWARE\Policies\Mozilla\Firefox",
                ValueName: DnsOverHttpsModeValueName,
                ValueKind: RegistryPolicyValueKind.String,
                Value: DnsOverHttpsModeOff),
            new(
                Browser: "Firefox",
                Hive: "HKEY_LOCAL_MACHINE",
                KeyPath: @"SOFTWARE\Policies\Mozilla\Firefox\DNSOverHTTPS",
                ValueName: "Enabled",
                ValueKind: RegistryPolicyValueKind.DWord,
                Value: "0"),
            new(
                Browser: "Firefox",
                Hive: "HKEY_LOCAL_MACHINE",
                KeyPath: @"SOFTWARE\Policies\Mozilla\Firefox\DNSOverHTTPS",
                ValueName: "Locked",
                ValueKind: RegistryPolicyValueKind.DWord,
                Value: "1")
        ];
    }

    /// <summary>
    /// Renders a Windows Registry Editor (<c>.reg</c>) file containing all HKLM DoH-disable policies.
    /// </summary>
    public static string GenerateRegFile()
    {
        var sb = new StringBuilder();
        sb.AppendLine("Windows Registry Editor Version 5.00");
        sb.AppendLine();

        foreach (var group in GetAllEntries().GroupBy(e => $@"{e.Hive}\{e.KeyPath}"))
        {
            sb.Append('[').Append(group.Key).AppendLine("]");
            foreach (var entry in group)
            {
                if (entry.ValueKind == RegistryPolicyValueKind.String)
                {
                    sb.Append('"').Append(entry.ValueName).Append("\"=\"").Append(entry.Value).AppendLine("\"");
                }
                else
                {
                    uint parsed = uint.Parse(entry.Value);
                    sb.Append('"').Append(entry.ValueName).Append("\"=dword:").Append(parsed.ToString("x8")).AppendLine();
                }
            }

            sb.AppendLine();
        }

        return sb.ToString();
    }

    /// <summary>
    /// Renders PowerShell commands that apply all HKLM DoH-disable policies idempotently.
    /// </summary>
    public static string GeneratePowerShellCommands()
    {
        var sb = new StringBuilder();
        foreach (var entry in GetAllEntries())
        {
            string psPath = $@"HKLM:\{entry.KeyPath}";
            string psType = entry.ValueKind == RegistryPolicyValueKind.String ? "String" : "DWord";
            string psVal = entry.ValueKind == RegistryPolicyValueKind.String ? $"\"{entry.Value}\"" : entry.Value;
            sb.AppendLine($"New-Item -Path \"{psPath}\" -Force | Out-Null");
            sb.AppendLine($"New-ItemProperty -Path \"{psPath}\" -Name \"{entry.ValueName}\" -PropertyType {psType} -Value {psVal} -Force | Out-Null");
        }

        return sb.ToString();
    }
}
