using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using AegisQuest.Windows.Core;

namespace AegisQuest.Windows.Service;

/// <summary>
/// Loopback-only (<c>127.0.0.1</c>) authenticated HTTP bridge guarded by per-SID CSPRNG bearer tokens.
/// Prevents unprivileged child processes from spoofing status queries or control requests.
/// </summary>
public sealed class AuthenticatedLocalhostBridge : IDisposable
{
    private readonly SidPolicyRouter _sidRouter;
    private readonly LeaseStateMachine _lease;
    private readonly HttpListener _listener;
    private readonly string _staticRootDir;
    private readonly Dictionary<string, string> _sidTokens = new(StringComparer.OrdinalIgnoreCase);
    private readonly object _tokenLock = new();
    private string? _uiBootstrapToken;

    public const int DefaultPort = 47891;

    public AuthenticatedLocalhostBridge(
        SidPolicyRouter sidRouter,
        LeaseStateMachine lease,
        int port = DefaultPort,
        string? staticRootDir = null)
    {
        _sidRouter = sidRouter ?? throw new ArgumentNullException(nameof(sidRouter));
        _lease = lease ?? throw new ArgumentNullException(nameof(lease));
        _staticRootDir = string.IsNullOrWhiteSpace(staticRootDir)
            ? Path.Combine(AppContext.BaseDirectory, "wwwroot", "child-launcher")
            : staticRootDir;
        _listener = new HttpListener();
        _listener.Prefixes.Add($"http://127.0.0.1:{port}/");
    }

    /// <summary>
    /// Issues or rotates a 256-bit CSPRNG bearer token scoped to the given Windows SID.
    /// </summary>
    public string IssueTokenForSid(string sid)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(sid);
        string token = Es256Verifier.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
        lock (_tokenLock)
        {
            _sidTokens[sid] = token;
        }

        return token;
    }

    /// <summary>
    /// Validates a bearer token in constant time and resolves its associated Windows SID.
    /// </summary>
    public bool TryValidateToken(string? presentedToken, out string sid)
    {
        sid = string.Empty;
        if (string.IsNullOrWhiteSpace(presentedToken))
        {
            return false;
        }

        byte[] presentedBytes = Encoding.UTF8.GetBytes(presentedToken);
        lock (_tokenLock)
        {
            foreach (var (mappedSid, storedToken) in _sidTokens)
            {
                byte[] storedBytes = Encoding.UTF8.GetBytes(storedToken);
                if (presentedBytes.Length == storedBytes.Length &&
                    CryptographicOperations.FixedTimeEquals(presentedBytes, storedBytes))
                {
                    sid = mappedSid;
                    return true;
                }
            }
        }

        return false;
    }

    /// <summary>
    /// Starts the loopback HTTP listener until <paramref name="cancellationToken"/> is triggered.
    /// </summary>
    public async Task StartAsync(CancellationToken cancellationToken)
    {
        try
        {
            _listener.Start();
        }
        catch (HttpListenerException)
        {
            return;
        }

        using var reg = cancellationToken.Register(() =>
        {
            try { _listener.Stop(); } catch (ObjectDisposedException) { }
        });

        while (!cancellationToken.IsCancellationRequested && _listener.IsListening)
        {
            try
            {
                var ctx = await _listener.GetContextAsync().ConfigureAwait(false);
                _ = HandleRequestAsync(ctx);
            }
            catch (HttpListenerException)
            {
                break;
            }
            catch (ObjectDisposedException)
            {
                break;
            }
        }
    }

    private async Task HandleRequestAsync(HttpListenerContext ctx)
    {
        try
        {
            string rawPath = ctx.Request.Url?.AbsolutePath ?? "/";

            // Serve bundled Child Launcher UI at http://127.0.0.1:<port>/app/
            if (ctx.Request.HttpMethod == "GET" &&
                (string.Equals(rawPath, StaticLauncherAssetServer.AppRoutePrefix, StringComparison.OrdinalIgnoreCase) ||
                 rawPath.StartsWith(StaticLauncherAssetServer.AppRoutePrefix + "/", StringComparison.OrdinalIgnoreCase)))
            {
                string uiToken = GetOrCreateUiBootstrapToken();
                var asset = StaticLauncherAssetServer.Resolve(_staticRootDir, rawPath, uiToken);
                ctx.Response.StatusCode = asset.StatusCode;
                ctx.Response.ContentType = asset.ContentType;
                ctx.Response.ContentLength64 = asset.Body.Length;
                await ctx.Response.OutputStream.WriteAsync(asset.Body).ConfigureAwait(false);
                return;
            }

            string? authHeader = ctx.Request.Headers["Authorization"];
            string? token = authHeader is not null && authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)
                ? authHeader["Bearer ".Length..].Trim()
                : null;

            if (!TryValidateToken(token, out string sid))
            {
                ctx.Response.StatusCode = (int)HttpStatusCode.Unauthorized;
                await WriteJsonAsync(ctx.Response, new { error = "UNAUTHORIZED" }).ConfigureAwait(false);
                return;
            }

            var routing = _sidRouter.Route(sid);

            if (rawPath == "/v1/status" && ctx.Request.HttpMethod == "GET")
            {
                ctx.Response.StatusCode = (int)HttpStatusCode.OK;
                await WriteJsonAsync(ctx.Response, new
                {
                    sid,
                    role = routing.Role.ToString(),
                    enforced = routing.IsEnforced,
                    state = _lease.CurrentState.ToString(),
                    remainingSec = _lease.RemainingSec,
                    consumedSec = _lease.TotalConsumedSec
                }).ConfigureAwait(false);
                return;
            }

            ctx.Response.StatusCode = (int)HttpStatusCode.NotFound;
            await WriteJsonAsync(ctx.Response, new { error = "NOT_FOUND" }).ConfigureAwait(false);
        }
        finally
        {
            ctx.Response.Close();
        }
    }

    private string GetOrCreateUiBootstrapToken()
    {
        lock (_tokenLock)
        {
            if (string.IsNullOrWhiteSpace(_uiBootstrapToken))
            {
                _uiBootstrapToken = Es256Verifier.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
                _sidTokens["local-ui"] = _uiBootstrapToken;
            }

            return _uiBootstrapToken;
        }
    }

    private static async Task WriteJsonAsync(HttpListenerResponse response, object payload)
    {
        byte[] bytes = JsonSerializer.SerializeToUtf8Bytes(payload);
        response.ContentType = "application/json; charset=utf-8";
        response.ContentLength64 = bytes.Length;
        await response.OutputStream.WriteAsync(bytes).ConfigureAwait(false);
    }

    public void Dispose()
    {
        _listener.Close();
    }
}
