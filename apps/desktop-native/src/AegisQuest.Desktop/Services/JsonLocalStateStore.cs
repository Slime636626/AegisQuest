using System.Text.Json;
using System.Text.Json.Serialization;
using AegisQuest.Desktop.Models;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// JSON file-backed state store under the user's application data folder.
/// Never seeds mock or example families.
/// </summary>
public sealed class JsonLocalStateStore : ILocalStateStore
{
    private readonly string _filePath;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Converters = { new JsonStringEnumConverter() }
    };

    /// <summary>
    /// Initializes a new instance of <see cref="JsonLocalStateStore"/>.
    /// </summary>
    /// <param name="filePath">Optional custom file path; defaults to the OS app data directory.</param>
    public JsonLocalStateStore(string? filePath = null)
    {
        if (!string.IsNullOrWhiteSpace(filePath))
        {
            _filePath = filePath;
        }
        else
        {
            var appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
            var folder = Path.Combine(appData, "AegisQuest");
            _filePath = Path.Combine(folder, "workspace-state.json");
        }
    }

    /// <inheritdoc />
    public FamilyWorkspaceState Load()
    {
        if (!File.Exists(_filePath))
            return new FamilyWorkspaceState();

        try
        {
            var json = File.ReadAllText(_filePath);
            return JsonSerializer.Deserialize<FamilyWorkspaceState>(json, JsonOptions) ?? new FamilyWorkspaceState();
        }
        catch (Exception ex) when (ex is IOException or JsonException or UnauthorizedAccessException)
        {
            return new FamilyWorkspaceState();
        }
    }

    /// <inheritdoc />
    public void Save(FamilyWorkspaceState state)
    {
        ArgumentNullException.ThrowIfNull(state);

        var dir = Path.GetDirectoryName(_filePath);
        if (!string.IsNullOrWhiteSpace(dir))
            Directory.CreateDirectory(dir);

        var json = JsonSerializer.Serialize(state, JsonOptions);
        File.WriteAllText(_filePath, json);
    }

    /// <inheritdoc />
    public void Clear()
    {
        if (File.Exists(_filePath))
            File.Delete(_filePath);
    }
}
