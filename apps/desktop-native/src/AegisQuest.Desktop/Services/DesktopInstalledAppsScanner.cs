using System.Runtime.Versioning;
using AegisQuest.Desktop.Models;
using Microsoft.Win32;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Cross-platform desktop application scanner.
/// Linux parses <c>.desktop</c> files; Windows scans Start Menu shortcuts and Uninstall registry keys.
/// </summary>
public sealed class DesktopInstalledAppsScanner : IInstalledAppsScanner
{
    /// <inheritdoc />
    public IReadOnlyList<DetectedDesktopApp> ScanInstalledApps()
    {
        if (OperatingSystem.IsWindows())
            return ScanWindowsApps();

        if (OperatingSystem.IsLinux())
            return ScanLinuxDesktopEntries();

        return [];
    }

    /// <summary>
    /// Parses a freedesktop <c>.desktop</c> entry file's contents.
    /// Skips entries marked <c>NoDisplay=true</c>, <c>Hidden=true</c>, or missing <c>Name=</c>/<c>Exec=</c>.
    /// </summary>
    public static DetectedDesktopApp? ParseDesktopEntry(string content)
    {
        if (string.IsNullOrWhiteSpace(content))
            return null;

        var inDesktopEntry = false;
        string? name = null;
        string? exec = null;
        string? categories = null;
        var noDisplay = false;
        var hidden = false;

        foreach (var rawLine in content.Split('\n'))
        {
            var line = rawLine.Trim();
            if (line.Length == 0 || line.StartsWith('#'))
                continue;

            if (line.StartsWith('[') && line.EndsWith(']'))
            {
                if (inDesktopEntry)
                    break;
                inDesktopEntry = string.Equals(line, "[Desktop Entry]", StringComparison.Ordinal);
                continue;
            }

            if (!inDesktopEntry)
                continue;

            var sepIndex = line.IndexOf('=');
            if (sepIndex <= 0)
                continue;

            var key = line[..sepIndex].Trim();
            var value = line[(sepIndex + 1)..].Trim();

            switch (key)
            {
                case "Name":
                    name = value;
                    break;
                case "Exec":
                    exec = NormalizeExecCommand(value);
                    break;
                case "Categories":
                    categories = value;
                    break;
                case "NoDisplay":
                    noDisplay = string.Equals(value, "true", StringComparison.OrdinalIgnoreCase);
                    break;
                case "Hidden":
                    hidden = string.Equals(value, "true", StringComparison.OrdinalIgnoreCase);
                    break;
            }
        }

        if (noDisplay || hidden || string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(exec))
            return null;

        return new DetectedDesktopApp(
            Name: name,
            ExecutablePattern: exec,
            Category: MapDesktopCategory(categories));
    }

    /// <summary>
    /// Merges newly detected OS apps into the parent's existing <see cref="AppAccessRule"/> list,
    /// preserving any existing <c>IsAllowed</c> and <c>DailyMinutes</c> configuration.
    /// </summary>
    public static List<AppAccessRule> MergeDetectedApps(
        IEnumerable<DetectedDesktopApp> detected,
        IEnumerable<AppAccessRule> existingRules)
    {
        ArgumentNullException.ThrowIfNull(detected);
        ArgumentNullException.ThrowIfNull(existingRules);

        var merged = existingRules.ToList();
        var existingPatterns = new HashSet<string>(
            merged.Select(r => r.TargetPattern.Trim()),
            StringComparer.OrdinalIgnoreCase);

        foreach (var app in detected)
        {
            if (string.IsNullOrWhiteSpace(app.Name) || string.IsNullOrWhiteSpace(app.ExecutablePattern))
                continue;

            var pattern = app.ExecutablePattern.Trim();
            if (existingPatterns.Contains(pattern))
                continue;

            merged.Add(new AppAccessRule
            {
                Id = Guid.NewGuid().ToString("N"),
                Name = app.Name.Trim(),
                Category = string.IsNullOrWhiteSpace(app.Category) ? "Ostatné" : app.Category.Trim(),
                TargetPattern = pattern,
                IsAllowed = true,
                IsUnlimited = true,
                DailyMinutes = 0
            });
            existingPatterns.Add(pattern);
        }

        return merged;
    }

