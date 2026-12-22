using System.Text;
using AegisQuest.Windows.Core;
using Xunit;

namespace AegisQuest.Windows.Tests;

public sealed class StaticLauncherAssetServerTests : IDisposable
{
    private readonly string _tempRoot;

    public StaticLauncherAssetServerTests()
    {
        _tempRoot = Path.Combine(Path.GetTempPath(), $"aegis-static-test-{Guid.NewGuid():N}");
        Directory.CreateDirectory(Path.Combine(_tempRoot, "assets"));
        File.WriteAllText(
            Path.Combine(_tempRoot, "index.html"),
            "<!doctype html><html><head><title>AegisQuest</title></head><body><h1>Launcher</h1></body></html>",
            Encoding.UTF8);
        File.WriteAllText(
            Path.Combine(_tempRoot, "assets", "app.js"),
            "console.log('aegis');",
            Encoding.UTF8);
        File.WriteAllText(
            Path.Combine(_tempRoot, "assets", "style.css"),
            "body { background: #141413; }",
            Encoding.UTF8);
        File.WriteAllText(
            Path.Combine(_tempRoot, "assets", "icon.svg"),
            "<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>",
            Encoding.UTF8);
    }

    [Fact]
    public void Resolve_IndexHtml_InjectsBridgeTokenAndHtmlMimeType()
    {
        const string token = "csprng-token-12345";

        var result = StaticLauncherAssetServer.Resolve(_tempRoot, "/app/index.html", token);

        Assert.Equal(200, result.StatusCode);
        Assert.Equal("text/html; charset=utf-8", result.ContentType);
        string html = Encoding.UTF8.GetString(result.Body);
        Assert.Contains($"window.__AEGIS_BRIDGE_TOKEN__=\"{token}\";", html);
        Assert.Contains("<script>", html);
    }

    [Theory]
    [InlineData("/app")]
    [InlineData("/app/")]
    public void Resolve_AppRoot_ServesIndexHtml(string path)
    {
        var result = StaticLauncherAssetServer.Resolve(_tempRoot, path, "tok-root");

        Assert.Equal(200, result.StatusCode);
        Assert.Equal("text/html; charset=utf-8", result.ContentType);
        Assert.Contains("window.__AEGIS_BRIDGE_TOKEN__=\"tok-root\";", Encoding.UTF8.GetString(result.Body));
    }

    [Theory]
    [InlineData("/app/assets/app.js", "application/javascript; charset=utf-8")]
    [InlineData("/app/assets/style.css", "text/css; charset=utf-8")]
    [InlineData("/app/assets/icon.svg", "image/svg+xml")]
    public void Resolve_StaticAssets_ReturnsExpectedMimeTypes(string path, string expectedMime)
    {
        var result = StaticLauncherAssetServer.Resolve(_tempRoot, path, "tok-unused");

        Assert.Equal(200, result.StatusCode);
        Assert.Equal(expectedMime, result.ContentType);
    }

    [Theory]
    [InlineData("/app/../secret.txt")]
    [InlineData("/app/assets/../../secret.txt")]
    [InlineData("/app/%2e%2e/secret.txt")]
    [InlineData("/app/..\\secret.txt")]
    public void Resolve_PathTraversal_Returns403Forbidden(string maliciousPath)
    {
        var result = StaticLauncherAssetServer.Resolve(_tempRoot, maliciousPath, "tok");

        Assert.Equal(403, result.StatusCode);
    }

    [Fact]
    public void Resolve_MissingFile_Returns404NotFound()
    {
        var result = StaticLauncherAssetServer.Resolve(_tempRoot, "/app/does-not-exist.js", "tok");

        Assert.Equal(404, result.StatusCode);
    }

    public void Dispose()
    {
        if (Directory.Exists(_tempRoot))
        {
            Directory.Delete(_tempRoot, recursive: true);
        }
    }
}
