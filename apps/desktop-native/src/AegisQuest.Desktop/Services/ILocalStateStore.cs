using AegisQuest.Desktop.Models;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Abstraction for persisting the local family workspace state across app restarts.
/// </summary>
public interface ILocalStateStore
{
    /// <summary>
    /// Loads the saved workspace state, or returns a clean empty state when no family exists yet.
    /// </summary>
    FamilyWorkspaceState Load();

    /// <summary>
    /// Persists the current workspace state to disk.
    /// </summary>
    void Save(FamilyWorkspaceState state);

    /// <summary>
    /// Clears persisted workspace state back to a clean unconfigured state.
    /// </summary>
    void Clear();
}
