package app.aegisquest.dpc.vpn

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.VpnService
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.util.Log
import app.aegisquest.dpc.data.AegisLocalStore
import app.aegisquest.dpc.domain.RoutineEvaluator
import app.aegisquest.dpc.guard.LiveScreenTimeMeter
import app.aegisquest.dpc.guard.LockOverlayActivity
import app.aegisquest.dpc.guard.ScreenTimeMeterEngine
import kotlinx.coroutines.flow.MutableStateFlow
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.util.Calendar
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong

/**
 * True DNS-Intercept Local VPN service:
 * - Intercepts ALL device DNS queries via virtual DNS `10.120.0.1` WITHOUT hijacking
 *   normal TCP/HTTPS traffic (fixes broken internet access!).
 * - Also routes `8.8.8.8` and `1.1.1.1` into TUN so DoH/DoT bypass to public resolvers is dropped
 *   while allowed UDP/53 queries are forwarded through a `protect()`-ed socket pool.
 * - Starts foreground immediately with silent `IMPORTANCE_LOW` notification (API 34+ safe).
 * - Syncs live `DomainFilterPolicy` from `AegisLocalStore` + `RoutineEvaluator`.
 */
class AegisQuestVpnService : VpnService() {

    @Volatile
    private var vpnInterface: ParcelFileDescriptor? = null
    private var workerThread: Thread? = null
    private var dnsExecutor: ExecutorService? = null
    private val running = AtomicBoolean(false)
    private val tunWriteLock = Any()

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        ensureForegroundNotification()
        when (intent?.action) {
            ACTION_STOP -> {
                stopVpn()
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_UPDATE_POLICY -> {
                hydratePolicyFromStore()
                if (!running.get()) {
                    startVpn()
                }
            }
            else -> {
                hydratePolicyFromStore()
                startVpn()
            }
        }
        return START_STICKY
    }

