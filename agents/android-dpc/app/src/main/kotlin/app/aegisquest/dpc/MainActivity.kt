package app.aegisquest.dpc

import android.annotation.SuppressLint
import android.app.admin.DevicePolicyManager
import android.content.Intent
import android.net.VpnService
import android.os.Bundle
import android.provider.Settings
import android.util.Log
import android.webkit.ConsoleMessage
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import app.aegisquest.dpc.bridge.AndroidWebViewBridge
import app.aegisquest.dpc.bridge.LocalAssetWebViewClient
import app.aegisquest.dpc.crypto.Es256Verifier
import app.aegisquest.dpc.dpc.AegisQuestDeviceAdminReceiver
import app.aegisquest.dpc.dpc.DpcPolicyEnforcer
import app.aegisquest.dpc.engine.AndroidSystemClockSource
import app.aegisquest.dpc.engine.MonotonicLeaseStore
import app.aegisquest.dpc.engine.SharedPrefsLedgerPersistence
import app.aegisquest.dpc.guard.AegisQuestAccessibilityService
import app.aegisquest.dpc.guard.ProtectionTier
import app.aegisquest.dpc.guard.UsageStatsTracker
import app.aegisquest.dpc.sync.BackendSyncClient
import app.aegisquest.dpc.sync.SyncConfig
import app.aegisquest.dpc.sync.SyncStateStore
import app.aegisquest.dpc.sync.SyncStatus
import app.aegisquest.dpc.ui.theme.AegisQuestTheme
import app.aegisquest.dpc.ui.theme.NordicBorder
import app.aegisquest.dpc.ui.theme.NordicCarbon
import app.aegisquest.dpc.ui.theme.NordicCream
import app.aegisquest.dpc.ui.theme.NordicGold
import app.aegisquest.dpc.ui.theme.NordicMuted
import app.aegisquest.dpc.ui.theme.NordicSuccess
import app.aegisquest.dpc.ui.theme.NordicSurface
import app.aegisquest.dpc.vpn.AegisQuestVpnService
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * All-in-One AegisQuest Android Activity:
 * - Default view: fullscreen embedded Child Launcher (`file:///android_asset/child-launcher/index.html`)
 *   with native `window.AegisQuestAndroid` bridge and Nordic Carbon background (zero white flash).
 * - Wizard view (opened via `window.AegisQuestAndroid.openEnrollmentWizard()` from the shield button):
 *   2-tab Setup & Higher Enforcement Enrollment Wizard (Standard Guard / Fortress Mode Upgrade).
 */
class MainActivity : ComponentActivity() {

    private var showWizardState = mutableStateOf(false)

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (intent?.getBooleanExtra(EXTRA_OPEN_WIZARD, false) == true) {
            showWizardState.value = true
        }
        val enforcer = DpcPolicyEnforcer(this)
        val dpm = getSystemService(DevicePolicyManager::class.java)
        val adminComponent = AegisQuestDeviceAdminReceiver.getComponentName(this)
        val leaseStore = MonotonicLeaseStore(
            clock = AndroidSystemClockSource(),
            persistence = SharedPrefsLedgerPersistence(this),
        )
        val syncStore = SyncStateStore(this)

        val tierProvider: () -> ProtectionTier = {
            val isDeviceOwner = enforcer.isDeviceOwner()
            val isDeviceAdmin = runCatching { dpm.isAdminActive(adminComponent) }.getOrDefault(false)
            val accessibilityEnabled = AegisQuestAccessibilityService.isServiceConnected.get()
            when {
                isDeviceOwner -> ProtectionTier.FORTRESS_DEVICE_OWNER
                isDeviceAdmin && accessibilityEnabled -> ProtectionTier.STANDARD_GUARD
                else -> ProtectionTier.SETUP_INCOMPLETE
            }
        }

        val bridge = AndroidWebViewBridge(
            context = this,
            enforcer = enforcer,
            leaseStore = leaseStore,
            tierProvider = tierProvider,
            backendUrlProvider = {
                syncStore.loadConfig().backendUrl.ifBlank { SyncConfig.DEFAULT_BACKEND_URL }
            },
            onOpenEnrollmentWizard = {
                runOnUiThread { showWizardState.value = true }
            },
        )

        val state = leaseStore.currentState()
        val clockOk = leaseStore.checkClockDrift()
        val initialSync = syncStore.loadStatus()
        val initialConfig = syncStore.loadConfig()

