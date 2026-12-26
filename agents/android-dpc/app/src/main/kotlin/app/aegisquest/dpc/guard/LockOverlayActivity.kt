package app.aegisquest.dpc.guard

import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.aegisquest.dpc.MainActivity
import app.aegisquest.dpc.engine.AndroidSystemClockSource
import app.aegisquest.dpc.engine.MonotonicLeaseStore
import app.aegisquest.dpc.engine.SharedPrefsLedgerPersistence
import app.aegisquest.dpc.ui.theme.AegisQuestTheme
import app.aegisquest.dpc.ui.theme.NordicBorder
import app.aegisquest.dpc.ui.theme.NordicCarbon
import app.aegisquest.dpc.ui.theme.NordicCream
import app.aegisquest.dpc.ui.theme.NordicDanger
import app.aegisquest.dpc.ui.theme.NordicGold
import app.aegisquest.dpc.ui.theme.NordicMuted
import app.aegisquest.dpc.ui.theme.NordicSuccess
import app.aegisquest.dpc.ui.theme.NordicSurface

/**
 * Fullscreen Nordic Carbon & Gold lock overlay displayed when AegisQuest Guard
 * intercepts a blocked app, expired pool, or Settings tamper attempt.
 */
class LockOverlayActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val category = intent.getStringExtra(EXTRA_CATEGORY) ?: "TAMPER_BLOCKED"
        val reason = intent.getStringExtra(EXTRA_REASON) ?: "This screen is protected by AegisQuest Guard."
        val targetPackage = intent.getStringExtra(EXTRA_TARGET_PACKAGE).orEmpty()

        val leaseStore = MonotonicLeaseStore(
            clock = AndroidSystemClockSource(),
            persistence = SharedPrefsLedgerPersistence(this),
        )
        val deviceId = leaseStore.currentState().deviceId.ifBlank { "unregistered" }
        val prefs = getSharedPreferences(PREFS_GUARD, Context.MODE_PRIVATE)
        val configuredPin = prefs.getString(KEY_PARENT_PIN, DEFAULT_PARENT_PIN) ?: DEFAULT_PARENT_PIN

        setContent {
            AegisQuestTheme {
                var pinInput by remember { mutableStateOf("") }
                var errorMessage by remember { mutableStateOf<String?>(null) }
                var askParentSent by remember { mutableStateOf(false) }
                var breakGlassNonce by remember { mutableStateOf<String?>(null) }

                LockOverlayScreen(
                    category = category,
                    reason = reason,
                    targetPackage = targetPackage,
                    deviceId = deviceId,
                    pinInput = pinInput,
                    onPinChange = {
                        pinInput = it
                        errorMessage = null
                    },
                    errorMessage = errorMessage,
                    askParentSent = askParentSent,
                    breakGlassNonce = breakGlassNonce,
                    onUnlockWithPin = {
                        if (pinInput.trim() == configuredPin) {
                            AegisQuestAccessibilityService.grantParentBypass(120_000L)
                            finish()
                        } else {
                            errorMessage = "Nesprávny rodičovský PIN"
                        }
                    },
                    onBackToAegisQuest = {
                        val homeIntent = Intent(this, MainActivity::class.java).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                        }
                        runCatching { startActivity(homeIntent) }
                        finish()
                    },
                    onAskParent = {
                        leaseStore.recordTamperEvent("ASK_PARENT_REQUEST:$category:$targetPackage")
                        askParentSent = true
                    },
                    onGenerateBreakGlass = {
                        breakGlassNonce = leaseStore.issueBreakGlassNonce()
                    },
                )
            }
        }
    }

    companion object {
        const val EXTRA_CATEGORY = "extra_category"
        const val EXTRA_REASON = "extra_reason"
        const val EXTRA_TARGET_PACKAGE = "extra_target_package"
        const val PREFS_GUARD = "aegisquest_guard_prefs"
        const val KEY_PARENT_PIN = "parent_pin"
        const val DEFAULT_PARENT_PIN = "2580"
    }
}