    private fun ensureForegroundNotification() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Ochrana internetu",
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = "Tichá ochrana pred nebezpečnými stránkami"
            setShowBadge(false)
        }
        nm?.createNotificationChannel(channel)

        val notification = Notification.Builder(this, CHANNEL_ID)
            .setContentTitle("AegisQuest")
            .setContentText("Ochrana internetu je aktívna")
            .setSmallIcon(android.R.drawable.ic_lock_lock)
            .setOngoing(true)
            .build()

        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE,
                )
            } else {
                startForeground(NOTIFICATION_ID, notification)
            }
        }.onFailure { e ->
            Log.w(TAG, "startForeground warning: ${e.message}")
        }
    }

    private fun hydratePolicyFromStore() {
        runCatching {
            val state = AegisLocalStore(applicationContext).loadFamilyState()
            val cal = Calendar.getInstance()
            val dayOfWeek = ((cal.get(Calendar.DAY_OF_WEEK) + 5) % 7) + 1 // 1=Mon..7=Sun
            val effective = RoutineEvaluator.evaluate(
                state = state,
                nowHour = cal.get(Calendar.HOUR_OF_DAY),
                nowMinute = cal.get(Calendar.MINUTE),
                dayOfWeek = dayOfWeek,
            )
            updatePolicy(effective.webPolicy)
        }.onFailure { e ->
            Log.w(TAG, "Failed to hydrate VPN policy from store: ${e.message}")
        }
    }

    private fun startVpn() {
        if (running.getAndSet(true)) return

        val builder = Builder()
            .setSession("AegisQuest")
            .addAddress(VPN_ADDRESS, 32)
            .addDnsServer(VPN_DNS_ADDRESS)
            // Intercept virtual DNS + popular public resolver bypass IPs WITHOUT killing normal TCP/HTTPS
            .addRoute(VPN_DNS_ADDRESS, 32)
            .addRoute("8.8.8.8", 32)
            .addRoute("1.1.1.1", 32)
            .setMtu(1500)
            .setBlocking(true)

        runCatching { builder.addDisallowedApplication(packageName) }

        val pfd = runCatching { builder.establish() }.getOrNull()
        if (pfd == null) {
            Log.w(TAG, "VPN interface could not be established (consent or sandbox limitation)")
            running.set(false)
            isVpnActive.set(false)
            vpnActiveFlow.value = false
            return
        }

        vpnInterface = pfd
        isVpnActive.set(true)
        vpnActiveFlow.value = true
        val executor = Executors.newFixedThreadPool(6)
        dnsExecutor = executor

        workerThread = Thread({
            val input = FileInputStream(pfd.fileDescriptor)
            val output = FileOutputStream(pfd.fileDescriptor)
            val buffer = ByteArray(32767)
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

                    val policySnapshot = currentPolicy
                    val result = DnsSniPacketInspector.inspectIpv4Packet(buffer, length, policySnapshot)
                    if (result.blocked) {
                        val totalBlocked = blockedCount.incrementAndGet()
                        blockedCountFlow.value = totalBlocked
                        if (protocol == DnsSniPacketInspector.PROTOCOL_UDP && dstPort == DnsSniPacketInspector.PORT_DNS) {
                            val queriedDomain = DnsSniPacketInspector.parseDnsQueryDomain(buffer, ihl + 8, length - (ihl + 8))
                            if (!queriedDomain.isNullOrBlank()) {
                                lastBlockedDomainFlow.value = queriedDomain
                                // Launch branded WEB_BLOCKED overlay if actively browsing (skipping DoH noise)
                                if (result.matchedService != "doh") {
                                    maybeLaunchWebBlockedOverlay(queriedDomain, result.matchedService)
                                }
                            }
                            val nxdomain = DnsSniPacketInspector.buildDnsNxdomainResponse(buffer, length)
                            if (nxdomain != null) {
                                synchronized(tunWriteLock) {
                                    runCatching {
                                        output.write(nxdomain)
                                        output.flush()
                                    }
                                }
                            }
                        }
                        Log.d(TAG, "Blocked packet: reason=${result.reason}, service=${result.matchedService}")
                        continue
                    }

                    // Forward allowed UDP/53 DNS queries asynchronously via a protect()-ed socket
                    if (protocol == DnsSniPacketInspector.PROTOCOL_UDP &&
                        dstPort == DnsSniPacketInspector.PORT_DNS &&
                        upstreamAddr != null
                    ) {
                        val dnsOffset = ihl + 8
                        val dnsLen = length - dnsOffset
                        if (dnsLen >= 12) {
                            val reqCopy = buffer.copyOf(length)
                            executor.execute {
                                forwardDnsQuery(reqCopy, ihl, dnsOffset, dnsLen, upstreamAddr, output)
                            }
                        }
                    }
                }
            } catch (e: Exception) {
                if (running.get()) {
                    Log.w(TAG, "VPN inspection loop stopped: ${e.message}")
                }
            } finally {
                isVpnActive.set(false)
                vpnActiveFlow.value = false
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

            val replyBuffer = ByteArray(4096)
            val responsePacket = DatagramPacket(replyBuffer, replyBuffer.size)
            socket.receive(responsePacket)

            val replyIpv4 = DnsSniPacketInspector.wrapUdpReplyIpv4(
                requestPacket = requestPacket,
                requestIhl = ihl,
                payload = replyBuffer,
                payloadLength = responsePacket.length,
            )
            if (replyIpv4 != null) {
                synchronized(tunWriteLock) {
                    tunOutput.write(replyIpv4)
                    tunOutput.flush()
                }
                forwardedDnsCount.incrementAndGet()
            }
        } catch (e: Exception) {
            Log.d(TAG, "Upstream DNS forward failed: ${e.message}")
        } finally {
            runCatching { socket?.close() }
        }
    }

    private fun maybeLaunchWebBlockedOverlay(domain: String, matchedService: String?) {
        val fgPkg = LiveScreenTimeMeter.currentForegroundPackageFlow.value
        if (fgPkg.isEmpty() || !ScreenTimeMeterEngine.isBrowserPackage(fgPkg)) return
        val now = SystemClock.elapsedRealtime()
        val last = lastOverlayByDomain[domain] ?: 0L
        if (now - last < 3_500L) return
        lastOverlayByDomain[domain] = now

        val intent = Intent(this, LockOverlayActivity::class.java).apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP or
                    Intent.FLAG_ACTIVITY_REORDER_TO_FRONT,
            )
            putExtra(LockOverlayActivity.EXTRA_CATEGORY, "WEB_BLOCKED")
            putExtra(LockOverlayActivity.EXTRA_TARGET_DOMAIN, domain)
            putExtra(LockOverlayActivity.EXTRA_MATCHED_SERVICE, matchedService.orEmpty())
            putExtra(LockOverlayActivity.EXTRA_TARGET_PACKAGE, fgPkg)
            putExtra(LockOverlayActivity.EXTRA_REASON, "Táto stránka je chránená rodičom.")
        }
        Handler(Looper.getMainLooper()).post {
            runCatching { startActivity(intent) }
                .onFailure { Log.w(TAG, "Failed to launch WEB_BLOCKED overlay", it) }
        }
    }

    private fun stopVpn() {
        running.set(false)
        isVpnActive.set(false)
        vpnActiveFlow.value = false
        workerThread?.interrupt()
        workerThread = null
        dnsExecutor?.shutdownNow()
        dnsExecutor = null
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
        const val ACTION_UPDATE_POLICY = "app.aegisquest.dpc.vpn.ACTION_UPDATE_POLICY"
        const val ACTION_STOP = "app.aegisquest.dpc.vpn.ACTION_STOP"

        private const val CHANNEL_ID = "aegisquest_web_shield"
        private const val NOTIFICATION_ID = 4102

        private const val VPN_ADDRESS = "10.120.0.2"
        private const val VPN_DNS_ADDRESS = "10.120.0.1"
        const val UPSTREAM_DNS_IP = "8.8.8.8"
        private const val DNS_TIMEOUT_MS = 3_000

        val isVpnActive = AtomicBoolean(false)
        val blockedCount = AtomicLong(0L)
        val forwardedDnsCount = AtomicLong(0L)

        val vpnActiveFlow = MutableStateFlow(false)
        val blockedCountFlow = MutableStateFlow(0L)
        val lastBlockedDomainFlow = MutableStateFlow<String?>(null)
        private val lastOverlayByDomain = java.util.concurrent.ConcurrentHashMap<String, Long>()

        @Volatile
        var currentPolicy: DomainFilterPolicy = DomainFilterPolicy(
            browserMode = BrowserFilterMode.ALLOW_ALL,
            blockDoh = true,
            blockQuic = true,
        )

        fun updatePolicy(policy: DomainFilterPolicy) {
            currentPolicy = policy
            Log.i(
                TAG,
                "Updated VPN policy: mode=${policy.browserMode}, services=${policy.blockedServices.size}, domains=${policy.blockedDomains.size}",
            )
        }
    }
}
