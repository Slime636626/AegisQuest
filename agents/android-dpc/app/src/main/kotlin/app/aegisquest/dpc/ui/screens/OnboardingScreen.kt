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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AdminPanelSettings
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ChildCare
import androidx.compose.material.icons.rounded.Face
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
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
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
import app.aegisquest.dpc.domain.AppMode
import app.aegisquest.dpc.domain.ChildProfile
import app.aegisquest.dpc.domain.DeviceRole
import app.aegisquest.dpc.ui.components.AegisBrandCrest
import app.aegisquest.dpc.ui.theme.NordicBorder
import app.aegisquest.dpc.ui.theme.NordicCarbon
import app.aegisquest.dpc.ui.theme.NordicCream
import app.aegisquest.dpc.ui.theme.NordicGold
import app.aegisquest.dpc.ui.theme.NordicMuted
import app.aegisquest.dpc.ui.theme.NordicOrange
import app.aegisquest.dpc.ui.theme.NordicPurple
import app.aegisquest.dpc.ui.theme.NordicSuccess
import app.aegisquest.dpc.ui.theme.NordicSurface

enum class OnboardingStep {
    PARENT_AUTH,
    SELECT_DEVICE_ROLE,
    SETUP_FAMILY_OR_CHILD,
}

sealed class OnboardingDecision {
    data class Advance(val nextStep: OnboardingStep, val targetRole: DeviceRole) : OnboardingDecision()
    data class Finish(val role: DeviceRole, val mode: AppMode) : OnboardingDecision()
}

object OnboardingFlowHelper {
    fun initialStep(): OnboardingStep = OnboardingStep.PARENT_AUTH

    fun afterParentAuth(): OnboardingStep = OnboardingStep.SELECT_DEVICE_ROLE

    fun onSelectDeviceRole(
        selectedRole: DeviceRole,
        existingFamilyName: String,
        existingChildCount: Int,
    ): OnboardingDecision {
        val hasExistingFamily = existingChildCount > 0 || existingFamilyName.isNotBlank()
        return when (selectedRole) {
            DeviceRole.PARENT_ONLY_DEVICE -> {
                if (hasExistingFamily) {
                    OnboardingDecision.Finish(
                        role = DeviceRole.PARENT_ONLY_DEVICE,
                        mode = AppMode.PARENT_DASHBOARD,
                    )
                } else {
                    OnboardingDecision.Advance(
                        nextStep = OnboardingStep.SETUP_FAMILY_OR_CHILD,
                        targetRole = DeviceRole.PARENT_ONLY_DEVICE,
                    )
                }
            }
            DeviceRole.CHILD_DEVICE -> OnboardingDecision.Advance(
                nextStep = OnboardingStep.SETUP_FAMILY_OR_CHILD,
                targetRole = DeviceRole.CHILD_DEVICE,
            )
            DeviceRole.UNCONFIGURED -> OnboardingDecision.Advance(
                nextStep = OnboardingStep.SELECT_DEVICE_ROLE,
                targetRole = DeviceRole.UNCONFIGURED,
            )
        }
    }

    fun targetModeForRole(role: DeviceRole): AppMode = when (role) {
        DeviceRole.CHILD_DEVICE -> AppMode.CHILD_LAUNCHER
        DeviceRole.PARENT_ONLY_DEVICE, DeviceRole.UNCONFIGURED -> AppMode.PARENT_DASHBOARD
    }
}