        setContent {
            AegisQuestTheme {
                val showWizard by showWizardState
                val scope = rememberCoroutineScope()
                var challengeNonce by remember { mutableStateOf<String?>(null) }
                var syncInProgress by remember { mutableStateOf(false) }
                var syncLabel by remember { mutableStateOf(initialSync.lastResult) }
                var syncError by remember { mutableStateOf(initialSync.lastError) }
                var policyVersion by remember { mutableLongStateOf(state.policyVersion) }
                var remainingPoolSec by remember { mutableLongStateOf(initialSync.remainingPoolSec) }
                val activeQuestCount by remember { mutableIntStateOf(initialSync.activeQuestCount) }

                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(NordicCarbon)
                        .statusBarsPadding()
                        .navigationBarsPadding(),
                ) {
                    if (!showWizard) {
                        AndroidView(
                            modifier = Modifier.fillMaxSize(),
                            factory = { ctx ->
                                WebView(ctx).apply {
                                    setBackgroundColor(0xFF141413.toInt())
                                    settings.javaScriptEnabled = true
                                    settings.domStorageEnabled = true
                                    settings.allowFileAccess = true
                                    settings.mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                                    settings.mediaPlaybackRequiresUserGesture = false
                                    webViewClient = LocalAssetWebViewClient(ctx.assets)
                                    webChromeClient = object : WebChromeClient() {
                                        override fun onConsoleMessage(msg: ConsoleMessage): Boolean {
                                            val line = "[${msg.sourceId()}:${msg.lineNumber()}] ${msg.message()}"
                                            if (msg.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                                                Log.e(LocalAssetWebViewClient.TAG, line)
                                            } else {
                                                Log.i(LocalAssetWebViewClient.TAG, line)
                                            }
                                            return true
                                        }
                                    }
                                    addJavascriptInterface(bridge, "AegisQuestAndroid")
                                    loadUrl(CHILD_LAUNCHER_ASSET_URL)
                                }
                            },
                        )
                    } else {
                    val isDeviceOwner = enforcer.isDeviceOwner()
                    val isDeviceAdmin = runCatching { dpm.isAdminActive(adminComponent) }.getOrDefault(false)
                    val accessibilityEnabled = AegisQuestAccessibilityService.isServiceConnected.get()
                    val usageAccessEnabled = UsageStatsTracker.hasUsageAccess(this@MainActivity)
                    val vpnActive = AegisQuestVpnService.isVpnActive.get()

                    EnrollmentWizardScreen(
                        activeTier = tierProvider(),
                        isDeviceOwner = isDeviceOwner,
                        isDeviceAdmin = isDeviceAdmin,
                        accessibilityEnabled = accessibilityEnabled,
                        usageAccessEnabled = usageAccessEnabled,
                        activeRestrictionCount = enforcer.activeRestrictionCount(),
                        isEnrolled = state.enrolled,
                        deviceId = state.deviceId.ifBlank { "unregistered" },
                        policyVersion = policyVersion,
                        clockIntegrityOk = clockOk,
                        tamperCount = state.tamperEvents.size,
                        vpnActive = vpnActive,
                        vpnBlockedCount = AegisQuestVpnService.blockedCount.get(),
                        vpnForwardedCount = AegisQuestVpnService.forwardedDnsCount.get(),
                        backendUrl = initialConfig.backendUrl.ifBlank { SyncConfig.DEFAULT_BACKEND_URL },
                        syncStatus = syncLabel,
                        syncError = syncError,
                        syncInProgress = syncInProgress,
                        remainingPoolSec = remainingPoolSec,
                        activeQuestCount = activeQuestCount,
                        challengeNonce = challengeNonce,
                        onBackToLauncher = { showWizardState.value = false },
                        onEnableDeviceAdmin = {
                            val intent = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
                                putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, adminComponent)
                                putExtra(
                                    DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                                    "Prevents uninstallation and enables AegisQuest Standard Guard.",
                                )
                            }
                            runCatching { startActivity(intent) }
                        },
                        onOpenAccessibility = {
                            runCatching { startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }
                        },
                        onOpenUsageAccess = {
                            runCatching { startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) }
                        },
                        onStartVpn = {
                            val prepare = VpnService.prepare(this@MainActivity)
                            if (prepare != null) {
                                runCatching { startActivity(prepare) }
                            } else {
                                enforcer.ensureVpnStarted()
                            }
                        },
                        onSyncNow = {
                            if (!syncInProgress) {
                                syncInProgress = true
                                syncError = null
                                scope.launch {
                                    val result = withContext(Dispatchers.IO) {
                                        val cfg = syncStore.loadConfig()
                                        val pubKey = cfg.serverPublicKeySpki.takeIf { it.isNotBlank() }?.let {
                                            runCatching { Es256Verifier.loadPublicKeyFromSpkiBase64(it) }.getOrNull()
                                        }
                                        val client = BackendSyncClient(
                                            backendUrl = cfg.backendUrl,
                                            deviceToken = cfg.deviceToken,
                                            deviceId = cfg.deviceId.ifBlank { leaseStore.currentState().deviceId },
                                            serverPublicKey = pubKey,
                                        )
                                        client.syncOfflineLedgerAndTamperEvents(leaseStore)
                                    }
                                    syncInProgress = false
                                    if (result.ok) {
                                        syncLabel = "OK"
                                        policyVersion = result.policyVersion
                                        remainingPoolSec = result.remainingPoolSec
                                        syncStore.saveStatus(
                                            SyncStatus(
                                                lastSyncAtMs = System.currentTimeMillis(),
                                                lastResult = "OK",
                                                lastError = null,
                                                remainingPoolSec = result.remainingPoolSec,
                                                activeQuestCount = activeQuestCount,
                                                policyVersion = result.policyVersion,
                                                backendUrl = initialConfig.backendUrl,
                                            ),
                                        )
                                    } else {
                                        syncLabel = "OFFLINE"
                                        syncError = result.error
                                    }
                                }
                            }
                        },
                        onGenerateNonce = { challengeNonce = leaseStore.issueBreakGlassNonce() },
                    )
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.getBooleanExtra(EXTRA_OPEN_WIZARD, false)) {
            showWizardState.value = true
        }
    }

    companion object {
        const val CHILD_LAUNCHER_ASSET_URL = LocalAssetWebViewClient.ASSET_BASE_URL
        const val EXTRA_OPEN_WIZARD = "open_wizard"
    }
}

