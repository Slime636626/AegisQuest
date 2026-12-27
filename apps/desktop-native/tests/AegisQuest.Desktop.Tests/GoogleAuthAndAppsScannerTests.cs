using System.Net;
using System.Text;
using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;
using Xunit;

namespace AegisQuest.Desktop.Tests;

public sealed class GoogleAuthAndAppsScannerTests
{
    [Fact]
    public async Task SignInWithGoogleIdTokenAsync_EmptyToken_ReturnsInvalidGoogleToken()
    {
        using var http = new HttpClient(new StubHttpHandler(_ => new HttpResponseMessage(HttpStatusCode.OK)));
        var client = new FirebaseAuthRestClient(http, apiKey: "test-api-key", googleClientId: "test-client-id");

        var result = await client.SignInWithGoogleIdTokenAsync("   ");

        Assert.False(result.Succeeded);
        Assert.Equal("INVALID_GOOGLE_TOKEN", result.ErrorCode);
    }

    [Fact]
    public async Task SignInWithGoogleIdTokenAsync_ValidResponse_ReturnsSessionAndPostsIdpBody()
    {
        string? capturedUrl = null;
        string? capturedBody = null;

        var handler = new StubHttpHandler(req =>
        {
            capturedUrl = req.RequestUri?.ToString();
            capturedBody = req.Content?.ReadAsStringAsync().GetAwaiter().GetResult();
            const string responseJson = """
                {
                  "localId": "uid-google-123",
                  "email": "parent@example.com",
                  "idToken": "fb-id-token-xyz",
                  "refreshToken": "fb-refresh-xyz",
                  "expiresIn": "3600"
                }
                """;
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(responseJson, Encoding.UTF8, "application/json")
            };
        });

        using var http = new HttpClient(handler);
        var client = new FirebaseAuthRestClient(http, apiKey: "test-api-key", googleClientId: "test-client-id");

        var result = await client.SignInWithGoogleIdTokenAsync("google-jwt-token");

        Assert.True(result.Succeeded);
        Assert.NotNull(result.Session);
        Assert.Equal("uid-google-123", result.Session.LocalId);
        Assert.Equal("parent@example.com", result.Session.Email);
        Assert.Equal("fb-id-token-xyz", result.Session.IdToken);
        Assert.Contains("accounts:signInWithIdp?key=test-api-key", capturedUrl);
        Assert.Contains("providerId=google.com", capturedBody);
        Assert.Contains("id_token=google-jwt-token", capturedBody);
    }

    [Fact]
    public void ParseGoogleWebClientIdFromJson_ReturnsClientType3()
    {
        const string json = """
            {
              "client": [
                {
                  "oauth_client": [
                    { "client_type": 1, "client_id": "android-id" },
                    { "client_type": 3, "client_id": "web-client-id.apps.googleusercontent.com" }
                  ]
                }
              ]
            }
            """;

        var clientId = FirebaseAuthRestClient.ParseGoogleWebClientIdFromJson(json);

        Assert.Equal("web-client-id.apps.googleusercontent.com", clientId);
    }

    [Fact]
    public void ParseDesktopEntry_ValidEntry_ParsesNameExecAndCategory()
    {
        const string desktopContent = """
            [Desktop Entry]
            Type=Application
            Name=Firefox
            Exec=/usr/lib/firefox/firefox %u
            Categories=Network;WebBrowser;
            """;

        var app = DesktopInstalledAppsScanner.ParseDesktopEntry(desktopContent);

        Assert.NotNull(app);
        Assert.Equal("Firefox", app.Name);
        Assert.Equal("firefox", app.ExecutablePattern);
        Assert.Equal("Prehliadač", app.Category);
    }

    [Fact]
    public void ParseDesktopEntry_NoDisplayOrHidden_ReturnsNull()
    {
        const string noDisplay = """
            [Desktop Entry]
            Name=Internal Helper
            Exec=/usr/bin/helper
            NoDisplay=true
            """;

        const string hidden = """
            [Desktop Entry]
            Name=Old App
            Exec=/usr/bin/old-app
            Hidden=true
            """;

        Assert.Null(DesktopInstalledAppsScanner.ParseDesktopEntry(noDisplay));
        Assert.Null(DesktopInstalledAppsScanner.ParseDesktopEntry(hidden));
    }

    [Fact]
    public void MergeDetectedApps_PreservesExistingRuleSettingsAndAddsNewApps()
    {
        var existing = new List<AppAccessRule>
        {
            new()
            {
                Id = "r1",
                Name = "Minecraft",
                Category = "Hry",
                TargetPattern = "minecraft",
                IsAllowed = false,
                DailyMinutes = 0
            }
        };

        var detected = new List<DetectedDesktopApp>
        {
            new("Minecraft Launcher", "minecraft", "Hry"),
            new("Firefox", "firefox", "Prehliadač")
        };

        var merged = DesktopInstalledAppsScanner.MergeDetectedApps(detected, existing);

        Assert.Equal(2, merged.Count);
        Assert.False(merged[0].IsAllowed);
        Assert.Equal(0, merged[0].DailyMinutes);
        Assert.Equal("Firefox", merged[1].Name);
        Assert.True(merged[1].IsAllowed);
        Assert.True(merged[1].IsUnlimited);
        Assert.Equal(0, merged[1].DailyMinutes);
    }

    private sealed class StubHttpHandler(Func<HttpRequestMessage, HttpResponseMessage> responder) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(responder(request));
    }
}