@Composable
fun OnboardingScreen(
    firebaseAvailable: Boolean,
    isLoading: Boolean,
    errorMessage: String?,
    signedInEmail: String,
    existingFamilyName: String,
    existingChildren: List<ChildProfile>,
    onParentGoogleSignIn: (onSuccess: () -> Unit) -> Unit,
    onParentSignIn: (email: String, password: String, onSuccess: () -> Unit) -> Unit,
    onParentRegister: (email: String, password: String, onSuccess: () -> Unit) -> Unit,
    onFinishAsParentDevice: () -> Unit,
    onFinishAsChildDevice: (existingChildId: String?, newChildName: String, newChildAge: Int) -> Unit,
    onCreateFamilyAndFinish: (targetRole: DeviceRole, familyName: String, childName: String, childAge: Int) -> Unit,
    onSignOutToAuth: () -> Unit,
    onOpenShieldWizard: () -> Unit,
    onClearError: () -> Unit,
) {
    var step by remember { mutableStateOf(OnboardingFlowHelper.initialStep()) }
    var selectedTargetRole by remember { mutableStateOf(DeviceRole.UNCONFIGURED) }
    var isRegisterMode by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var familyName by remember { mutableStateOf(existingFamilyName) }
    var childName by remember { mutableStateOf("") }
    var childAge by remember { mutableStateOf("10") }
    var selectedChildId by remember { mutableStateOf(existingChildren.firstOrNull()?.id) }
    var addingNewChild by remember { mutableStateOf(false) }

    LaunchedEffect(existingChildren) {
        if (selectedChildId == null || existingChildren.none { it.id == selectedChildId }) {
            selectedChildId = existingChildren.firstOrNull()?.id
        }
    }

    Surface(modifier = Modifier.fillMaxSize(), color = NordicCarbon) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(18.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                when (step) {
                    OnboardingStep.PARENT_AUTH -> Spacer(Modifier.size(48.dp))
                    OnboardingStep.SELECT_DEVICE_ROLE -> {
                        IconButton(onClick = {
                            onClearError()
                            onSignOutToAuth()
                            selectedTargetRole = DeviceRole.UNCONFIGURED
                            step = OnboardingStep.PARENT_AUTH
                        }) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                                contentDescription = "Späť",
                                tint = NordicCream,
                            )
                        }
                    }
                    OnboardingStep.SETUP_FAMILY_OR_CHILD -> {
                        IconButton(onClick = {
                            onClearError()
                            step = OnboardingStep.SELECT_DEVICE_ROLE
                        }) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                                contentDescription = "Späť",
                                tint = NordicCream,
                            )
                        }
                    }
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
                OnboardingStep.PARENT_AUTH -> {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(top = 6.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        AegisBrandCrest(size = 76.dp)
                        Text(
                            text = "AegisQuest",
                            style = MaterialTheme.typography.headlineLarge,
                            fontWeight = FontWeight.Bold,
                            color = NordicCream,
                        )
                        Text(
                            text = "Štít pre rodičov, dobrodružstvo pre deti.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = NordicMuted,
                            textAlign = TextAlign.Center,
                        )
                    }

                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(NordicSurface, RoundedCornerShape(18.dp))
                            .border(1.dp, NordicBorder, RoundedCornerShape(18.dp))
                            .padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        AuthModeToggle(
                            isRegisterMode = isRegisterMode,
                            onSelect = { register ->
                                isRegisterMode = register
                                onClearError()
                            },
                        )

                        OutlinedButton(
                            onClick = {
                                onClearError()
                                onParentGoogleSignIn {
                                    step = OnboardingFlowHelper.afterParentAuth()
                                }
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
                                    onParentRegister(email, password) {
                                        step = OnboardingFlowHelper.afterParentAuth()
                                    }
                                } else {
                                    onParentSignIn(email, password) {
                                        step = OnboardingFlowHelper.afterParentAuth()
                                    }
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
                                    text = if (isRegisterMode) "Vytvoriť rodičovský účet" else "Prihlásiť sa",
                                    fontWeight = FontWeight.Bold,
                                )
                            }
                        }

                        if (!firebaseAvailable) {
                            TextButton(
                                onClick = {
                                    onClearError()
                                    step = OnboardingFlowHelper.afterParentAuth()
                                },
                                modifier = Modifier.align(Alignment.CenterHorizontally),
                            ) {
                                Text("Nastaviť lokálne", color = NordicMuted)
                            }
                        }
                    }

                    Text(
                        text = if (firebaseAvailable) {
                            "Pripojené k bezpečnému cloudovému účtu."
                        } else {
                            "Offline režim — nastavíš si rodinu priamo v zariadení."
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = if (firebaseAvailable) NordicSuccess else NordicMuted,
                        modifier = Modifier.fillMaxWidth(),
                        textAlign = TextAlign.Center,
                    )
                }

                OnboardingStep.SELECT_DEVICE_ROLE -> {
                    Surface(
                        color = NordicSurface,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, NordicSuccess.copy(alpha = 0.4f), RoundedCornerShape(12.dp)),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.CheckCircle,
                                contentDescription = null,
                                tint = NordicSuccess,
                                modifier = Modifier.size(18.dp),
                            )
                            Text(
                                text = if (signedInEmail.isNotBlank()) {
                                    "Prihlásený rodič: $signedInEmail"
                                } else {
                                    "Lokálny rodičovský účet"
                                },
                                style = MaterialTheme.typography.labelMedium,
                                color = NordicCream,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                    }

                    Text(
                        text = "Komu patrí toto zariadenie?",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = NordicCream,
                    )
                    Text(
                        text = "Vyber, či toto zariadenie používaš ty ako rodič, alebo tvoje dieťa.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = NordicMuted,
                    )

                    Spacer(Modifier.height(4.dp))

                    RoleCard(
                        title = "Rodičovské zariadenie",
                        subtitle = "Spravuj rodinu, limity a odmeny na diaľku. Na tomto mobile sa NEPOČÍTA detský čas ani blokovanie.",
                        icon = Icons.Rounded.AdminPanelSettings,
                        accent = NordicGold,
                        onClick = {
                            onClearError()
                            val decision = OnboardingFlowHelper.onSelectDeviceRole(
                                selectedRole = DeviceRole.PARENT_ONLY_DEVICE,
                                existingFamilyName = existingFamilyName,
                                existingChildCount = existingChildren.size,
                            )
                            when (decision) {
                                is OnboardingDecision.Finish -> onFinishAsParentDevice()
                                is OnboardingDecision.Advance -> {
                                    selectedTargetRole = decision.targetRole
                                    step = decision.nextStep
                                }
                            }
                        },
                    )

                    RoleCard(
                        title = "Detské zariadenie",
                        subtitle = "Aktivuj detský režim, limity aplikácií a úlohy. Do rodičovského režimu sa prepneš heslom alebo 5-min kódom.",
                        icon = Icons.Rounded.ChildCare,
                        accent = NordicPurple,
                        onClick = {
                            onClearError()
                            val decision = OnboardingFlowHelper.onSelectDeviceRole(
                                selectedRole = DeviceRole.CHILD_DEVICE,
                                existingFamilyName = existingFamilyName,
                                existingChildCount = existingChildren.size,
                            )
                            if (decision is OnboardingDecision.Advance) {
                                selectedTargetRole = decision.targetRole
                                addingNewChild = false
                                step = decision.nextStep
                            }
                        },
                    )
                }

                OnboardingStep.SETUP_FAMILY_OR_CHILD -> {
                    val isPickingExistingChild =
                        selectedTargetRole == DeviceRole.CHILD_DEVICE && existingChildren.isNotEmpty()

                    if (isPickingExistingChild) {
                        Text(
                            text = "Vyber profil dieťaťa",
                            style = MaterialTheme.typography.headlineSmall,
                            fontWeight = FontWeight.Bold,
                            color = NordicCream,
                        )
                        Text(
                            text = "Vyber existujúci profil dieťaťa alebo pridaj nový pre toto zariadenie.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = NordicMuted,
                        )

                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            existingChildren.forEach { child ->
                                val selected = !addingNewChild && selectedChildId == child.id
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(14.dp))
                                        .background(NordicSurface)
                                        .border(
                                            width = if (selected) 2.dp else 1.dp,
                                            color = if (selected) NordicPurple else NordicBorder,
                                            shape = RoundedCornerShape(14.dp),
                                        )
                                        .clickable {
                                            addingNewChild = false
                                            selectedChildId = child.id
                                        }
                                        .padding(14.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Face,
                                        contentDescription = null,
                                        tint = if (selected) NordicPurple else NordicMuted,
                                    )
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = child.name,
                                            style = MaterialTheme.typography.titleMedium,
                                            fontWeight = FontWeight.Bold,
                                            color = NordicCream,
                                        )
                                        Text(
                                            text = "${child.age} rokov",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = NordicMuted,
                                        )
                                    }
                                    if (selected) {
                                        Icon(
                                            imageVector = Icons.Rounded.CheckCircle,
                                            contentDescription = null,
                                            tint = NordicPurple,
                                        )
                                    }
                                }
                            }

                            OutlinedButton(
                                onClick = { addingNewChild = !addingNewChild },
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Add,
                                    contentDescription = null,
                                    tint = NordicGold,
                                    modifier = Modifier.size(18.dp),
                                )
                                Spacer(Modifier.size(6.dp))
                                Text(
                                    text = if (addingNewChild) "Vybrať existujúce dieťa" else "+ Pridať nové dieťa",
                                    color = NordicGold,
                                    fontWeight = FontWeight.SemiBold,
                                )
                            }
                        }

                        if (addingNewChild) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .background(NordicSurface, RoundedCornerShape(16.dp))
                                    .border(1.dp, NordicBorder, RoundedCornerShape(16.dp))
                                    .padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                OutlinedTextField(
                                    value = childName,
                                    onValueChange = { childName = it },
                                    label = { Text("Meno dieťaťa") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                )
                                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    val parsedAge = childAge.toIntOrNull()?.coerceIn(3, 18) ?: 10
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Text("Vek dieťaťa", style = MaterialTheme.typography.labelLarge, color = NordicCream)
                                        Text("$parsedAge rokov", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold, color = NordicGold)
                                    }
                                    Slider(
                                        value = parsedAge.toFloat(),
                                        onValueChange = { childAge = it.toInt().coerceIn(3, 18).toString() },
                                        valueRange = 3f..18f,
                                        steps = 14,
                                        colors = SliderDefaults.colors(thumbColor = NordicGold, activeTrackColor = NordicGold),
                                    )
                                }
                            }
                        }

                        val canActivate = if (addingNewChild) {
                            childName.trim().isNotEmpty()
                        } else {
                            !selectedChildId.isNullOrBlank()
                        }

                        Button(
                            onClick = {
                                if (addingNewChild) {
                                    onFinishAsChildDevice(
                                        null,
                                        childName.trim(),
                                        childAge.toIntOrNull()?.coerceIn(3, 18) ?: 10,
                                    )
                                } else {
                                    onFinishAsChildDevice(selectedChildId, "", 10)
                                }
                            },
                            enabled = !isLoading && canActivate,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = NordicPurple,
                                contentColor = NordicCarbon,
                            ),
                            modifier = Modifier.fillMaxWidth().height(50.dp),
                        ) {
                            Text("Aktivovať detský režim", fontWeight = FontWeight.Bold)
                        }
                    } else {
                        val isChildTarget = selectedTargetRole == DeviceRole.CHILD_DEVICE
                        Text(
                            text = if (isChildTarget) "Vytvor rodinu a profil dieťaťa" else "Vytvor svoju rodinu",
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
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                val parsedAge = childAge.toIntOrNull()?.coerceIn(3, 18) ?: 10
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text("Vek dieťaťa", style = MaterialTheme.typography.labelLarge, color = NordicCream)
                                    Text("$parsedAge rokov", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold, color = NordicGold)
                                }
                                Slider(
                                    value = parsedAge.toFloat(),
                                    onValueChange = { childAge = it.toInt().coerceIn(3, 18).toString() },
                                    valueRange = 3f..18f,
                                    steps = 14,
                                    colors = SliderDefaults.colors(thumbColor = NordicGold, activeTrackColor = NordicGold),
                                )
                            }
                            Text(
                                text = "Zabezpečené tvojím rodičovským účtom + 5-min offline kódom (bez slabého PINu).",
                                style = MaterialTheme.typography.labelSmall,
                                color = NordicSuccess,
                            )
                            Button(
                                onClick = {
                                    onCreateFamilyAndFinish(
                                        selectedTargetRole,
                                        familyName.trim().ifBlank { "Moja rodina" },
                                        childName.trim(),
                                        childAge.toIntOrNull()?.coerceIn(3, 18) ?: 10,
                                    )
                                },
                                enabled = !isLoading && childName.trim().isNotEmpty(),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = if (isChildTarget) NordicPurple else NordicGold,
                                    contentColor = NordicCarbon,
                                ),
                                modifier = Modifier.fillMaxWidth().height(50.dp),
                            ) {
                                Text(
                                    text = if (isChildTarget) {
                                        "Dokončiť a spustiť detský režim"
                                    } else {
                                        "Dokončiť a otvoriť prehľad"
                                    },
                                    fontWeight = FontWeight.Bold,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AuthModeToggle(
    isRegisterMode: Boolean,
    onSelect: (register: Boolean) -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(NordicCarbon)
            .border(1.dp, NordicBorder, RoundedCornerShape(12.dp))
            .padding(4.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        val loginBg = if (!isRegisterMode) NordicGold else Color.Transparent
        val loginFg = if (!isRegisterMode) NordicCarbon else NordicMuted
        val regBg = if (isRegisterMode) NordicGold else Color.Transparent
        val regFg = if (isRegisterMode) NordicCarbon else NordicMuted

        Box(
            modifier = Modifier
                .weight(1f)
                .clip(RoundedCornerShape(9.dp))
                .background(loginBg)
                .clickable { onSelect(false) }
                .padding(vertical = 10.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = "Prihlásiť sa",
                style = MaterialTheme.typography.labelLarge,
                fontWeight = FontWeight.Bold,
                color = loginFg,
            )
        }
        Box(
            modifier = Modifier
                .weight(1f)
                .clip(RoundedCornerShape(9.dp))
                .background(regBg)
                .clickable { onSelect(true) }
                .padding(vertical = 10.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = "Vytvoriť účet",
                style = MaterialTheme.typography.labelLarge,
                fontWeight = FontWeight.Bold,
                color = regFg,
            )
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