@Composable
private fun EnrollmentWizardScreen(
    activeTier: ProtectionTier,
    isDeviceOwner: Boolean,
    isDeviceAdmin: Boolean,
    accessibilityEnabled: Boolean,
    usageAccessEnabled: Boolean,
    activeRestrictionCount: Int,
    isEnrolled: Boolean,
    deviceId: String,
    policyVersion: Long,
    clockIntegrityOk: Boolean,
    tamperCount: Int,
    vpnActive: Boolean,
    vpnBlockedCount: Long,
    vpnForwardedCount: Long,
    backendUrl: String,
    syncStatus: String,
    syncError: String?,
    syncInProgress: Boolean,
    remainingPoolSec: Long,
    activeQuestCount: Int,
    challengeNonce: String?,
    onBackToLauncher: () -> Unit,
    onEnableDeviceAdmin: () -> Unit,
    onOpenAccessibility: () -> Unit,
    onOpenUsageAccess: () -> Unit,
    onStartVpn: () -> Unit,
    onSyncNow: () -> Unit,
    onGenerateNonce: () -> Unit,
) {
    val scrollState = rememberScrollState()
    var selectedTab by remember { mutableIntStateOf(0) }

    Surface(
        modifier = Modifier.fillMaxSize(),
        color = NordicCarbon,
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(scrollState)
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text(
                        text = "AEGISQUEST SHIELD",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = NordicGold,
                    )
                    Text(
                        text = activeTier.displayTitle,
                        style = MaterialTheme.typography.bodySmall,
                        color = NordicMuted,
                    )
                }
                OutlinedButton(onClick = onBackToLauncher) {
                    Text("Launcher", color = NordicGold)
                }
            }

            TabRow(
                selectedTabIndex = selectedTab,
                containerColor = NordicSurface,
                contentColor = NordicGold,
            ) {
                Tab(
                    selected = selectedTab == 0,
                    onClick = { selectedTab = 0 },
                    text = { Text("Standard Guard") },
                )
                Tab(
                    selected = selectedTab == 1,
                    onClick = { selectedTab = 1 },
                    text = { Text("Fortress Upgrade") },
                )
            }

            if (selectedTab == 0) {
                SectionCard {
                    Text(
                        text = "Click & Go — Works with Google Account",
                        style = MaterialTheme.typography.titleMedium,
                        color = NordicCream,
                    )
                    ChecklistRow("Device Admin (blocks uninstall)", isDeviceAdmin, onEnableDeviceAdmin)
                    ChecklistRow("Accessibility Guard (anti-tamper)", accessibilityEnabled, onOpenAccessibility)
                    ChecklistRow("Usage Access (app metering)", usageAccessEnabled, onOpenUsageAccess)
                    ChecklistRow("VPN Filter (DNS / DoH / QUIC)", vpnActive, onStartVpn)
                }

                SectionCard {
                    StatusRow("Active Restrictions", "$activeRestrictionCount rules", activeRestrictionCount > 0)
                    StatusRow("DNS Blocked / Fwd", "$vpnBlockedCount / $vpnForwardedCount", true)
                    StatusRow("Clock Integrity", if (clockIntegrityOk) "VERIFIED" else "DRIFT ALERT", clockIntegrityOk)
                    StatusRow("Tamper Alerts", tamperCount.toString(), tamperCount == 0)
                }
            } else {
                SectionCard {
                    Text(
                        text = "Fortress Mode Upgrade (Device Owner)",
                        style = MaterialTheme.typography.titleMedium,
                        color = NordicGold,
                    )
                    StatusRow("Device Owner Status", if (isDeviceOwner) "ACTIVE" else "NOT ACTIVE", isDeviceOwner)
                    Spacer(modifier = Modifier.height(2.dp))
                    Text(
                        text = "1. Temporarily sign out Google accounts in Settings.\n" +
                            "2. Activate Fortress Device Owner via QR provisioning or ADB:\n" +
                            "   adb shell dpm set-device-owner app.aegisquest.dpc/.dpc.AegisQuestDeviceAdminReceiver\n" +
                            "3. Sign the child's Google account right back in — everything works normally!\n" +
                            "4. Verify locks (uninstall block, Safe Mode, Factory Reset, Private DNS).",
                        style = MaterialTheme.typography.bodySmall,
                        color = NordicCream,
                    )
                }
            }

            SectionCard {
                Text(
                    text = "Live Sync & Quests",
                    style = MaterialTheme.typography.titleMedium,
                    color = NordicCream,
                )
                StatusRow("Enrollment", if (isEnrolled) "ENROLLED" else "PENDING", isEnrolled)
                StatusRow("Device ID", deviceId, true)
                StatusRow("Policy Version", "v$policyVersion", true)
                StatusRow("Time Remaining", formatRemaining(remainingPoolSec), remainingPoolSec > 0L)
                StatusRow("Active Quests", activeQuestCount.toString(), true)
                StatusRow("Backend Sync", if (syncInProgress) "SYNCING..." else syncStatus, syncStatus == "OK")
                Text(
                    text = backendUrl,
                    style = MaterialTheme.typography.bodySmall,
                    fontFamily = FontFamily.Monospace,
                    color = NordicMuted,
                )
                if (!syncError.isNullOrBlank()) {
                    Text(
                        text = syncError,
                        style = MaterialTheme.typography.bodySmall,
                        color = NordicGold,
                    )
                }
                Button(
                    onClick = onSyncNow,
                    enabled = !syncInProgress,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = NordicGold,
                        contentColor = NordicCarbon,
                    ),
                ) {
                    Text(
                        text = if (syncInProgress) "Syncing..." else "Sync Now ($backendUrl)",
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }

            SectionCard {
                Text(
                    text = "Break-Glass Unenroll Challenge",
                    style = MaterialTheme.typography.titleMedium,
                    color = NordicCream,
                )
                if (challengeNonce != null) {
                    Text(
                        text = "$deviceId||$challengeNonce||UNENROLL",
                        style = MaterialTheme.typography.bodySmall,
                        fontFamily = FontFamily.Monospace,
                        color = NordicGold,
                    )
                }
                Button(
                    onClick = onGenerateNonce,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = NordicGold,
                        contentColor = NordicCarbon,
                    ),
                ) {
                    Text("Issue Challenge Nonce", fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

@Composable
private fun ChecklistRow(label: String, enabled: Boolean, onAction: () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodySmall,
            color = NordicCream,
            modifier = Modifier.weight(1f),
        )
        if (enabled) {
            Text(
                text = "ON",
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.Bold,
                color = NordicSuccess,
            )
        } else {
            OutlinedButton(onClick = onAction) {
                Text("Enable", color = NordicGold)
            }
        }
    }
}

@Composable
private fun SectionCard(content: @Composable () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(NordicSurface, RoundedCornerShape(12.dp))
            .border(1.dp, NordicBorder, RoundedCornerShape(12.dp))
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        content()
    }
}

@Composable
private fun StatusRow(label: String, value: String, healthy: Boolean) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(text = label, style = MaterialTheme.typography.bodyMedium, color = NordicMuted)
        Text(
            text = value,
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = FontWeight.SemiBold,
            color = if (healthy) NordicSuccess else NordicGold,
        )
    }
}

private fun formatRemaining(seconds: Long): String {
    if (seconds <= 0L) return "0m"
    val mins = seconds / 60L
    val hours = mins / 60L
    val remMins = mins % 60L
    return if (hours > 0L) "${hours}h ${remMins}m" else "${remMins}m"
}
