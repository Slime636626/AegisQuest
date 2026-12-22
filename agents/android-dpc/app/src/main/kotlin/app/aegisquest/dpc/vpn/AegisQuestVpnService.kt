package app.aegisquest.dpc.vpn

import android.content.Intent
import android.net.VpnService
import android.os.ParcelFileDescriptor
import android.util.Log
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong

/**
 * Always-on local VPN service inspecting DNS queries, TLS ClientHello plaintext SNI,
 * QUIC (UDP/443), and DoH/DoT bypass attempts using DnsSniPacketInspector.
 *
 * - Writes valid IPv4+UDP NXDOMAIN responses back to TUN for blocked DNS queries
 * - Drops QUIC (UDP/443) and DoT (TCP/UDP 853)
 * - Forwards allowed UDP/53 queries through a protect()ed DatagramSocket to upstream DNS
 *   and writes valid IPv4+UDP replies back to TUN.
 */
class AegisQuestVpnService : VpnService() {

    @Volatile
    private var vpnInterface: ParcelFileDescriptor? = null
    private var workerThread: Thread? = null
    private val running = AtomicBoolean(false)

    @Volatile
    var activePolicy: DomainFilterPolicy = DomainFilterPolicy(
        browserMode = BrowserFilterMode.BLOCKLIST_PLUS_SERVICES,
        blockDoh = true,
        blockQuic = true,
    )

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopVpn()
                stopSelf()
                return START_NOT_STICKY
            }
            else -> startVpn()
        }
        return START_STICKY
    }

    private fun startVpn() {
        if (running.getAndSet(true)) return
        val builder = Builder()
            .setSession("AegisQuest Shield")
            .addAddress(VPN_ADDRESS, 32)
            .addRoute("0.0.0.0", 0)
            .addDnsServer(UPSTREAM_DNS_IP)
            .setMtu(1500)
            .setBlocking(true)

        val pfd = runCatching { builder.establish() }.getOrNull()
        if (pfd == null) {
            Log.w(TAG, "VPN interface could not be established (consent or sandbox limitation)")
            running.set(false)
            isVpnActive.set(false)
            return
        }
        vpnInterface = pfd
        isVpnActive.set(true)

        workerThread = Thread({
            val input = FileInputStream(pfd.fileDescriptor)
            val output = FileOutputStream(pfd.fileDescriptor)
            val buffer = ByteArray(32767)
            val dnsBuffer = ByteArray(4096)
            val upstreamAddr = runCatching { InetAddress.getByName(UPSTREAM_DNS_IP) }.getOrNull()
            try {
                while (running.get() && !Thread.currentThread().isInterrupted) {
                    val length = input.read(buffer)
                    if (length <= 0) continue

                    val version = (buffer[0].toInt() shr 4) and 0x0F
                    if (version != 4 || length < 20) continue
                    val ihl = (buffer[0].toInt() and 0x0F) * 4
                    if (length < ihl + 8) continue

                    val protocol = buffer[9].toInt() and 0xFF
                    val dstPort = ((buffer[ihl + 2].toInt() and 0xFF) shl 8) or (buffer[ihl + 3].toInt() and 0xFF)

                    val result = DnsSniPacketInspector.inspectIpv4Packet(buffer, length, activePolicy)
                    if (result.blocked) {
                        blockedCount.incrementAndGet()
                        Log.d(TAG, "Blocked packet: reason=${result.reason}, service=${result.matchedService}")
                        if (protocol == DnsSniPacketInspector.PROTOCOL_UDP && dstPort == DnsSniPacketInspector.PORT_DNS) {
                            val nxdomain = DnsSniPacketInspector.buildDnsNxdomainResponse(buffer, length)
                            if (nxdomain != null) {
                                runCatching {
                                    output.write(nxdomain)
                                    output.flush()
                                }
                            }
                        }
                        continue
                    }

                    // Forward allowed UDP/53 DNS queries through a protect()ed socket
                    if (protocol == DnsSniPacketInspector.PROTOCOL_UDP &&
                        dstPort == DnsSniPacketInspector.PORT_DNS &&
                        upstreamAddr != null
                    ) {
                        val dnsOffset = ihl + 8
                        val dnsLen = length - dnsOffset
                        if (dnsLen >= 12) {
                            forwardDnsQuery(buffer, ihl, dnsOffset, dnsLen, upstreamAddr, dnsBuffer, output)
                        }
                    }
                }
            } catch (e: Exception) {
                if (running.get()) {
                    Log.w(TAG, "VPN inspection loop stopped: ${e.message}")
                }
            } finally {
                isVpnActive.set(false)
                runCatching { input.close() }
                runCatching { output.close() }
            }
        }, "aegisquest-vpn-inspector").apply {
            isDaemon = true
            start()
        }
    }

    private fun forwardDnsQuery(
        requestPacket: ByteArray,
        ihl: Int,
        dnsOffset: Int,
        dnsLen: Int,
        upstreamAddr: InetAddress,
        replyBuffer: ByteArray,
        tunOutput: FileOutputStream,
    ) {
        var socket: DatagramSocket? = null
        try {
            socket = DatagramSocket()
            if (!protect(socket)) {
                Log.w(TAG, "Failed to protect upstream DNS socket")
                return
            }
            socket.soTimeout = DNS_TIMEOUT_MS
            val queryPacket = DatagramPacket(requestPacket, dnsOffset, dnsLen, upstreamAddr, DnsSniPacketInspector.PORT_DNS)
            socket.send(queryPacket)

            val responsePacket = DatagramPacket(replyBuffer, replyBuffer.size)
            socket.receive(responsePacket)

            val replyIpv4 = DnsSniPacketInspector.wrapUdpReplyIpv4(
                requestPacket = requestPacket,
                requestIhl = ihl,
                payload = replyBuffer,
                payloadLength = responsePacket.length,
            )
            if (replyIpv4 != null) {
                tunOutput.write(replyIpv4)
                tunOutput.flush()
                forwardedDnsCount.incrementAndGet()
            }
        } catch (e: Exception) {
            Log.d(TAG, "Upstream DNS forward failed: ${e.message}")
        } finally {
            runCatching { socket?.close() }
        }
    }

    private fun stopVpn() {
        running.set(false)
        isVpnActive.set(false)
        workerThread?.interrupt()
        workerThread = null
        runCatching { vpnInterface?.close() }
        vpnInterface = null
    }

    override fun onDestroy() {
        stopVpn()
        super.onDestroy()
    }

    override fun onRevoke() {
        stopVpn()
        super.onRevoke()
    }

    companion object {
        const val TAG = "AegisQuestVPN"
        const val ACTION_START = "app.aegisquest.dpc.vpn.ACTION_START"
        const val ACTION_STOP = "app.aegisquest.dpc.vpn.ACTION_STOP"
        private const val VPN_ADDRESS = "10.88.0.2"
        const val UPSTREAM_DNS_IP = "8.8.8.8"
        private const val DNS_TIMEOUT_MS = 3_000

        val isVpnActive = AtomicBoolean(false)
        val blockedCount = AtomicLong(0L)
        val forwardedDnsCount = AtomicLong(0L)
    }
}
