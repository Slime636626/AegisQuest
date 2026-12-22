package app.aegisquest.dpc

import android.app.admin.DevicePolicyManager
import android.content.Intent
import android.net.VpnService
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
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

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val enforcer = DpcPolicyEnforcer(this)
        val dpm = getSystemService(DevicePolicyManager::class.java)
        val adminComponent = AegisQuestDeviceAdminReceiver.getComponentName(this)
        val leaseStore = MonotonicLeaseStore(
            clock = AndroidSystemClockSource(),
            persistence = SharedPrefsLedgerPersistence(this),
        )
        val syncStore = SyncStateStore(this)
        val isDeviceOwner = enforcer.isDeviceOwner()
        val isDeviceAdmin = runCatching { dpm.isAdminActive(adminComponent) }.getOrDefault(false)
        val accessibilityEnabled = AegisQuestAccessibilityService.isServiceConnected.get()
        val usageAccessEnabled = UsageStatsTracker.hasUsageAccess(this)
        val activeTier = when {
            isDeviceOwner -> ProtectionTier.FORTRESS_DEVICE_OWNER
            isDeviceAdmin && accessibilityEnabled -> ProtectionTier.STANDARD_GUARD
            else -> ProtectionTier.SETUP_INCOMPLETE
        }
        val activeRestrictions = enforcer.activeRestrictionCount()
        val state = leaseStore.currentState()
        val clockOk = leaseStore.checkClockDrift()
        val initialSync = syncStore.loadStatus()
        val initialConfig = syncStore.loadConfig()

        setContent {
            AegisQuestTheme {
                val scope = rememberCoroutineScope()
                var challengeNonce by remember { mutableStateOf<String?>(null) }
                var syncInProgress by remember { mutableStateOf(false) }
                var syncLabel by remember { mutableStateOf(initialSync.lastResult) }
                var syncError by remember { mutableStateOf(initialSync.lastError) }
                var policyVersion by remember { mutableLongStateOf(state.policyVersion) }
                var remainingPoolSec by remember { mutableLongStateOf(initialSync.remainingPoolSec) }
                var activeQuestCount by remember { mutableIntStateOf(initialSync.activeQuestCount) }
                val vpnActive = AegisQuestVpnService.isVpnActive.get()
                val vpnBlocked = AegisQuestVpnService.blockedCount.get()
                val vpnForwarded = AegisQuestVpnService.forwardedDnsCount.get()

                DpcStatusScreen(
                    activeTier = activeTier,
                    isDeviceOwner = isDeviceOwner,
                    isDeviceAdmin = isDeviceAdmin,
                    accessibilityEnabled = accessibilityEnabled,
                    usageAccessEnabled = usageAccessEnabled,
                    activeRestrictionCount = activeRestrictions,
                    isEnrolled = state.enrolled,
                    deviceId = state.deviceId.ifBlank { "unregistered" },
                    policyVersion = policyVersion,
                    clockIntegrityOk = clockOk,
                    tamperCount = state.tamperEvents.size,
                    vpnActive = vpnActive,
                    vpnBlockedCount = vpnBlocked,
                    vpnForwardedCount = vpnForwarded,
                    backendUrl = initialConfig.backendUrl.ifBlank { SyncConfig.DEFAULT_BACKEND_URL },
                    syncStatus = syncLabel,
                    syncError = syncError,
                    syncInProgress = syncInProgress,
                    remainingPoolSec = remainingPoolSec,
                    activeQuestCount = activeQuestCount,
                    challengeNonce = challengeNonce,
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

@Composable
private fun DpcStatusScreen(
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
    onEnableDeviceAdmin: () -> Unit,
    onOpenAccessibility: () -> Unit,
    onOpenUsageAccess: () -> Unit,
    onStartVpn: () -> Unit,
    onSyncNow: () -> Unit,
    onGenerateNonce: () -> Unit,
) {
    val scrollState = rememberScrollState()
    Surface(
        modifier = Modifier.fillMaxSize(),
        color = NordicCarbon,
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(scrollState)
                .padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Text(
                text = "AEGISQUEST DPC",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold,
                color = NordicGold,
            )
            Text(
                text = "Shield for Parents, Adventure for Kids",
                style = MaterialTheme.typography.bodyMedium,
                color = NordicMuted,
            )

            // Active Tier Badge
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(NordicSurface, RoundedCornerShape(12.dp))
                    .border(
                        1.dp,
                        if (activeTier == ProtectionTier.SETUP_INCOMPLETE) NordicBorder else NordicGold,
                        RoundedCornerShape(12.dp),
                    )
                    .padding(14.dp),
            ) {
                Text(
                    text = "ACTIVE PROTECTION TIER",
                    style = MaterialTheme.typography.labelSmall,
                    color = NordicMuted,
                )
                Text(
                    text = activeTier.displayTitle,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = if (activeTier == ProtectionTier.SETUP_INCOMPLETE) NordicCream else NordicGold,
                )
            }

            Spacer(modifier = Modifier.height(2.dp))

            // 1-Tap Standard Guard Setup Checklist
            SectionCard {
                Text(
                    text = "1-Tap Setup Checklist",
                    style = MaterialTheme.typography.titleMedium,
                    color = NordicCream,
                )
                ChecklistRow("Device Admin (blocks uninstall)", isDeviceAdmin, onEnableDeviceAdmin)
                ChecklistRow("Accessibility Guard (anti-tamper)", accessibilityEnabled, onOpenAccessibility)
                ChecklistRow("Usage Access (app metering)", usageAccessEnabled, onOpenUsageAccess)
                ChecklistRow("VPN Filter (DNS / DoH / QUIC)", vpnActive, onStartVpn)
            }

            // Status summary
            SectionCard {
                StatusRow("Fortress Device Owner", if (isDeviceOwner) "ACTIVE" else "OPTIONAL", isDeviceOwner)
                StatusRow("Active Restrictions", "$activeRestrictionCount rules", activeRestrictionCount > 0)
                StatusRow("DNS Blocked / Fwd", "$vpnBlockedCount / $vpnForwardedCount", true)
                StatusRow("Clock Integrity", if (clockIntegrityOk) "VERIFIED" else "DRIFT ALERT", clockIntegrityOk)
                StatusRow("Tamper Alerts", tamperCount.toString(), tamperCount == 0)
            }

            // 2-Minute Fortress Upgrade Guide
            SectionCard {
                Text(
                    text = "Fortress Mode Upgrade (2 min, optional)",
                    style = MaterialTheme.typography.titleMedium,
                    color = NordicGold,
                )
                Text(
                    text = "1. Temporarily remove Google accounts from Settings.\n" +
                        "2. Activate Fortress Device Owner (QR or ADB).\n" +
                        "3. Sign the child's Google account right back in — everything works normally with full Safe Mode & Factory Reset protection!",
                    style = MaterialTheme.typography.bodySmall,
                    color = NordicMuted,
                )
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
                Text(
                    text = "Generate a fresh nonce for ES256 parent-signed unenrollment.",
                    style = MaterialTheme.typography.bodySmall,
                    color = NordicMuted,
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
