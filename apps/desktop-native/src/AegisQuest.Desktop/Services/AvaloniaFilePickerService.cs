using Avalonia.Controls;
using Avalonia.Platform.Storage;
using AegisQuest.Desktop.Models;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Cross-platform native file picker backed by Avalonia's <see cref="IStorageProvider"/>.
/// Works natively on Windows, Linux, and macOS with zero WebView dependencies.
/// </summary>
public sealed class AvaloniaFilePickerService(Func<TopLevel?> topLevelProvider) : IFilePickerService
{
    private readonly Func<TopLevel?> _topLevelProvider =
        topLevelProvider ?? throw new ArgumentNullException(nameof(topLevelProvider));

    /// <inheritdoc />
    public async Task<SelectedProofPhoto?> PickImageProofAsync(CancellationToken ct = default)
    {
        var topLevel = _topLevelProvider();
        if (topLevel?.StorageProvider is not { CanOpen: true } storageProvider)
            return null;

        var files = await storageProvider.OpenFilePickerAsync(new FilePickerOpenOptions
        {
            Title = "Vyber fotku splnenej úlohy",
            AllowMultiple = false,
            FileTypeFilter =
            [
                new FilePickerFileType("Obrázky")
                {
                    Patterns = ["*.jpg", "*.jpeg", "*.png", "*.webp", "*.gif", "*.bmp", "*.heic"],
                    MimeTypes = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/bmp", "image/heic"]
                }
            ]
        });

        if (files is not [var file])
            return null;

        await using var stream = await file.OpenReadAsync().ConfigureAwait(false);
        using var memory = new MemoryStream();
        await stream.CopyToAsync(memory, ct).ConfigureAwait(false);

        var filePath = file.TryGetLocalPath() ?? file.Name;
        return new SelectedProofPhoto(file.Name, filePath, memory.ToArray());
    }
}
