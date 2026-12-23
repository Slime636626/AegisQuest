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
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material.icons.rounded.CardGiftcard
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.HelpOutline
import androidx.compose.material.icons.rounded.HourglassTop
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.MonetizationOn
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.Whatshot
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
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
import androidx.compose.ui.unit.dp
import app.aegisquest.dpc.domain.AppRule
import app.aegisquest.dpc.domain.ChildProfile
import app.aegisquest.dpc.domain.QuestItem
import app.aegisquest.dpc.domain.QuestStatus
import app.aegisquest.dpc.domain.QuestSubmissionValidator
import app.aegisquest.dpc.domain.RewardItem
import app.aegisquest.dpc.ui.components.PhotoProofPicker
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
import app.aegisquest.dpc.ui.theme.NordicSurfaceElevated

/**
 * 100% Native Kid-Friendly Child Launcher (Nordic Carbon & Gold).
 * STRICTLY ZERO technical jargon (no VPN, DNS, SNI, DoH, QUIC, IPC, Nonce, ES256, Device ID, etc.).
 */
@Composable
fun ChildLauncherScreen(
    child: ChildProfile?,
    quests: List<QuestItem>,
    rewards: List<RewardItem>,
    appRules: List<AppRule>,
    parentPin: String,
    onSubmitQuest: (questId: String, photoUri: String?) -> Unit,
    onRedeemReward: (rewardId: String) -> Unit,
    onAskParent: (message: String) -> Unit,
    onOpenApp: (packageName: String) -> Unit,
    onEnterParentZone: () -> Unit,
) {
    var selectedTab by remember { mutableIntStateOf(0) }
    var activeQuestForProof by remember { mutableStateOf<QuestItem?>(null) }
    var showPinDialog by remember { mutableStateOf(false) }
    var askParentSent by remember { mutableStateOf(false) }

    val displayName = child?.name?.takeIf { it.isNotBlank() }
    val remainingMinutes = child?.remainingMinutes ?: 0
    val dailyLimitMinutes = (child?.dailyLimitMinutes ?: 120).coerceAtLeast(1)
    val progress = (remainingMinutes.toFloat() / dailyLimitMinutes.toFloat()).coerceIn(0f, 1f)
    val coins = child?.coins ?: 0
    val xp = child?.xp ?: 0
    val level = child?.level ?: 1
    val streak = child?.streakDays ?: 0

    Scaffold(
        containerColor = NordicCarbon,
        bottomBar = {
            NavigationBar(containerColor = NordicSurface) {
                ChildNavItem(
                    selected = selectedTab == 0,
                    label = "Moje appky",
                    icon = Icons.Rounded.Apps,
                    onClick = { selectedTab = 0 },
                )
                ChildNavItem(
                    selected = selectedTab == 1,
                    label = "Úlohy",
                    icon = Icons.Rounded.EmojiEvents,
                    onClick = { selectedTab = 1 },
                )
                ChildNavItem(
                    selected = selectedTab == 2,
                    label = "Odmeny",
                    icon = Icons.Rounded.CardGiftcard,
                    onClick = { selectedTab = 2 },
                )
                ChildNavItem(
                    selected = selectedTab == 3,
                    label = "Pomoc",
                    icon = Icons.Rounded.HelpOutline,
                    onClick = { selectedTab = 3 },
                )
            }
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 18.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            // Kid-Friendly Header
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = if (displayName != null) "Ahoj, $displayName!" else "Ahoj!",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = NordicCream,
                    )
                    Text(
                        text = "Úroveň $level · $xp XP",
                        style = MaterialTheme.typography.bodySmall,
                        color = NordicGoldBright,
                    )
                }
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Row(
                        modifier = Modifier
                            .background(NordicSurface, RoundedCornerShape(999.dp))
                            .border(1.dp, NordicGold.copy(alpha = 0.5f), RoundedCornerShape(999.dp))
                            .padding(horizontal = 12.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.MonetizationOn,
                            contentDescription = "Mince",
                            tint = NordicGoldBright,
                            modifier = Modifier.size(18.dp),
                        )
                        Text(
                            text = coins.toString(),
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.Bold,
                            color = NordicCream,
                        )
                    }
                    IconButton(onClick = { showPinDialog = true }) {
                        Icon(
                            imageVector = Icons.Rounded.Lock,
                            contentDescription = "Rodičovská zóna",
                            tint = NordicMuted,
                        )
                    }
                }
            }

            // Hero Time Card ("Tvoj čas dnes")
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(NordicSurface, RoundedCornerShape(20.dp))
                    .border(1.dp, NordicBorder, RoundedCornerShape(20.dp))
                    .padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column {
                        Text(
                            text = "Tvoj čas dnes",
                            style = MaterialTheme.typography.labelLarge,
                            color = NordicMuted,
                        )
                        Text(
                            text = formatMinutesFriendly(remainingMinutes),
                            style = MaterialTheme.typography.headlineMedium,
                            fontWeight = FontWeight.Bold,
                            color = if (remainingMinutes > 15) NordicGoldBright else NordicOrange,
                        )
                    }
                    if (streak > 0) {
                        Row(
                            modifier = Modifier
                                .background(NordicOrange.copy(alpha = 0.16f), RoundedCornerShape(999.dp))
                                .padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Whatshot,
                                contentDescription = null,
                                tint = NordicOrange,
                                modifier = Modifier.size(16.dp),
                            )
                            Text(
                                text = "$streak dní",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                                color = NordicOrange,
                            )
                        }
                    }
                }
                LinearProgressIndicator(
                    progress = { progress },
                    color = if (remainingMinutes > 15) NordicGold else NordicOrange,
                    trackColor = NordicBorder,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(10.dp)
                        .clip(RoundedCornerShape(999.dp)),
                )
                Text(
                    text = if (remainingMinutes > 0) {
                        "Zostáva ti ešte čas na obľúbené hry a appky."
                    } else {
                        "Čas na dnes vypršal. Splň úlohu alebo sa opýtaj rodiča."
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = NordicMuted,
                )
            }

            when (selectedTab) {
                0 -> ChildAppsTab(
                    appRules = appRules.filter { !it.blocked },
                    onOpenApp = onOpenApp,
                    onGoToQuests = { selectedTab = 1 },
                    onAskParent = {
                        onAskParent("Prosím o chvíľku času navyše.")
                        askParentSent = true
                    },
                    askParentSent = askParentSent,
                )

                1 -> ChildQuestsTab(
                    quests = quests,
                    onOpenQuest = { quest ->
                        if (quest.status == QuestStatus.ACTIVE || quest.status == QuestStatus.REJECTED) {
                            activeQuestForProof = quest
                        }
                    },
                )

                2 -> ChildRewardsTab(
                    rewards = rewards,
                    coins = coins,
                    onRedeem = onRedeemReward,
                )

                3 -> ChildHelpTab(
                    askParentSent = askParentSent,
                    onAskParent = { msg ->
                        onAskParent(msg)
                        askParentSent = true
                    },
                    onOpenParentZone = { showPinDialog = true },
                )
            }
        }
    }

    activeQuestForProof?.let { quest ->
        QuestProofDialog(
            quest = quest,
            onDismiss = { activeQuestForProof = null },
            onSubmit = { photoUri ->
                onSubmitQuest(quest.id, photoUri)
                activeQuestForProof = null
            },
        )
    }

    if (showPinDialog) {
        ParentPinDialog(
            expectedPin = parentPin,
            onDismiss = { showPinDialog = false },
            onVerified = {
                showPinDialog = false
                onEnterParentZone()
            },
        )
    }
}

