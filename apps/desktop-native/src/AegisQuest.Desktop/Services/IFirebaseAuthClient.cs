using AegisQuest.Desktop.Models;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Abstraction over Firebase Authentication REST endpoints for parent sign-in and registration.
/// </summary>
public interface IFirebaseAuthClient
{
    /// <summary>
    /// Returns true when a Firebase Web API key is configured from environment or settings.
    /// </summary>
    bool IsConfigured { get; }

    /// <summary>
    /// Signs in an existing parent account using email and password.
    /// </summary>
    Task<AuthResult> SignInWithEmailAsync(string email, string password, CancellationToken ct = default);

    /// <summary>
    /// Registers a new parent account using email and password.
    /// </summary>
    Task<AuthResult> SignUpWithEmailAsync(string email, string password, CancellationToken ct = default);

    /// <summary>
    /// Signs in via Google OAuth 2.0 loopback flow in the system browser and exchanges the ID token with Firebase Auth.
    /// </summary>
    Task<AuthResult> SignInWithGoogleAsync(CancellationToken ct = default);

    /// <summary>
    /// Exchanges a Google ID token directly with Firebase Auth REST <c>accounts:signInWithIdp</c>.
    /// </summary>
    Task<AuthResult> SignInWithGoogleIdTokenAsync(string googleIdToken, CancellationToken ct = default);
}
