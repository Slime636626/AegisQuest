package app.aegisquest.dpc.guard

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.aegisquest.dpc.MainActivity
import app.aegisquest.dpc.data.AegisLocalStore
import app.aegisquest.dpc.domain.AlertSeverity
import app.aegisquest.dpc.domain.FamilyAlert
import app.aegisquest.dpc.domain.ParentAuditEntry
import app.aegisquest.dpc.engine.AndroidSystemClockSource
import app.aegisquest.dpc.engine.MonotonicLeaseStore
import app.aegisquest.dpc.engine.SharedPrefsLedgerPersistence
import app.aegisquest.dpc.ui.components.AegisBrandCrest
import app.aegisquest.dpc.ui.components.ParentAuthGateDialog
import app.aegisquest.dpc.ui.theme.AegisQuestTheme
import app.aegisquest.dpc.ui.theme.NordicCarbon
import app.aegisquest.dpc.ui.theme.NordicCream
import app.aegisquest.dpc.ui.theme.NordicDanger
import app.aegisquest.dpc.ui.theme.NordicGold
import app.aegisquest.dpc.ui.theme.NordicGoldBright
import app.aegisquest.dpc.ui.theme.NordicMuted
import app.aegisquest.dpc.ui.theme.NordicSuccess
import app.aegisquest.dpc.ui.theme.NordicSurface
import java.util.UUID

/**
 * Branded Nordic Carbon & Gold lock screen using Parent Account Auth (Online)
 * + 5-Minute Offline TOTP (ZERO static Family PIN!).
 */
class LockOverlayActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val category = intent.getStringExtra(EXTRA_CATEGORY) ?: "TAMPER_BLOCKED"
        val reason = intent.getStringExtra(EXTRA_REASON) ?: "Táto obrazovka je chránená."
        val targetPackage = intent.getStringExtra(EXTRA_TARGET_PACKAGE).orEmpty()
        val targetDomain = intent.getStringExtra(EXTRA_TARGET_DOMAIN).orEmpty()
        val matchedService = intent.getStringExtra(EXTRA_MATCHED_SERVICE).orEmpty()

        val leaseStore = MonotonicLeaseStore(
            clock = AndroidSystemClockSource(),
            persistence = SharedPrefsLedgerPersistence(this),
        )
        val localStore = AegisLocalStore(this)
        val deviceId = leaseStore.currentState().deviceId.ifBlank { "unregistered" }
        val familyState = localStore.loadFamilyState()

        setContent {
            AegisQuestTheme(themePreference = localStore.loadThemePreference()) {
                var askParentSent by remember { mutableStateOf(false) }
                var breakGlassNonce by remember { mutableStateOf<String?>(null) }
                var showAuthGate by remember { mutableStateOf(false) }

                LockOverlayScreen(
                    category = category,
                    reason = reason,
                    targetDomain = targetDomain,
                    matchedService = matchedService,
                    deviceId = deviceId,
                    askParentSent = askParentSent,
                    breakGlassNonce = breakGlassNonce,
                    onBackToAegisQuest = {
                        val homeIntent = Intent(this, MainActivity::class.java).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                        }
                        runCatching { startActivity(homeIntent) }
                        finish()
                    },
                    onOpenParentUnlock = { showAuthGate = true },
                    onAskParent = {
                        val subject = targetDomain.ifBlank { targetPackage.ifBlank { category } }
                        leaseStore.recordTamperEvent("ASK_PARENT_REQUEST:$category:$subject")
                        val current = localStore.loadFamilyState()
                        val alert = FamilyAlert(
                            id = UUID.randomUUID().toString(),
                            title = if (category == "WEB_BLOCKED") "Žiadosť o povolenie stránky" else "Žiadosť dieťaťa",
                            message = if (category == "WEB_BLOCKED") "Dieťa žiada povoliť stránku: $subject" else "Dieťa žiada prístup: $subject",
                            timestampMs = System.currentTimeMillis(),
                            severity = AlertSeverity.INFO,
                        )
                        localStore.saveFamilyState(current.copy(alerts = listOf(alert) + current.alerts))
                        askParentSent = true
                    },
                    onGenerateBreakGlass = { breakGlassNonce = leaseStore.issueBreakGlassNonce() },
                )

                if (showAuthGate) {
                    ParentAuthGateDialog(
                        title = "Odomknúť rodičom (2 min)",
                        parentEmail = familyState.parentEmail,
                        coParentEmails = familyState.coParentEmails,
                        totpSecret = familyState.totpSecret,
                        onDismiss = { showAuthGate = false },
                        onVerified = { actorEmail, method ->
                            showAuthGate = false
                            AegisQuestAccessibilityService.grantParentBypass(120_000L)
                            val current = localStore.loadFamilyState()
                            val entry = ParentAuditEntry(
                                id = UUID.randomUUID().toString(),
                                actorEmail = actorEmail,
                                actionType = "TEMPORARY_UNLOCK",
                                summarySk = "Odomknutie na 2 min ($category)",
                                authMethod = method,
                                timestampMs = System.currentTimeMillis(),
                            )
                            localStore.saveFamilyState(current.copy(auditLog = listOf(entry) + current.auditLog))
                            finish()
                        },
                    )
                }
            }
        }
    }

    companion object {
        const val EXTRA_CATEGORY = "extra_category"
        const val EXTRA_REASON = "extra_reason"
        const val EXTRA_TARGET_PACKAGE = "extra_target_package"
        const val EXTRA_TARGET_DOMAIN = "extra_target_domain"
        const val EXTRA_MATCHED_SERVICE = "extra_matched_service"
        const val PREFS_GUARD = "aegisquest_guard_prefs"
        const val KEY_PARENT_PIN = "parent_pin"
        const val DEFAULT_PARENT_PIN = "2580"
    }
}