    private static IReadOnlyList<DetectedDesktopApp> ScanLinuxDesktopEntries()
    {
        var dirs = new List<string> { "/usr/share/applications" };
        var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        if (!string.IsNullOrWhiteSpace(home))
            dirs.Add(Path.Combine(home, ".local", "share", "applications"));

        var results = new Dictionary<string, DetectedDesktopApp>(StringComparer.OrdinalIgnoreCase);

        foreach (var dir in dirs)
        {
            if (!Directory.Exists(dir))
                continue;

            foreach (var file in Directory.EnumerateFiles(dir, "*.desktop", SearchOption.TopDirectoryOnly))
            {
                try
                {
                    var content = File.ReadAllText(file);
                    var parsed = ParseDesktopEntry(content);
                    if (parsed is not null && !results.ContainsKey(parsed.ExecutablePattern))
                        results[parsed.ExecutablePattern] = parsed;
                }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
                {
                    // Skip unreadable desktop entries
                }
            }
        }

        return [.. results.Values.OrderBy(a => a.Name, StringComparer.OrdinalIgnoreCase)];
    }

    [SupportedOSPlatform("windows")]
    private static IReadOnlyList<DetectedDesktopApp> ScanWindowsApps()
    {
        var results = new Dictionary<string, DetectedDesktopApp>(StringComparer.OrdinalIgnoreCase);

        // 1. Start Menu shortcuts
        var startMenuDirs = new[]
        {
            Environment.GetFolderPath(Environment.SpecialFolder.CommonPrograms),
            Environment.GetFolderPath(Environment.SpecialFolder.Programs)
        };

        foreach (var dir in startMenuDirs)
        {
            if (string.IsNullOrWhiteSpace(dir) || !Directory.Exists(dir))
                continue;

            try
            {
                foreach (var lnk in Directory.EnumerateFiles(dir, "*.lnk", SearchOption.AllDirectories))
                {
                    var name = Path.GetFileNameWithoutExtension(lnk);
                    if (string.IsNullOrWhiteSpace(name) || name.Contains("Uninstall", StringComparison.OrdinalIgnoreCase))
                        continue;

                    results.TryAdd(name, new DetectedDesktopApp(name, name, "Aplikácia"));
                }
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                // Skip inaccessible Start Menu subdirectories
            }
        }

        // 2. Uninstall registry keys
        var registryPaths = new[]
        {
            @"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
            @"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"
        };

        foreach (var path in registryPaths)
        {
            ScanUninstallKey(Registry.LocalMachine, path, results);
            ScanUninstallKey(Registry.CurrentUser, path, results);
        }

        return [.. results.Values.OrderBy(a => a.Name, StringComparer.OrdinalIgnoreCase)];
    }

    [SupportedOSPlatform("windows")]
    private static void ScanUninstallKey(RegistryKey root, string subKeyPath, Dictionary<string, DetectedDesktopApp> results)
    {
        try
        {
            using var key = root.OpenSubKey(subKeyPath);
            if (key is null)
                return;

            foreach (var name in key.GetSubKeyNames())
            {
                using var appKey = key.OpenSubKey(name);
                var displayName = appKey?.GetValue("DisplayName") as string;
                var displayIcon = appKey?.GetValue("DisplayIcon") as string;
                if (string.IsNullOrWhiteSpace(displayName))
                    continue;

                var pattern = !string.IsNullOrWhiteSpace(displayIcon)
                    ? Path.GetFileNameWithoutExtension(displayIcon.Split(',')[0].Trim('"', ' '))
                    : displayName.Trim();

                if (string.IsNullOrWhiteSpace(pattern))
                    pattern = displayName.Trim();

                results.TryAdd(pattern, new DetectedDesktopApp(displayName.Trim(), pattern, "Aplikácia"));
            }
        }
        catch (Exception ex) when (ex is UnauthorizedAccessException or System.Security.SecurityException)
        {
            // Skip restricted registry keys
        }
    }

    private static string NormalizeExecCommand(string rawExec)
    {
        var trimmed = rawExec.Trim();
        if (trimmed.StartsWith('"'))
        {
            var closing = trimmed.IndexOf('"', 1);
            if (closing > 1)
                return Path.GetFileName(trimmed[1..closing]);
        }

        var token = trimmed.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? string.Empty;
        return Path.GetFileName(token);
    }

    private static string MapDesktopCategory(string? categories)
    {
        if (string.IsNullOrWhiteSpace(categories))
            return "Aplikácia";

        if (categories.Contains("Game", StringComparison.OrdinalIgnoreCase))
            return "Hry";
        if (categories.Contains("WebBrowser", StringComparison.OrdinalIgnoreCase) || categories.Contains("Network", StringComparison.OrdinalIgnoreCase))
            return "Prehliadač";
        if (categories.Contains("AudioVideo", StringComparison.OrdinalIgnoreCase) || categories.Contains("Video", StringComparison.OrdinalIgnoreCase))
            return "Video";
        if (categories.Contains("Education", StringComparison.OrdinalIgnoreCase) || categories.Contains("Office", StringComparison.OrdinalIgnoreCase))
            return "Učenie";
        if (categories.Contains("Development", StringComparison.OrdinalIgnoreCase))
            return "Nástroje";

        return "Aplikácia";
    }
}
