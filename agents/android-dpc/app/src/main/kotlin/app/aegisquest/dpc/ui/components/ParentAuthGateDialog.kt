package app.aegisquest.dpc.ui.components

import android.app.Activity
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import app.aegisquest.dpc.crypto.TotpAuthenticator
import app.aegisquest.dpc.data.FirebaseClient
import app.aegisquest.dpc.ui.theme.NordicCarbon
import app.aegisquest.dpc.ui.theme.NordicCream
import app.aegisquest.dpc.ui.theme.NordicGold
import app.aegisquest.dpc.ui.theme.NordicMuted
import app.aegisquest.dpc.ui.theme.NordicOrange
import app.aegisquest.dpc.ui.theme.NordicSurface
import app.aegisquest.dpc.ui.theme.NordicSurfaceElevated
import kotlinx.coroutines.launch

/**
 * Reusable Parent Auth Gate replacing insecure static Family PIN:
 * - Tab 1 (`Účet rodiča` online): Email + Password OR Google Sign-In verified against `parentEmail` + `coParentEmails`
 * - Tab 2 (`5-min kód` offline): 6-digit RFC 6238 TOTP code verified 100% OFFLINE!
 */
@Composable
fun ParentAuthGateDialog(
    title: String = "Overenie rodiča",
    parentEmail: String,
    coParentEmails: List<String> = emptyList(),
    totpSecret: String,
    onDismiss: () -> Unit,
    onVerified: (actorEmail: String, authMethod: String) -> Unit,
) {
    val context = LocalContext.current
    val activity = context as? Activity
    val scope = rememberCoroutineScope()
    val firebaseClient = remember(context) { FirebaseClient(context) }

    val allowedEmails = remember(parentEmail, coParentEmails) {
        (listOf(parentEmail) + coParentEmails).map { it.trim().lowercase() }.filter { it.isNotEmpty() }.toSet()
    }

    var tab by remember { mutableIntStateOf(0) } // 0 = Účet rodiča, 1 = 5-min kód
    var email by remember { mutableStateOf(parentEmail) }
    var password by remember { mutableStateOf("") }
    var totpCode by remember { mutableStateOf("") }
    var isLoading by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = NordicSurface,
        title = { Text(title, color = NordicCream, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(NordicSurfaceElevated, RoundedCornerShape(12.dp))
                        .padding(3.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    listOf("Účet rodiča", "5-min kód").forEachIndexed { idx, label ->
                        val active = tab == idx
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(9.dp))
                                .background(if (active) NordicGold else Color.Transparent)
                                .clickable { tab = idx; errorMsg = null }
                                .padding(vertical = 8.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                text = label,
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                                color = if (active) NordicCarbon else NordicMuted,
                            )
                        }
                    }
                }

                if (tab == 0) {
                    OutlinedTextField(
                        value = email,
                        onValueChange = { email = it; errorMsg = null },
                        label = { Text("E-mail rodiča") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = password,
                        onValueChange = { password = it; errorMsg = null },
                        label = { Text("Heslo") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    if (activity != null) {
                        OutlinedButton(
                            onClick = {
                                if (!isLoading) {
                                    isLoading = true
                                    errorMsg = null
                                    scope.launch {
                                        val res = firebaseClient.signInWithGoogle(activity)
                                        isLoading = false
                                        val signedEmail = res.email?.trim()?.lowercase().orEmpty()
                                        if (res.ok && (allowedEmails.isEmpty() || signedEmail in allowedEmails)) {
                                            onVerified(res.email ?: parentEmail, "GOOGLE")
                                        } else if (res.ok) {
                                            errorMsg = "Tento Google účet nepatrí k tejto rodine."
                                        } else {
                                            errorMsg = res.error ?: "Prihlásenie zlyhalo."
                                        }
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text("Pokračovať cez Google", color = NordicCream, fontWeight = FontWeight.SemiBold)
                        }
                    }
                } else {
                    Text(
                        text = "Zadaj aktuálny 6-miestny offline kód z rodičovského zariadenia.",
                        style = MaterialTheme.typography.bodySmall,
                        color = NordicMuted,
                    )
                    OutlinedTextField(
                        value = totpCode,
                        onValueChange = { totpCode = it.filter(Char::isDigit).take(6); errorMsg = null },
                        label = { Text("6-miestny kód") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }

                if (!errorMsg.isNullOrBlank()) {
                    Text(errorMsg!!, style = MaterialTheme.typography.bodySmall, color = NordicOrange)
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    if (tab == 0) {
                        if (!isLoading) {
                            isLoading = true
                            errorMsg = null
                            scope.launch {
                                val res = firebaseClient.verifyParentPassword(email, password, allowedEmails)
                                isLoading = false
                                if (res.ok) {
                                    onVerified(res.email ?: email, "PASSWORD")
                                } else {
                                    errorMsg = res.error ?: "Nesprávny e-mail alebo heslo."
                                }
                            }
                        }
                    } else {
                        if (TotpAuthenticator.verifyCode(totpSecret, totpCode)) {
                            onVerified(parentEmail.ifBlank { "rodič (offline)" }, "OFFLINE_TOTP")
                        } else {
                            errorMsg = "Neplatný alebo expirovaný 5-min kód."
                        }
                    }
                },
                enabled = !isLoading && (if (tab == 0) email.isNotBlank() && password.length >= 6 else totpCode.length == 6),
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) {
                if (isLoading) {
                    CircularProgressIndicator(color = NordicCarbon, strokeWidth = 2.dp, modifier = Modifier.padding(2.dp))
                } else {
                    Text("Overiť", fontWeight = FontWeight.Bold)
                }
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Zrušiť", color = NordicMuted) }
        },
    )
}
