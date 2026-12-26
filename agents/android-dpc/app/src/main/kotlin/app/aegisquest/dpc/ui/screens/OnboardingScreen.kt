package app.aegisquest.dpc.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.AdminPanelSettings
import androidx.compose.material.icons.rounded.ChildCare
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.aegisquest.dpc.ui.theme.NordicBorder
import app.aegisquest.dpc.ui.theme.NordicCarbon
import app.aegisquest.dpc.ui.theme.NordicCream
import app.aegisquest.dpc.ui.theme.NordicGold
import app.aegisquest.dpc.ui.theme.NordicGoldBright
import app.aegisquest.dpc.ui.theme.NordicMuted
import app.aegisquest.dpc.ui.theme.NordicOrange
import app.aegisquest.dpc.ui.theme.NordicPurple
import app.aegisquest.dpc.ui.theme.NordicSuccess
import app.aegisquest.dpc.ui.theme.NordicSurface

private enum class OnboardingStep {
    WELCOME,
    PARENT_AUTH,
    CREATE_FAMILY,
    CHILD_PAIR,
}

@Composable
fun OnboardingScreen(
    firebaseAvailable: Boolean,
    isLoading: Boolean,
    errorMessage: String?,
    onParentGoogleSignIn: (onSuccess: () -> Unit) -> Unit,
    onParentSignIn: (email: String, password: String, onSuccess: () -> Unit) -> Unit,
    onParentRegister: (email: String, password: String, onSuccess: () -> Unit) -> Unit,
    onCreateFamily: (familyName: String, childName: String, childAge: Int, pin: String) -> Unit,
    onPairChildCode: (code: String) -> Unit,
    onOpenShieldWizard: () -> Unit,
    onClearError: () -> Unit,
) {
    var step by remember { mutableStateOf(OnboardingStep.WELCOME) }
    var isRegisterMode by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var familyName by remember { mutableStateOf("") }
    var childName by remember { mutableStateOf("") }
    var childAge by remember { mutableStateOf("10") }
    var parentPin by remember { mutableStateOf("2580") }
    var pairCode by remember { mutableStateOf("") }

    Surface(modifier = Modifier.fillMaxSize(), color = NordicCarbon) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(18.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (step != OnboardingStep.WELCOME) {
                    IconButton(onClick = {
                        onClearError()
                        step = OnboardingStep.WELCOME
                    }) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                            contentDescription = "Späť",
                            tint = NordicCream,
                        )
                    }
                } else {
                    Spacer(Modifier.size(48.dp))
                }
                IconButton(onClick = onOpenShieldWizard) {
                    Icon(
                        imageVector = Icons.Rounded.Shield,
                        contentDescription = "Nastavenie ochrany",
                        tint = NordicGold,
                    )
                }
            }

            when (step) {
                OnboardingStep.WELCOME -> {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(76.dp)
                                .clip(CircleShape)
                                .background(NordicGold.copy(alpha = 0.14f))
                                .border(2.dp, NordicGold, CircleShape),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Shield,
                                contentDescription = "AegisQuest",
                                tint = NordicGoldBright,
                                modifier = Modifier.size(38.dp),
                            )
                        }
                        Text(
                            text = "AegisQuest",
                            style = MaterialTheme.typography.headlineLarge,
                            fontWeight = FontWeight.Bold,
                            color = NordicCream,
                        )
                        Text(
                            text = "Bezpečný štart do digitálneho sveta pre deti a pokoj pre rodičov.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = NordicMuted,
                            textAlign = TextAlign.Center,
                        )
                    }

                    Spacer(Modifier.height(8.dp))

                    RoleCard(
                        title = "Som rodič",
                        subtitle = "Prihlás sa alebo si vytvor rodinu, nastav čas, úlohy a bezpečné zóny.",
                        icon = Icons.Rounded.AdminPanelSettings,
                        accent = NordicGold,
                        onClick = {
                            onClearError()
                            step = OnboardingStep.PARENT_AUTH
                        },
                    )

                    RoleCard(
                        title = "Toto je detský mobil",
                        subtitle = "Zadaj 6-miestny kód od rodiča a odomkni svoje úlohy a odmeny.",
                        icon = Icons.Rounded.ChildCare,
                        accent = NordicPurple,
                        onClick = {
                            onClearError()
                            step = OnboardingStep.CHILD_PAIR
                        },
                    )

                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = if (firebaseAvailable) {
                            "Pripojené k bezpečnému cloudovému účtu."
                        } else {
                            "Pripravené na lokálne nastavenie rodiny."
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = if (firebaseAvailable) NordicSuccess else NordicMuted,
                        modifier = Modifier.fillMaxWidth(),
                        textAlign = TextAlign.Center,
                    )
                }

                OnboardingStep.PARENT_AUTH -> {
                    Text(
                        text = if (isRegisterMode) "Vytvoriť rodičovský účet" else "Prihlásenie pre rodiča",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = NordicCream,
                    )
                    Text(
                        text = "Prihlás sa svojím e-mailom a heslom na správu rodiny.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = NordicMuted,
                    )

                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(NordicSurface, RoundedCornerShape(16.dp))
                            .border(1.dp, NordicBorder, RoundedCornerShape(16.dp))
                            .padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        OutlinedButton(
                            onClick = {
                                onClearError()
                                onParentGoogleSignIn { step = OnboardingStep.CREATE_FAMILY }
                            },
                            enabled = !isLoading,
                            modifier = Modifier.fillMaxWidth().height(50.dp),
                        ) {
                            Text(
                                text = "Pokračovať cez Google",
                                fontWeight = FontWeight.Bold,
                                color = NordicCream,
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            HorizontalDivider(modifier = Modifier.weight(1f), color = NordicBorder)
                            Text(
                                text = "alebo e-mailom",
                                style = MaterialTheme.typography.labelSmall,
                                color = NordicMuted,
                            )
                            HorizontalDivider(modifier = Modifier.weight(1f), color = NordicBorder)
                        }

                        OutlinedTextField(
                            value = email,
                            onValueChange = { email = it; onClearError() },
                            label = { Text("E-mail") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                            modifier = Modifier.fillMaxWidth(),
                        )
                        OutlinedTextField(
                            value = password,
                            onValueChange = { password = it; onClearError() },
                            label = { Text("Heslo (min. 6 znakov)") },
                            singleLine = true,
                            visualTransformation = PasswordVisualTransformation(),
                            modifier = Modifier.fillMaxWidth(),
                        )
                        if (!errorMessage.isNullOrBlank()) {
                            Text(
                                text = errorMessage,
                                style = MaterialTheme.typography.bodySmall,
                                color = NordicOrange,
                            )
                        }
                        Button(
                            onClick = {
                                if (isRegisterMode) {
                                    onParentRegister(email, password) { step = OnboardingStep.CREATE_FAMILY }
                                } else {
                                    onParentSignIn(email, password) { step = OnboardingStep.CREATE_FAMILY }
                                }
                            },
                            enabled = !isLoading && email.isNotBlank() && password.length >= 6,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = NordicGold,
                                contentColor = NordicCarbon,
                            ),
                            modifier = Modifier.fillMaxWidth().height(50.dp),
                        ) {
                            if (isLoading) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(20.dp),
                                    color = NordicCarbon,
                                    strokeWidth = 2.dp,
                                )
                            } else {
                                Text(
                                    text = if (isRegisterMode) "Zaregistrovať sa" else "Prihlásiť sa",
                                    fontWeight = FontWeight.Bold,
                                )
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            TextButton(onClick = {
                                isRegisterMode = !isRegisterMode
                                onClearError()
                            }) {
                                Text(
                                    text = if (isRegisterMode) "Už mám účet" else "Vytvoriť nový účet",
                                    color = NordicGold,
                                )
                            }
                            TextButton(onClick = {
                                onClearError()
                                step = OnboardingStep.CREATE_FAMILY
                            }) {
                                Text("Nastaviť lokálne", color = NordicMuted)
                            }
                        }
                    }
                }

                OnboardingStep.CREATE_FAMILY -> {
                    Text(
                        text = "Vytvor svoju rodinu",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = NordicCream,
                    )
                    Text(
                        text = "Žiadne ukážkové profily — nastavíš si presne svoju rodinu.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = NordicMuted,
                    )
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(NordicSurface, RoundedCornerShape(16.dp))
                            .border(1.dp, NordicBorder, RoundedCornerShape(16.dp))
                            .padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        OutlinedButton(
                            onClick = {
                                onClearError()
                                onParentGoogleSignIn { step = OnboardingStep.CREATE_FAMILY }
                            },
                            enabled = !isLoading,
                            modifier = Modifier.fillMaxWidth().height(50.dp),
                        ) {
                            Text(
                                text = "Pokračovať cez Google",
                                fontWeight = FontWeight.Bold,
                                color = NordicCream,
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            HorizontalDivider(modifier = Modifier.weight(1f), color = NordicBorder)
                            Text(
                                text = "alebo e-mailom",
                                style = MaterialTheme.typography.labelSmall,
                                color = NordicMuted,
                            )
                            HorizontalDivider(modifier = Modifier.weight(1f), color = NordicBorder)
                        }

                        OutlinedTextField(
                            value = familyName,
                            onValueChange = { familyName = it },
                            label = { Text("Názov rodiny") },
                            placeholder = { Text("napr. Naša rodina") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        OutlinedTextField(
                            value = childName,
                            onValueChange = { childName = it },
                            label = { Text("Meno dieťaťa") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            OutlinedTextField(
                                value = childAge,
                                onValueChange = { childAge = it.filter(Char::isDigit).take(2) },
                                label = { Text("Vek") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                modifier = Modifier.weight(1f),
                            )
                            OutlinedTextField(
                                value = parentPin,
                                onValueChange = { parentPin = it.filter(Char::isDigit).take(6) },
                                label = { Text("Rodičovský PIN") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                                visualTransformation = PasswordVisualTransformation(),
                                modifier = Modifier.weight(1f),
                            )
                        }
                        Button(
                            onClick = {
                                onCreateFamily(
                                    familyName.trim().ifBlank { "Moja rodina" },
                                    childName.trim(),
                                    childAge.toIntOrNull()?.coerceIn(3, 18) ?: 10,
                                    parentPin.ifBlank { "2580" },
                                )
                            },
                            enabled = childName.trim().isNotEmpty() && parentPin.length >= 4,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = NordicGold,
                                contentColor = NordicCarbon,
                            ),
                            modifier = Modifier.fillMaxWidth().height(50.dp),
                        ) {
                            Text("Dokončiť a otvoriť prehľad", fontWeight = FontWeight.Bold)
                        }
                    }
                }

                OnboardingStep.CHILD_PAIR -> {
                    Text(
                        text = "Pripojiť detský mobil",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = NordicCream,
                    )
                    Text(
                        text = "Opýtaj sa rodiča na 6-miestny kód a napíš ho sem.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = NordicMuted,
                    )
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(NordicSurface, RoundedCornerShape(16.dp))
                            .border(1.dp, NordicBorder, RoundedCornerShape(16.dp))
                            .padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        OutlinedButton(
                            onClick = {
                                onClearError()
                                onParentGoogleSignIn { step = OnboardingStep.CREATE_FAMILY }
                            },
                            enabled = !isLoading,
                            modifier = Modifier.fillMaxWidth().height(50.dp),
                        ) {
                            Text(
                                text = "Pokračovať cez Google",
                                fontWeight = FontWeight.Bold,
                                color = NordicCream,
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            HorizontalDivider(modifier = Modifier.weight(1f), color = NordicBorder)
                            Text(
                                text = "alebo e-mailom",
                                style = MaterialTheme.typography.labelSmall,
                                color = NordicMuted,
                            )
                            HorizontalDivider(modifier = Modifier.weight(1f), color = NordicBorder)
                        }

                        OutlinedTextField(
                            value = pairCode,
                            onValueChange = { pairCode = it.uppercase().filter { ch -> ch.isLetterOrDigit() || ch == '-' }.take(16) },
                            label = { Text("Párovací kód") },
                            placeholder = { Text("napr. AEG-7F3A9C1B alebo 482910") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        if (!errorMessage.isNullOrBlank()) {
                            Text(
                                text = errorMessage,
                                style = MaterialTheme.typography.bodySmall,
                                color = NordicOrange,
                            )
                        }
                        Button(
                            onClick = { onPairChildCode(pairCode.trim()) },
                            enabled = !isLoading && pairCode.trim().length >= 4,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = NordicPurple,
                                contentColor = NordicCarbon,
                            ),
                            modifier = Modifier.fillMaxWidth().height(50.dp),
                        ) {
                            if (isLoading) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(20.dp),
                                    color = NordicCarbon,
                                    strokeWidth = 2.dp,
                                )
                            } else {
                                Text("Pripojiť mobil", fontWeight = FontWeight.Bold)
                            }
                        }
                        OutlinedButton(
                            onClick = { step = OnboardingStep.WELCOME },
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text("Späť", color = NordicCream)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RoleCard(
    title: String,
    subtitle: String,
    icon: ImageVector,
    accent: Color,
    onClick: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(NordicSurface)
            .border(1.dp, accent.copy(alpha = 0.45f), RoundedCornerShape(18.dp))
            .clickable(onClick = onClick)
            .padding(18.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Box(
            modifier = Modifier
                .size(54.dp)
                .clip(RoundedCornerShape(14.dp))
                .background(accent.copy(alpha = 0.14f)),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = accent,
                modifier = Modifier.size(28.dp),
            )
        }
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = NordicCream,
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = NordicMuted,
            )
        }
    }
}