@Composable
private fun androidx.compose.foundation.layout.RowScope.ChildNavItem(
    selected: Boolean,
    label: String,
    icon: ImageVector,
    onClick: () -> Unit,
) {
    NavigationBarItem(
        selected = selected,
        onClick = onClick,
        icon = { Icon(icon, contentDescription = label) },
        label = { Text(label, style = MaterialTheme.typography.labelSmall) },
        colors = NavigationBarItemDefaults.colors(
            selectedIconColor = NordicCarbon,
            selectedTextColor = NordicGoldBright,
            indicatorColor = NordicGold,
            unselectedIconColor = NordicMuted,
            unselectedTextColor = NordicMuted,
        ),
    )
}

@Composable
private fun ChildAppsTab(
    appRules: List<AppRule>,
    onOpenApp: (String) -> Unit,
    onGoToQuests: () -> Unit,
    onAskParent: () -> Unit,
    askParentSent: Boolean,
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(
            text = "Moje appky",
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
            color = NordicCream,
        )
        if (appRules.isEmpty()) {
            EmptyChildCard(
                title = "Zatiaľ tu nie sú žiadne appky",
                message = "Rodič ti čoskoro vyberie obľúbené appky a hry. Zatiaľ sa môžeš pozrieť na úlohy!",
                actionLabel = "Pozrieť úlohy",
                onAction = onGoToQuests,
            )
        } else {
            appRules.forEach { app ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(NordicSurface)
                        .border(1.dp, NordicBorder, RoundedCornerShape(16.dp))
                        .clickable { onOpenApp(app.packageName) }
                        .padding(16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(app.label, style = MaterialTheme.typography.titleSmall, color = NordicCream, fontWeight = FontWeight.SemiBold)
                        Text("${app.dailyCapMinutes} min denne", style = MaterialTheme.typography.bodySmall, color = NordicMuted)
                    }
                    Text("Otvoriť", style = MaterialTheme.typography.labelLarge, color = NordicGold)
                }
            }
        }

        OutlinedButton(
            onClick = onAskParent,
            modifier = Modifier.fillMaxWidth().height(48.dp),
        ) {
            Text(
                text = if (askParentSent) "Správa odoslaná rodičovi" else "Opýtať sa rodiča",
                color = if (askParentSent) NordicSuccess else NordicGold,
                fontWeight = FontWeight.SemiBold,
            )
        }
    }
}

