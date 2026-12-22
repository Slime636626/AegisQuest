using System.Text;
using System.Text.Json;

namespace AegisQuest.Windows.Core;

/// <summary>
/// HTTP response payload produced by <see cref="StaticLauncherAssetServer"/> for bundled Child Launcher assets.
/// </summary>
/// <param name="StatusCode">HTTP status code (e.g. 200, 403, 404).</param>
/// <param name="ContentType">MIME Content-Type header value.</param>
/// <param name="Body">Response body bytes.</param>
public sealed record StaticAssetResult(int StatusCode, string ContentType, byte[] Body);

/// <summary>
/// Resolves and serves bundled AegisQuest Child Launcher static assets under <c>/app/</c>
/// with strict path-traversal rejection and <c>window.__AEGIS_BRIDGE_TOKEN__</c> injection into <c>index.html</c>.
/// </summary>
public static class StaticLauncherAssetServer
{
    /// <summary>
    /// URL prefix under which the bundled Child Launcher UI is served on the loopback bridge.
    /// </summary>
    public const string AppRoutePrefix = "/app";

    /// <summary>
    /// Resolves an HTTP request path under <c>/app/</c> against <paramref name="staticRootDir"/>.
    /// </summary>
    /// <param name="staticRootDir">Absolute or relative directory containing <c>index.html</c> and assets.</param>
    /// <param name="requestPath">Raw request path (e.g. <c>/app/</c>, <c>/app/index.html</c>, <c>/app/assets/index.js</c>).</param>
    /// <param name="injectedBridgeToken">Optional loopback bearer token injected into <c>index.html</c>.</param>
    /// <returns>A <see cref="StaticAssetResult"/> representing the HTTP response.</returns>
    public static StaticAssetResult Resolve(string staticRootDir, string requestPath, string? injectedBridgeToken = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(staticRootDir);

        if (string.IsNullOrWhiteSpace(requestPath))
        {
            return TextResponse(404, "Not Found");
        }

        string decodedPath;
        try
        {
            decodedPath = Uri.UnescapeDataString(requestPath);
        }
        catch (UriFormatException)
        {
            return TextResponse(403, "Forbidden");
        }

        if (decodedPath.Contains('\0') ||
            decodedPath.Contains("..", StringComparison.Ordinal) ||
            decodedPath.Contains('\\'))
        {
            return TextResponse(403, "Forbidden");
        }

        if (!decodedPath.StartsWith(AppRoutePrefix, StringComparison.OrdinalIgnoreCase))
        {
            return TextResponse(404, "Not Found");
        }

        string relative = decodedPath.Length == AppRoutePrefix.Length
            ? string.Empty
            : decodedPath[AppRoutePrefix.Length..];

        if (relative.Length > 0 && relative[0] != '/')
        {
            return TextResponse(404, "Not Found");
        }

        relative = relative.TrimStart('/');
        if (string.IsNullOrEmpty(relative))
        {
            relative = "index.html";
        }

        if (relative.Contains("..", StringComparison.Ordinal) || relative.Contains(':'))
        {
            return TextResponse(403, "Forbidden");
        }

        string rootFullPath = Path.GetFullPath(staticRootDir);
        string rootWithSeparator = rootFullPath.EndsWith(Path.DirectorySeparatorChar)
            ? rootFullPath
            : rootFullPath + Path.DirectorySeparatorChar;

        string candidateFullPath = Path.GetFullPath(Path.Combine(rootFullPath, relative.Replace('/', Path.DirectorySeparatorChar)));

        if (!candidateFullPath.StartsWith(rootWithSeparator, StringComparison.Ordinal) &&
            !string.Equals(candidateFullPath, rootFullPath, StringComparison.Ordinal))
        {
            return TextResponse(403, "Forbidden");
        }

        if (!File.Exists(candidateFullPath))
        {
            return TextResponse(404, "Not Found");
        }

        string contentType = GetMimeType(candidateFullPath);
        if (string.Equals(Path.GetFileName(candidateFullPath), "index.html", StringComparison.OrdinalIgnoreCase) &&
            !string.IsNullOrWhiteSpace(injectedBridgeToken))
        {
            string html = File.ReadAllText(candidateFullPath, Encoding.UTF8);
            string injected = InjectBridgeToken(html, injectedBridgeToken);
            return new StaticAssetResult(200, contentType, Encoding.UTF8.GetBytes(injected));
        }

        byte[] bytes = File.ReadAllBytes(candidateFullPath);
        return new StaticAssetResult(200, contentType, bytes);
    }

    /// <summary>
    /// Injects <c>&lt;script&gt;window.__AEGIS_BRIDGE_TOKEN__="...";&lt;/script&gt;</c> into an HTML document.
    /// </summary>
    /// <param name="html">Source HTML content.</param>
    /// <param name="token">CSPRNG loopback bridge token.</param>
    /// <returns>HTML document containing the injected bootstrap script.</returns>
    public static string InjectBridgeToken(string html, string token)
    {
        ArgumentNullException.ThrowIfNull(html);
        ArgumentException.ThrowIfNullOrWhiteSpace(token);

        string jsonToken = JsonSerializer.Serialize(token);
        string scriptTag = $"<script>window.__AEGIS_BRIDGE_TOKEN__={jsonToken};</script>";

        int headCloseIndex = html.IndexOf("</head>", StringComparison.OrdinalIgnoreCase);
        if (headCloseIndex >= 0)
        {
            return html.Insert(headCloseIndex, scriptTag);
        }

        return scriptTag + html;
    }

    /// <summary>
    /// Returns the HTTP Content-Type header value for a static asset path.
    /// </summary>
    /// <param name="filePath">Path or filename with extension.</param>
    /// <returns>MIME type string.</returns>
    public static string GetMimeType(string filePath)
    {
        string ext = Path.GetExtension(filePath).ToLowerInvariant();
        return ext switch
        {
            ".html" or ".htm" => "text/html; charset=utf-8",
            ".js" or ".mjs" => "application/javascript; charset=utf-8",
            ".css" => "text/css; charset=utf-8",
            ".json" => "application/json; charset=utf-8",
            ".svg" => "image/svg+xml",
            ".png" => "image/png",
            ".jpg" or ".jpeg" => "image/jpeg",
            ".ico" => "image/x-icon",
            ".woff2" => "font/woff2",
            ".wasm" => "application/wasm",
            _ => "application/octet-stream"
        };
    }

    private static StaticAssetResult TextResponse(int statusCode, string message)
    {
        return new StaticAssetResult(statusCode, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes(message));
    }
}
