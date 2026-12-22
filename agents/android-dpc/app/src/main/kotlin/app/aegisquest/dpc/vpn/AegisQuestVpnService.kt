package app.aegisquest.dpc.vpn

import android.content.Intent
import android.net.VpnService
import android.os.ParcelFileDescriptor
import android.util.Log
import java.io.FileInputStream
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Always-on local VPN service inspecting DNS queries, TLS ClientHello plaintext SNI,
 * QUIC (UDP/443), and DoH/DoT bypass attempts using DnsSniPacketInspector.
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
            .addDnsServer("1.1.1.1")
            .setMtu(1500)
            .setBlocking(true)

        val pfd = runCatching { builder.establish() }.getOrNull()
        if (pfd == null) {
            Log.w(TAG, "VPN interface could not be established (consent or sandbox limitation)")
            running.set(false)
            return
        }
        vpnInterface = pfd

        workerThread = Thread({
            val input = FileInputStream(pfd.fileDescriptor)
            val buffer = ByteArray(32767)
            try {
                while (running.get() && !Thread.currentThread().isInterrupted) {
                    val length = input.read(buffer)
                    if (length <= 0) continue
                    val result = DnsSniPacketInspector.inspectIpv4Packet(buffer, length, activePolicy)
                    if (result.blocked) {
                        Log.d(TAG, "Blocked packet: reason=${result.reason}, service=${result.matchedService}")
                    }
                }
            } catch (e: Exception) {
                if (running.get()) {
                    Log.w(TAG, "VPN inspection loop stopped: ${e.message}")
                }
            } finally {
                runCatching { input.close() }
            }
        }, "aegisquest-vpn-inspector").apply {
            isDaemon = true
            start()
        }
    }

    private fun stopVpn() {
        running.set(false)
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
    }
}