@Composable
private fun ChildQuestsTab(
    quests: List<QuestItem>,
    onOpenQuest: (QuestItem) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(
            text = "Úlohy",
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
            color = NordicCream,
        )
        if (quests.isEmpty()) {
            EmptyChildCard(
                title = "Žiadne nové úlohy",
                message = "Keď rodič pridá úlohu, uvidíš ju tu. Za každú splnenú úlohu získaš hviezdy, mince a čas navyše!",
            )
        } else {
            quests.forEach { quest ->
                val accent = when (quest.status) {
                    QuestStatus.APPROVED -> NordicSuccess
                    QuestStatus.PENDING_APPROVAL -> NordicGold
                    QuestStatus.REJECTED -> NordicOrange
                    QuestStatus.ACTIVE -> if (quest.requiresPhotoProof) NordicPurple else NordicGold
                }
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(NordicSurface)
                        .border(1.dp, accent.copy(alpha = 0.45f), RoundedCornerShape(16.dp))
                        .clickable { onOpenQuest(quest) }
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = quest.title,
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = NordicCream,
                            modifier = Modifier.weight(1f),
                        )
                        StatusPill(
                            text = when (quest.status) {
                                QuestStatus.ACTIVE -> "Splniť"
                                QuestStatus.PENDING_APPROVAL -> "Čaká na rodiča"
                                QuestStatus.APPROVED -> "Hotovo!"
                                QuestStatus.REJECTED -> "Skús znova"
                            },
                            color = accent,
                        )
                    }
                    if (quest.description.isNotBlank()) {
                        Text(quest.description, style = MaterialTheme.typography.bodySmall, color = NordicMuted)
                    }
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        RewardChip("+${quest.rewardXp} XP", Icons.Rounded.Star, NordicGoldBright)
                        RewardChip("+${quest.rewardCoins} mincí", Icons.Rounded.MonetizationOn, NordicGold)
                        if (quest.rewardMinutes > 0) {
                            RewardChip("+${quest.rewardMinutes} min", Icons.Rounded.HourglassTop, NordicSuccess)
                        }
                    }
                    if (quest.requiresPhotoProof && quest.status != QuestStatus.APPROVED) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.CameraAlt,
                                contentDescription = null,
                                tint = NordicPurple,
                                modifier = Modifier.size(16.dp),
                            )
                            Text(
                                text = "Vyžaduje fotku splnenej úlohy",
                                style = MaterialTheme.typography.labelSmall,
                                color = NordicPurple,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ChildRewardsTab(
    rewards: List<RewardItem>,
    coins: Int,
    onRedeem: (String) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(
            text = "Odmeny",
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
            color = NordicCream,
        )
        if (rewards.isEmpty()) {
            EmptyChildCard(
                title = "Obchod s odmenami je zatiaľ prázdny",
                message = "Zbieraj mince za splnené úlohy — rodič ti sem čoskoro pridá super odmeny.",
            )
        } else {
            rewards.forEach { reward ->
                val canAfford = coins >= reward.costCoins
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(NordicSurface, RoundedCornerShape(16.dp))
                        .border(1.dp, NordicBorder, RoundedCornerShape(16.dp))
                        .padding(16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(reward.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                        if (reward.description.isNotBlank()) {
                            Text(reward.description, style = MaterialTheme.typography.bodySmall, color = NordicMuted)
                        }
                        Text(
                            text = "${reward.costCoins} mincí" + if (reward.bonusMinutes > 0) " · +${reward.bonusMinutes} min" else "",
                            style = MaterialTheme.typography.labelMedium,
                            color = NordicGoldBright,
                        )
                    }
                    Button(
                        onClick = { onRedeem(reward.id) },
                        enabled = canAfford,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = NordicGold,
                            contentColor = NordicCarbon,
                        ),
                    ) {
                        Text("Vymeniť", fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
    }
}

@Composable
private fun ChildHelpTab(
    askParentSent: Boolean,
    onAskParent: (String) -> Unit,
    onOpenParentZone: () -> Unit,
) {
    var note by remember { mutableStateOf("") }
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(NordicSurface, RoundedCornerShape(16.dp))
                .border(1.dp, NordicBorder, RoundedCornerShape(16.dp))
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text("Opýtať sa rodiča", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = NordicCream)
            Text("Potrebuješ viac času alebo chceš niečo povedať rodičovi?", style = MaterialTheme.typography.bodySmall, color = NordicMuted)
            OutlinedTextField(
                value = note,
                onValueChange = { note = it },
                label = { Text("Tvoja správa") },
                placeholder = { Text("napr. Môžem ešte 15 minút?") },
                modifier = Modifier.fillMaxWidth(),
            )
            Button(
                onClick = {
                    onAskParent(note.trim().ifBlank { "Prosím, môžeš mi pomôcť?" })
                    note = ""
                },
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(if (askParentSent) "Odoslané! Poslať znova" else "Poslať rodičovi", fontWeight = FontWeight.Bold)
            }
        }

        OutlinedButton(
            onClick = onOpenParentZone,
            modifier = Modifier.fillMaxWidth().height(50.dp),
        ) {
            Icon(Icons.Rounded.Lock, contentDescription = null, tint = NordicGold, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Rodičovská zóna", color = NordicGold, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
private fun QuestProofDialog(
    quest: QuestItem,
    onDismiss: () -> Unit,
    onSubmit: (photoUri: String?) -> Unit,
) {
    var selectedPhotoUri by remember { mutableStateOf(quest.photoUri) }
    val canSubmit = QuestSubmissionValidator.canSubmit(quest.requiresPhotoProof, selectedPhotoUri)

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = NordicSurface,
        title = {
            Text(quest.title, color = NordicCream, fontWeight = FontWeight.Bold)
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (quest.description.isNotBlank()) {
                    Text(quest.description, style = MaterialTheme.typography.bodySmall, color = NordicMuted)
                }
                if (quest.requiresPhotoProof) {
                    Text(
                        text = if (selectedPhotoUri.isNullOrBlank()) {
                            QuestSubmissionValidator.HINT_PHOTO_REQUIRED_SK
                        } else {
                            "Super! Fotka je pripravená na odoslanie."
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = if (selectedPhotoUri.isNullOrBlank()) NordicOrange else NordicSuccess,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
                PhotoProofPicker(
                    photoUri = selectedPhotoUri,
                    onPhotoSelected = { selectedPhotoUri = it },
                )
                if (quest.requiresPhotoProof && !canSubmit) {
                    Text(
                        text = QuestSubmissionValidator.SUBMIT_BLOCKED_SK,
                        style = MaterialTheme.typography.labelSmall,
                        color = NordicOrange,
                    )
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { onSubmit(selectedPhotoUri) },
                enabled = canSubmit,
                colors = ButtonDefaults.buttonColors(
                    containerColor = NordicGold,
                    contentColor = NordicCarbon,
                    disabledContainerColor = NordicSurfaceElevated,
                    disabledContentColor = NordicMuted,
                ),
            ) {
                Text("Odoslať úlohu", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Zavrieť", color = NordicMuted)
            }
        },
    )
}

@Composable
private fun ParentPinDialog(
    expectedPin: String,
    onDismiss: () -> Unit,
    onVerified: () -> Unit,
) {
    var pin by remember { mutableStateOf("") }
    var wrong by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = NordicSurface,
        title = { Text("Rodičovská zóna", color = NordicCream, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Zadaj rodičovský PIN pre pokračovanie.", style = MaterialTheme.typography.bodySmall, color = NordicMuted)
                OutlinedTextField(
                    value = pin,
                    onValueChange = {
                        pin = it.filter(Char::isDigit).take(6)
                        wrong = false
                    },
                    label = { Text("PIN") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                    visualTransformation = PasswordVisualTransformation(),
                    modifier = Modifier.fillMaxWidth(),
                )
                if (wrong) {
                    Text("Nesprávny PIN. Skús to znova.", style = MaterialTheme.typography.bodySmall, color = NordicOrange)
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    if (pin == expectedPin) {
                        onVerified()
                    } else {
                        wrong = true
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) {
                Text("Odomknúť", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Zrušiť", color = NordicMuted)
            }
        },
    )
}

@Composable
private fun EmptyChildCard(
    title: String,
    message: String,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(NordicSurface, RoundedCornerShape(16.dp))
            .border(1.dp, NordicBorder, RoundedCornerShape(16.dp))
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
        Text(message, style = MaterialTheme.typography.bodySmall, color = NordicMuted)
        if (actionLabel != null && onAction != null) {
            Spacer(Modifier.height(4.dp))
            Button(
                onClick = onAction,
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) {
                Text(actionLabel, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
private fun RewardChip(label: String, icon: ImageVector, color: Color) {
    Row(
        modifier = Modifier
            .background(color.copy(alpha = 0.14f), RoundedCornerShape(999.dp))
            .padding(horizontal = 8.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(14.dp))
        Text(label, style = MaterialTheme.typography.labelSmall, color = color, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun StatusPill(text: String, color: Color) {
    Box(
        modifier = Modifier
            .background(color.copy(alpha = 0.16f), RoundedCornerShape(999.dp))
            .padding(horizontal = 10.dp, vertical = 4.dp),
    ) {
        Text(text, style = MaterialTheme.typography.labelSmall, color = color, fontWeight = FontWeight.Bold)
    }
}

private fun formatMinutesFriendly(minutes: Int): String {
    if (minutes <= 0) return "0 min"
    val h = minutes / 60
    val m = minutes % 60
    return when {
        h > 0 && m > 0 -> "${h}h ${m}m"
        h > 0 -> "${h}h"
        else -> "$m min"
    }
}
