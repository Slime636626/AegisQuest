using AegisQuest.Desktop.Models;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Abstraction for communicating with the local Windows/Linux enforcement daemon bridge.
/// </summary>
public interface ILocalAgentBridgeClient
{
    /// <summary>
    /// Base loopback endpoint URL of the local enforcement agent.
    /// </summary>
    string BaseUrl { get; }

    /// <summary>
    /// Returns true if a bearer token has been generated or supplied for loopback IPC.
    /// </summary>
    bool HasBearerToken { get; }

    /// <summary>
    /// Queries <c>/health</c> on the local enforcement agent.
    /// </summary>
    Task<AgentBridgeStatus> CheckHealthAsync(CancellationToken ct = default);

    /// <summary>
    /// Queries <c>/status</c> on the local enforcement agent.
    /// </summary>
    Task<AgentBridgeStatus> GetStatusAsync(CancellationToken ct = default);
}
