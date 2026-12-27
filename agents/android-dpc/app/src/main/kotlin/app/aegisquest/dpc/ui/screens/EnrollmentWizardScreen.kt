package app.aegisquest.dpc.ui.screens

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
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.aegisquest.dpc.guard.ProtectionTier
import app.aegisquest.dpc.ui.theme.NordicBorder
import app.aegisquest.dpc.ui.theme.NordicCarbon
import app.aegisquest.dpc.ui.theme.NordicCream
import app.aegisquest.dpc.ui.theme.NordicGold
import app.aegisquest.dpc.ui.theme.NordicMuted
import app.aegisquest.dpc.ui.theme.NordicSuccess
import app.aegisquest.dpc.ui.theme.NordicSurface

@Composable
fun EnrollmentWizardScreen(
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
    onBack: () -> Unit,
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
                Column(modifier = Modifier.weight(1f)) {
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
                OutlinedButton(onClick = onBack) {
                    Text("Späť", color = NordicGold)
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
                WizardSectionCard {
                    Text(
                        text = "Rýchle nastavenie ochrany (funguje s Google účtom)",
                        style = MaterialTheme.typography.titleMedium,
                        color = NordicCream,
                    )
                    ChecklistRow("Ochrana pred odinštalovaním", isDeviceAdmin, onEnableDeviceAdmin)
                    ChecklistRow("Strážca aplikácií", accessibilityEnabled, onOpenAccessibility)
                    ChecklistRow("Meranie času aplikácií", usageAccessEnabled, onOpenUsageAccess)
                    ChecklistRow("Ochrana internetu", vpnActive, onStartVpn)
                }

                WizardSectionCard {
                    WizardStatusRow("Active Restrictions", "$activeRestrictionCount rules", activeRestrictionCount > 0)
                    WizardStatusRow("DNS Blocked / Fwd", "$vpnBlockedCount / $vpnForwardedCount", true)
                    WizardStatusRow("Clock Integrity", if (clockIntegrityOk) "VERIFIED" else "DRIFT ALERT", clockIntegrityOk)
                    WizardStatusRow("Tamper Alerts", tamperCount.toString(), tamperCount == 0)
                }
            } else {
                WizardSectionCard {
                    Text(
                        text = "Fortress Mode Upgrade (Device Owner)",
                        style = MaterialTheme.typography.titleMedium,
                        color = NordicGold,
                    )
                    WizardStatusRow("Device Owner Status", if (isDeviceOwner) "ACTIVE" else "NOT ACTIVE", isDeviceOwner)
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

            WizardSectionCard {
                Text(
                    text = "Live Sync & Quests",
                    style = MaterialTheme.typography.titleMedium,
                    color = NordicCream,
                )
                WizardStatusRow("Enrollment", if (isEnrolled) "ENROLLED" else "PENDING", isEnrolled)
                WizardStatusRow("Family ID", deviceId, true)
                WizardStatusRow("Policy Version", "v$policyVersion", true)
                WizardStatusRow("Time Remaining", formatWizardRemaining(remainingPoolSec), remainingPoolSec > 0L)
                WizardStatusRow("Active Quests", activeQuestCount.toString(), true)
                WizardStatusRow("Cloud Sync", if (syncInProgress) "SYNCING..." else syncStatus, syncStatus == "FIREBASE LIVE" || syncStatus == "OK")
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
                        text = if (syncInProgress) "Syncing..." else "Sync Now",
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }

            WizardSectionCard {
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
private fun WizardSectionCard(content: @Composable () -> Unit) {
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
private fun WizardStatusRow(label: String, value: String, healthy: Boolean) {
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

private fun formatWizardRemaining(seconds: Long): String {
    if (seconds <= 0L) return "0m"
    val mins = seconds / 60L
    val hours = mins / 60L
    val remMins = mins % 60L
    return if (hours > 0L) "${hours}h ${remMins}m" else "${remMins}m"
}
