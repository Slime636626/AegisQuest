namespace AegisQuest.Desktop.Services;

/// <summary>
/// Metadata for an installed desktop application discovered on Linux or Windows.
/// </summary>
public sealed record DetectedDesktopApp(
    string Name,
    string ExecutablePattern,
    string Category);

/// <summary>
/// Abstraction for scanning locally installed desktop applications.
/// </summary>
public interface IInstalledAppsScanner
{
    /// <summary>
    /// Scans the current OS for user-facing installed applications.
    /// </summary>
    IReadOnlyList<DetectedDesktopApp> ScanInstalledApps();
}