@Composable
private fun LockOverlayScreen(
    category: String,
    reason: String,
    targetDomain: String,
    matchedService: String,
    deviceId: String,
    askParentSent: Boolean,
    breakGlassNonce: String?,
    onBackToAegisQuest: () -> Unit,
    onOpenParentUnlock: () -> Unit,
    onAskParent: () -> Unit,
    onGenerateBreakGlass: () -> Unit,
) {
    val isWebBlocked = category == "WEB_BLOCKED"
    val isAppBlocked = category == "APP_BLOCKED"
    val isDailyLimit = category == "DAILY_LIMIT_REACHED"
    val isFriendly = isWebBlocked || isAppBlocked || isDailyLimit

    val displayTitle = when {
        isWebBlocked -> "Táto stránka je zamknutá"
        isDailyLimit -> "Dnešný čas vypršal"
        isAppBlocked -> "Aplikácia je zamknutá"
        else -> "AEGISQUEST"
    }

    val displayReason = when {
        isWebBlocked -> "Rodič nastavil ochranu internetu, takže túto stránku teraz nemožno otvoriť."
        isDailyLimit -> "Na dnes si už minul svoj čas. Splň úlohu pre bonus alebo sa opýtaj rodiča."
        isAppBlocked -> "Rodič nastavil limit pre túto aplikáciu. Splň úlohu alebo požiadaj rodiča."
        else -> reason
    }

    Surface(modifier = Modifier.fillMaxSize(), color = NordicCarbon) {
        Column(
            modifier = Modifier.fillMaxSize().padding(24.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(NordicSurface, RoundedCornerShape(24.dp))
                    .border(1.5.dp, NordicGold, RoundedCornerShape(24.dp))
                    .padding(24.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                AegisBrandCrest(size = 72.dp)

                Text(
                    text = displayTitle,
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                    color = NordicGoldBright,
                    textAlign = TextAlign.Center,
                )

                if (isWebBlocked && targetDomain.isNotBlank()) {
                    Box(
                        modifier = Modifier
                            .background(NordicCarbon, RoundedCornerShape(999.dp))
                            .border(1.dp, NordicGold.copy(alpha = 0.6f), RoundedCornerShape(999.dp))
                            .padding(horizontal = 16.dp, vertical = 8.dp),
                    ) {
                        Text(
                            text = targetDomain + if (matchedService.isNotBlank()) " · $matchedService" else "",
                            style = MaterialTheme.typography.labelLarge,
                            color = NordicCream,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                } else if (!isFriendly) {
                    Text(category, style = MaterialTheme.typography.labelLarge, fontFamily = FontFamily.Monospace, color = NordicDanger)
                }

                Text(
                    text = displayReason,
                    style = MaterialTheme.typography.bodyMedium,
                    color = NordicCream,
                    textAlign = TextAlign.Center,
                )

                Spacer(Modifier.height(2.dp))

                Button(
                    onClick = onBackToAegisQuest,
                    modifier = Modifier.fillMaxWidth().height(50.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
                ) {
                    Text("Späť do AegisQuest", fontWeight = FontWeight.Bold)
                }

                OutlinedButton(onClick = onAskParent, modifier = Modifier.fillMaxWidth().height(48.dp)) {
                    Text(
                        text = if (askParentSent) "Žiadosť odoslaná rodičovi" else if (isWebBlocked) "Požiadať rodiča o povolenie" else "Opýtať sa rodiča",
                        color = if (askParentSent) NordicSuccess else NordicGold,
                        fontWeight = FontWeight.SemiBold,
                    )
                }

                TextButton(onClick = onOpenParentUnlock) {
                    Text("Rodičovský prístup (účet alebo 5-min kód)", color = NordicMuted)
                }

                if (!isFriendly) {
                    OutlinedButton(onClick = onGenerateBreakGlass, modifier = Modifier.fillMaxWidth()) {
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
