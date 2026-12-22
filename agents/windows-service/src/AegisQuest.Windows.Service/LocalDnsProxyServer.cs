using System.Net;
using System.Net.Sockets;
using AegisQuest.Windows.Core;

namespace AegisQuest.Windows.Service;

/// <summary>
/// Loopback UDP DNS proxy (<c>127.0.0.1:53</c> by default) that applies <see cref="DnsSniFilterEngine"/> rules,
/// returns NXDOMAIN for blocked domains/services/DoH endpoints, and forwards allowed queries upstream.
/// </summary>
public sealed class LocalDnsProxyServer : IDisposable
{
    private readonly DnsSniFilterEngine _filterEngine;
    private readonly Func<FilterPolicy> _policyProvider;
    private readonly IPEndPoint _listenEndpoint;
    private readonly IPEndPoint _upstreamEndpoint;
    private UdpClient? _udpClient;

    public LocalDnsProxyServer(
        DnsSniFilterEngine filterEngine,
        Func<FilterPolicy> policyProvider,
        IPEndPoint? listenEndpoint = null,
        IPEndPoint? upstreamEndpoint = null)
    {
        _filterEngine = filterEngine ?? throw new ArgumentNullException(nameof(filterEngine));
        _policyProvider = policyProvider ?? throw new ArgumentNullException(nameof(policyProvider));
        _listenEndpoint = listenEndpoint ?? new IPEndPoint(IPAddress.Loopback, 5353);
        _upstreamEndpoint = upstreamEndpoint ?? new IPEndPoint(IPAddress.Parse("1.1.1.1"), 53);
    }

    /// <summary>
    /// Starts processing UDP DNS requests until <paramref name="cancellationToken"/> is triggered.
    /// </summary>
    public async Task StartAsync(CancellationToken cancellationToken)
    {
        try
        {
            _udpClient = new UdpClient(_listenEndpoint);
        }
        catch (SocketException)
        {
            return;
        }

        while (!cancellationToken.IsCancellationRequested)
        {
            try
            {
                var received = await _udpClient.ReceiveAsync(cancellationToken).ConfigureAwait(false);
                _ = HandleQueryAsync(received.Buffer, received.RemoteEndPoint, cancellationToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
            catch (ObjectDisposedException)
            {
                break;
            }
            catch (SocketException)
            {
                // Transient socket error; continue serving.
            }
        }
    }

    private async Task HandleQueryAsync(byte[] queryPacket, IPEndPoint clientEndpoint, CancellationToken cancellationToken)
    {
        if (_udpClient is null)
        {
            return;
        }

        if (DnsSniFilterEngine.TryExtractDnsQueryDomain(queryPacket, out string domain))
        {
            var decision = _filterEngine.EvaluateDomain(domain, _policyProvider());
            if (decision.IsBlocked)
            {
                byte[] nxDomain = DnsSniFilterEngine.BuildNxDomainResponse(queryPacket);
                await _udpClient.SendAsync(nxDomain, clientEndpoint, cancellationToken).ConfigureAwait(false);
                return;
            }
        }

        try
        {
            using var upstream = new UdpClient();
            await upstream.SendAsync(queryPacket, _upstreamEndpoint, cancellationToken).ConfigureAwait(false);
            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(3));
            var upstreamResp = await upstream.ReceiveAsync(timeoutCts.Token).ConfigureAwait(false);
            await _udpClient.SendAsync(upstreamResp.Buffer, clientEndpoint, cancellationToken).ConfigureAwait(false);
        }
        catch (Exception ex) when (ex is SocketException or OperationCanceledException or ObjectDisposedException)
        {
            // Upstream timed out or unreachable; drop query gracefully.
        }
    }

    public void Dispose()
    {
        _udpClient?.Dispose();
        _udpClient = null;
    }
}
