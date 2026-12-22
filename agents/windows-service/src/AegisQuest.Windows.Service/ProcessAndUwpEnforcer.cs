using System.Diagnostics;
using AegisQuest.Windows.Core;

namespace AegisQuest.Windows.Service;

/// <summary>
/// Enforces blocked Win32 desktop executables and UWP (<c>ApplicationFrameHost</c> / packaged app) processes
/// strictly for enforced child SIDs while leaving parent administrator sessions untouched.
/// </summary>
public sealed class ProcessAndUwpEnforcer(SidPolicyRouter sidRouter)
{
    private readonly SidPolicyRouter _sidRouter = sidRouter ?? throw new ArgumentNullException(nameof(sidRouter));
    private readonly HashSet<string> _blockedProcessNames = new(StringComparer.OrdinalIgnoreCase);
    private readonly HashSet<string> _blockedUwpPackagePrefixes = new(StringComparer.OrdinalIgnoreCase);
    private readonly object _lock = new();

    /// <summary>
    /// Replaces the blocked Win32 process names and UWP package family prefixes.
    /// </summary>
    public void UpdateBlocklists(IEnumerable<string> processNames, IEnumerable<string> uwpPackagePrefixes)
    {
        ArgumentNullException.ThrowIfNull(processNames);
        ArgumentNullException.ThrowIfNull(uwpPackagePrefixes);

        lock (_lock)
        {
            _blockedProcessNames.Clear();
            foreach (string name in processNames)
            {
                string trimmed = name.Trim();
                if (trimmed.EndsWith(".exe", StringComparison.OrdinalIgnoreCase))
                {
                    trimmed = trimmed[..^4];
                }

                if (!string.IsNullOrEmpty(trimmed))
                {
                    _blockedProcessNames.Add(trimmed);
                }
            }

            _blockedUwpPackagePrefixes.Clear();
            foreach (string pkg in uwpPackagePrefixes)
            {
                if (!string.IsNullOrWhiteSpace(pkg))
                {
                    _blockedUwpPackagePrefixes.Add(pkg.Trim());
                }
            }
        }
    }

    /// <summary>
    /// Terminates any blocked Win32 or UWP processes if the given active session SID is enforced.
    /// </summary>
    /// <returns>Number of processes terminated.</returns>
    public int EnforceBlockedProcesses(string activeSessionSid)
    {
        var decision = _sidRouter.Route(activeSessionSid);
        if (!decision.IsEnforced)
        {
            return 0;
        }

        string[] blockedNames;
        string[] blockedUwp;
        lock (_lock)
        {
            blockedNames = [.. _blockedProcessNames];
            blockedUwp = [.. _blockedUwpPackagePrefixes];
        }

        int terminated = 0;

        foreach (string procName in blockedNames)
        {
            foreach (var proc in Process.GetProcessesByName(procName))
            {
                using (proc)
                {
                    if (TryTerminate(proc))
                    {
                        terminated++;
                    }
                }
            }
        }

        if (blockedUwp.Length > 0)
        {
            foreach (var proc in Process.GetProcessesByName("ApplicationFrameHost"))
            {
                using (proc)
                {
                    string title = proc.MainWindowTitle;
                    if (blockedUwp.Any(prefix => title.Contains(prefix, StringComparison.OrdinalIgnoreCase)))
                    {
                        if (TryTerminate(proc))
                        {
                            terminated++;
                        }
                    }
                }
            }
        }

        return terminated;
    }

    private static bool TryTerminate(Process process)
    {
        try
        {
            if (!process.HasExited)
            {
                process.Kill(entireProcessTree: true);
                return true;
            }
        }
        catch (Exception ex) when (ex is InvalidOperationException or System.ComponentModel.Win32Exception or NotSupportedException)
        {
            // Process may have exited concurrently or belong to a protected system session.
        }

        return false;
    }
}
