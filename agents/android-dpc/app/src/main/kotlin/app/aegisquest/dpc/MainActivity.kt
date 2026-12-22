package app.aegisquest.dpc

import android.os.Bundle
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.aegisquest.dpc.dpc.DpcPolicyEnforcer
import app.aegisquest.dpc.engine.AndroidSystemClockSource
import app.aegisquest.dpc.engine.MonotonicLeaseStore
import app.aegisquest.dpc.engine.SharedPrefsLedgerPersistence
import app.aegisquest.dpc.ui.theme.AegisQuestTheme
import app.aegisquest.dpc.ui.theme.NordicBorder
import app.aegisquest.dpc.ui.theme.NordicCarbon
import app.aegisquest.dpc.ui.theme.NordicCream
import app.aegisquest.dpc.ui.theme.NordicGold
import app.aegisquest.dpc.ui.theme.NordicMuted
import app.aegisquest.dpc.ui.theme.NordicSuccess
import app.aegisquest.dpc.ui.theme.NordicSurface

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val enforcer = DpcPolicyEnforcer(this)
        val leaseStore = MonotonicLeaseStore(
            clock = AndroidSystemClockSource(),
            persistence = SharedPrefsLedgerPersistence(this),
        )
        val isDeviceOwner = enforcer.isDeviceOwner()
        val state = leaseStore.currentState()
        val clockOk = leaseStore.checkClockDrift()

        setContent {
            AegisQuestTheme {
                var challengeNonce by remember { mutableStateOf<String?>(null) }
                DpcStatusScreen(
                    isDeviceOwner = isDeviceOwner,
                    isEnrolled = state.enrolled,
                    deviceId = state.deviceId.ifBlank { "unregistered" },
                    policyVersion = state.policyVersion,
                    clockIntegrityOk = clockOk,
                    tamperCount = state.tamperEvents.size,
                    challengeNonce = challengeNonce,
                    onGenerateNonce = { challengeNonce = leaseStore.issueBreakGlassNonce() },
                )
            }
        }
    }
}

@Composable
private fun DpcStatusScreen(
    isDeviceOwner: Boolean,
    isEnrolled: Boolean,
    deviceId: String,
    policyVersion: Long,
    clockIntegrityOk: Boolean,
    tamperCount: Int,
    challengeNonce: String?,
    onGenerateNonce: () -> Unit,
) {
    Surface(
        modifier = Modifier.fillMaxSize(),
        color = NordicCarbon,
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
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

            Spacer(modifier = Modifier.height(8.dp))

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(NordicSurface, RoundedCornerShape(12.dp))
                    .border(1.dp, NordicBorder, RoundedCornerShape(12.dp))
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                StatusRow("Device Owner", if (isDeviceOwner) "ACTIVE" else "STANDBY", isDeviceOwner)
                StatusRow("Enrollment", if (isEnrolled) "ENROLLED" else "PENDING", isEnrolled)
                StatusRow("Device ID", deviceId, true)
                StatusRow("Policy Version", "v$policyVersion", true)
                StatusRow("Clock Integrity", if (clockIntegrityOk) "VERIFIED" else "DRIFT ALERT", clockIntegrityOk)
                StatusRow("Tamper Alerts", tamperCount.toString(), tamperCount == 0)
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(NordicSurface, RoundedCornerShape(12.dp))
                    .border(1.dp, NordicBorder, RoundedCornerShape(12.dp))
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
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
