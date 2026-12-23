using AegisQuest.Desktop.Models;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Framework-neutral abstraction for picking a real image file as quest proof.
/// </summary>
public interface IFilePickerService
{
    /// <summary>
    /// Opens the native OS image file picker and returns the selected photo bytes, or null if cancelled.
    /// </summary>
    Task<SelectedProofPhoto?> PickImageProofAsync(CancellationToken ct = default);
}