@Composable
private fun LockOverlayScreen(
    category: String,
    reason: String,
    targetPackage: String,
    deviceId: String,
    pinInput: String,
    onPinChange: (String) -> Unit,
    errorMessage: String?,
    askParentSent: Boolean,
    breakGlassNonce: String?,
    onUnlockWithPin: () -> Unit,
    onBackToAegisQuest: () -> Unit,
    onAskParent: () -> Unit,
    onGenerateBreakGlass: () -> Unit,
) {
    val isAppBlocked = category == "APP_BLOCKED"
    var showParentSection by remember { mutableStateOf(!isAppBlocked) }

    val displayTitle = if (isAppBlocked) "Aplikácia je zamknutá" else "AEGISQUEST SHIELD"
    val displayReason = if (isAppBlocked) {
        "Rodič nastavil limit pre túto aplikáciu. Splň úlohu a získaj čas navyše alebo požiadaj rodiča."
    } else {
        reason
    }

    Surface(
        modifier = Modifier.fillMaxSize(),
        color = NordicCarbon,
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(24.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(NordicSurface, RoundedCornerShape(16.dp))
                    .border(1.dp, NordicGold, RoundedCornerShape(16.dp))
                    .padding(24.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(
                    text = displayTitle,
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold,
                    color = NordicGold,
                    textAlign = TextAlign.Center,
                )
                if (!isAppBlocked) {
                    Text(
                        text = category,
                        style = MaterialTheme.typography.labelLarge,
                        fontFamily = FontFamily.Monospace,
                        color = NordicDanger,
                    )
                }
                Text(
                    text = displayReason,
                    style = MaterialTheme.typography.bodyMedium,
                    color = NordicCream,
                    textAlign = TextAlign.Center,
                )
                if (!isAppBlocked && targetPackage.isNotBlank()) {
                    Text(
                        text = targetPackage,
                        style = MaterialTheme.typography.bodySmall,
                        fontFamily = FontFamily.Monospace,
                        color = NordicMuted,
                    )
                }

                Spacer(modifier = Modifier.height(4.dp))

                Button(
                    onClick = onBackToAegisQuest,
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = NordicGold,
                        contentColor = NordicCarbon,
                    ),
                ) {
                    Text("Späť do AegisQuest", fontWeight = FontWeight.Bold)
                }

                OutlinedButton(
                    onClick = onAskParent,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = if (askParentSent) "Žiadosť odoslaná rodičovi" else "Opýtať sa rodiča",
                        color = if (askParentSent) NordicSuccess else NordicGold,
                    )
                }

                if (isAppBlocked) {
                    TextButton(onClick = { showParentSection = !showParentSection }) {
                        Text(
                            text = if (showParentSection) "Skryť rodičovský PIN" else "Rodičovský PIN",
                            color = NordicMuted,
                        )
                    }
                }

                AnimatedVisibility(visible = showParentSection) {
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        OutlinedTextField(
                            value = pinInput,
                            onValueChange = onPinChange,
                            label = { Text("Rodičovský PIN") },
                            visualTransformation = PasswordVisualTransformation(),
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        if (errorMessage != null) {
                            Text(
                                text = errorMessage,
                                style = MaterialTheme.typography.bodySmall,
                                color = NordicDanger,
                            )
                        }
                        Button(
                            onClick = onUnlockWithPin,
                            modifier = Modifier.fillMaxWidth(),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = NordicGold,
                                contentColor = NordicCarbon,
                            ),
                        ) {
                            Text("Odomknúť na 2 min", fontWeight = FontWeight.SemiBold)
                        }
                        OutlinedButton(
                            onClick = onGenerateBreakGlass,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text("Break-Glass Challenge Nonce", color = NordicCream)
                        }
                        if (breakGlassNonce != null) {
                            Text(
                                text = "$deviceId||$breakGlassNonce||UNENROLL",
                                style = MaterialTheme.typography.bodySmall,
                                fontFamily = FontFamily.Monospace,
                                color = NordicGold,
                                textAlign = TextAlign.Center,
                            )
                        }
                    }
                }
            }
        }
    }
}
