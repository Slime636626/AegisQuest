package app.aegisquest.dpc.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.HelpOutline
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material.icons.rounded.CardGiftcard
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.HourglassTop
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.MonetizationOn
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.Whatshot
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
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
import app.aegisquest.dpc.domain.RemainingTimeTier
import app.aegisquest.dpc.domain.RewardItem
import app.aegisquest.dpc.domain.Routine
import app.aegisquest.dpc.domain.RoutineAction
import app.aegisquest.dpc.domain.computeRemainingTimeTier
import app.aegisquest.dpc.ui.components.PhotoProofPicker
import app.aegisquest.dpc.ui.theme.NordicBorder
import app.aegisquest.dpc.ui.theme.NordicCarbon
import app.aegisquest.dpc.ui.theme.NordicCream
import app.aegisquest.dpc.ui.theme.NordicDanger
import app.aegisquest.dpc.ui.theme.NordicGold
import app.aegisquest.dpc.ui.theme.NordicGoldBright
import app.aegisquest.dpc.ui.theme.NordicMuted
import app.aegisquest.dpc.ui.theme.NordicOrange
import app.aegisquest.dpc.ui.theme.NordicPurple
import app.aegisquest.dpc.ui.theme.NordicSuccess
import app.aegisquest.dpc.ui.theme.NordicSurface
import app.aegisquest.dpc.ui.theme.NordicSurfaceElevated

/**
 * 100% Native Kid-Friendly Child App (Apple-HIG Spacious Nordic Carbon & Gold).
 * - Shows ALL tracked apps with dynamic color-coded remaining-time bars (Green / Gold / Red).
 * - Tapping ANY app opens a spacious App Detail ModalBottomSheet (does NOT launch external apps!).
 * - STRICTLY ZERO technical jargon anywhere in Child UI!
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChildLauncherScreen(
    child: ChildProfile?,
    quests: List<QuestItem>,
    rewards: List<RewardItem>,
    appRules: List<AppRule>,
    activeRoutines: List<Routine> = emptyList(),
    webSafetyActive: Boolean = false,
    parentPin: String,
    onSubmitQuest: (questId: String, photoUri: String?) -> Unit,
    onRedeemReward: (rewardId: String) -> Unit,
    onAskParent: (message: String) -> Unit,
    onEnterParentZone: () -> Unit,
) {
    var selectedTab by remember { mutableIntStateOf(0) }
    var activeQuestForProof by remember { mutableStateOf<QuestItem?>(null) }
    var selectedAppDetail by remember { mutableStateOf<AppRule?>(null) }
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

    val heroColor = when {
        progress > 0.5f -> NordicSuccess
        progress >= 0.2f -> NordicGold
        else -> NordicDanger
    }

    Scaffold(
        containerColor = NordicCarbon,
        bottomBar = {
            NavigationBar(containerColor = NordicSurface) {
                ChildNavItem(selectedTab == 0, "Moje appky", Icons.Rounded.Apps) { selectedTab = 0 }
                ChildNavItem(selectedTab == 1, "Úlohy", Icons.Rounded.EmojiEvents) { selectedTab = 1 }
                ChildNavItem(selectedTab == 2, "Odmeny", Icons.Rounded.CardGiftcard) { selectedTab = 2 }
                ChildNavItem(selectedTab == 3, "Pomoc", Icons.AutoMirrored.Rounded.HelpOutline) { selectedTab = 3 }
            }
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(18.dp),
        ) {
            // Spacious Kid-Friendly Header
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
                        Icon(Icons.Rounded.MonetizationOn, contentDescription = "Mince", tint = NordicGoldBright, modifier = Modifier.size(18.dp))
                        Text(coins.toString(), style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold, color = NordicCream)
                    }
                    IconButton(onClick = { showPinDialog = true }) {
                        Icon(Icons.Rounded.Lock, contentDescription = "Rodičovská zóna", tint = NordicMuted)
                    }
                }
            }

            // Hero Time Card ("Tvoj čas dnes")
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(NordicSurface, RoundedCornerShape(22.dp))
                    .border(1.dp, NordicBorder, RoundedCornerShape(22.dp))
                    .padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column {
                        Text("Tvoj čas dnes", style = MaterialTheme.typography.labelLarge, color = NordicMuted)
                        Text(
                            text = formatMinutesFriendly(remainingMinutes),
                            style = MaterialTheme.typography.headlineMedium,
                            fontWeight = FontWeight.Bold,
                            color = heroColor,
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                        if (webSafetyActive) {
                            Row(
                                modifier = Modifier
                                    .background(NordicSuccess.copy(alpha = 0.14f), RoundedCornerShape(999.dp))
                                    .padding(horizontal = 10.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Icon(Icons.Rounded.Shield, contentDescription = null, tint = NordicSuccess, modifier = Modifier.size(14.dp))
                                Text("Bezpečný web", style = MaterialTheme.typography.labelSmall, color = NordicSuccess, fontWeight = FontWeight.Bold)
                            }
                        }
                        if (streak > 0) {
                            Row(
                                modifier = Modifier
                                    .background(NordicOrange.copy(alpha = 0.16f), RoundedCornerShape(999.dp))
                                    .padding(horizontal = 10.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Icon(Icons.Rounded.Whatshot, contentDescription = null, tint = NordicOrange, modifier = Modifier.size(16.dp))
                                Text("$streak dní", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = NordicOrange)
                            }
                        }
                    }
                }
                LinearProgressIndicator(
                    progress = { progress },
                    color = heroColor,
                    trackColor = NordicBorder,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(10.dp)
                        .clip(RoundedCornerShape(999.dp)),
                )
                Text(
                    text = if (remainingMinutes > 0) {
                        "Ťukni na hociktorú appku pre detail času."
                    } else {
                        "Čas na dnes vypršal. Splň úlohu alebo sa opýtaj rodiča."
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = NordicMuted,
                )
            }

            // Active Routines Banner
            if (activeRoutines.isNotEmpty()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(NordicPurple.copy(alpha = 0.14f), RoundedCornerShape(16.dp))
                        .border(1.dp, NordicPurple.copy(alpha = 0.4f), RoundedCornerShape(16.dp))
                        .padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Icon(Icons.Rounded.Schedule, contentDescription = null, tint = NordicPurple, modifier = Modifier.size(20.dp))
                    Text(
                        text = "Práve platí: ${activeRoutines.joinToString { it.name }}",
                        style = MaterialTheme.typography.bodySmall,
                        fontWeight = FontWeight.SemiBold,
                        color = NordicCream,
                    )
                }
            }

            when (selectedTab) {
                0 -> ChildAppsTab(
                    appRules = appRules,
                    onInspectApp = { selectedAppDetail = it },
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

    // Apple-style App Detail ModalBottomSheet (replaces launching external apps!)
    selectedAppDetail?.let { rule ->
        val affectingRoutines = activeRoutines.filter { r ->
            r.actions.any { act ->
                when (act) {
                    is RoutineAction.BlockCategories -> rule.appCategory in act.categories
                    is RoutineAction.AllowOnlyCategories -> rule.appCategory !in act.categories
                    is RoutineAction.OverrideCategoryLimit -> act.category == rule.appCategory
                    else -> false
                }
            }
        }
        ModalBottomSheet(
            onDismissRequest = { selectedAppDetail = null },
            containerColor = NordicSurface,
        ) {
            AppDetailSheetContent(
                rule = rule,
                affectingRoutines = affectingRoutines,
                onAskParent = {
                    onAskParent("Prosím o viac času na ${rule.label}.")
                    askParentSent = true
                    selectedAppDetail = null
                },
                onGoToQuests = {
                    selectedAppDetail = null
                    selectedTab = 1
                },
                onClose = { selectedAppDetail = null },
            )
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
private fun tierColor(tier: RemainingTimeTier): Color = when (tier) {
    RemainingTimeTier.HEALTHY_GREEN -> NordicSuccess
    RemainingTimeTier.CAUTION_GOLD -> NordicGold
    RemainingTimeTier.CRITICAL_RED -> NordicDanger
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AppDetailSheetContent(
    rule: AppRule,
    affectingRoutines: List<Routine>,
    onAskParent: () -> Unit,
    onGoToQuests: () -> Unit,
    onClose: () -> Unit,
) {
    val tier = computeRemainingTimeTier(rule)
    val accent = tierColor(tier)
    val ratio = when {
        rule.blocked -> 0f
        rule.unlimited -> 1f
        rule.dailyCapMinutes <= 0 -> 0f
        else -> (rule.remainingMinutes.toFloat() / rule.dailyCapMinutes.toFloat()).coerceIn(0f, 1f)
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 24.dp, vertical = 12.dp)
            .padding(bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = rule.label,
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold,
                color = NordicCream,
                modifier = Modifier.weight(1f),
            )
            StatusPill(
                text = when {
                    rule.blocked -> "Zamknutá"
                    rule.unlimited -> "Bez limitu"
                    rule.remainingMinutes == 0 -> "Čas vypršal"
                    else -> "Povolená"
                },
                color = accent,
            )
        }

        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            StatusPill(text = rule.appCategory.labelSk, color = NordicPurple)
            rule.tags.forEach { tag ->
                StatusPill(text = tag, color = NordicGoldBright)
            }
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(NordicSurfaceElevated, RoundedCornerShape(18.dp))
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(
                text = when {
                    rule.blocked -> "Táto appka je teraz zamknutá"
                    rule.unlimited -> "Bez denného limitu"
                    else -> "Zostáva ${rule.remainingMinutes} min z ${rule.dailyCapMinutes} min (${(ratio * 100).toInt()}%)"
                },
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold,
                color = accent,
            )
            LinearProgressIndicator(
                progress = { ratio },
                color = accent,
                trackColor = NordicBorder,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(12.dp)
                    .clip(RoundedCornerShape(999.dp)),
            )
        }

        if (affectingRoutines.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Ovplyvňujúce pravidlá", style = MaterialTheme.typography.labelMedium, color = NordicMuted)
                affectingRoutines.forEach { r ->
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(Icons.Rounded.Schedule, contentDescription = null, tint = NordicPurple, modifier = Modifier.size(16.dp))
                        Text(r.name, style = MaterialTheme.typography.bodySmall, color = NordicCream)
                    }
                }
            }
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedButton(
                onClick = onAskParent,
                modifier = Modifier.weight(1f).height(48.dp),
            ) {
                Text("Opýtať sa rodiča", color = NordicGold, fontWeight = FontWeight.SemiBold)
            }
            Button(
                onClick = onGoToQuests,
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
                modifier = Modifier.weight(1f).height(48.dp),
            ) {
                Text("Splniť úlohu", fontWeight = FontWeight.Bold)
            }
        }
        TextButton(onClick = onClose, modifier = Modifier.align(Alignment.CenterHorizontally)) {
            Text("Zavrieť", color = NordicMuted)
        }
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
    onInspectApp: (AppRule) -> Unit,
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
                message = "Rodič ti čoskoro pripraví prehľad tvojich appiek. Zatiaľ sa môžeš pozrieť na úlohy!",
                actionLabel = "Pozrieť úlohy",
                onAction = onGoToQuests,
            )
        } else {
            appRules.forEach { app ->
                val tier = computeRemainingTimeTier(app)
                val barColor = tierColor(tier)
                val ratio = when {
                    app.blocked -> 0f
                    app.unlimited -> 1f
                    app.dailyCapMinutes <= 0 -> 0f
                    else -> (app.remainingMinutes.toFloat() / app.dailyCapMinutes.toFloat()).coerceIn(0f, 1f)
                }
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(18.dp))
                        .background(NordicSurface)
                        .border(1.dp, barColor.copy(alpha = 0.35f), RoundedCornerShape(18.dp))
                        .clickable { onInspectApp(app) }
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(app.label, style = MaterialTheme.typography.titleSmall, color = NordicCream, fontWeight = FontWeight.Bold)
                            Text(app.appCategory.labelSk, style = MaterialTheme.typography.labelSmall, color = NordicMuted)
                        }
                        Text(
                            text = when {
                                app.blocked -> "Zamknutá"
                                app.unlimited -> "Bez limitu"
                                else -> "${app.remainingMinutes} min"
                            },
                            style = MaterialTheme.typography.labelLarge,
                            color = barColor,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                    LinearProgressIndicator(
                        progress = { ratio },
                        color = barColor,
                        trackColor = NordicBorder,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(8.dp)
                            .clip(RoundedCornerShape(999.dp)),
                    )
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
        Text("Úlohy", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = NordicCream)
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
                        .clip(RoundedCornerShape(18.dp))
                        .background(NordicSurface)
                        .border(1.dp, accent.copy(alpha = 0.45f), RoundedCornerShape(18.dp))
                        .clickable { onOpenQuest(quest) }
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text(quest.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream, modifier = Modifier.weight(1f))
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
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                        RewardChip("+${quest.rewardXp} XP", Icons.Rounded.Star, NordicGoldBright)
                        RewardChip("+${quest.rewardCoins} mincí", Icons.Rounded.MonetizationOn, NordicGold)
                        if (quest.rewardMinutes > 0) {
                            RewardChip("+${quest.rewardMinutes} min", Icons.Rounded.HourglassTop, NordicSuccess)
                        }
                    }
                    if (quest.requiresPhotoProof && quest.status != QuestStatus.APPROVED) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Icon(Icons.Rounded.CameraAlt, contentDescription = null, tint = NordicPurple, modifier = Modifier.size(16.dp))
                            Text("Vyžaduje fotku splnenej úlohy", style = MaterialTheme.typography.labelSmall, color = NordicPurple)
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
        Text("Odmeny", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = NordicCream)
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
                        .background(NordicSurface, RoundedCornerShape(18.dp))
                        .border(1.dp, NordicBorder, RoundedCornerShape(18.dp))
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
                        colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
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
                .background(NordicSurface, RoundedCornerShape(18.dp))
                .border(1.dp, NordicBorder, RoundedCornerShape(18.dp))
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

        OutlinedButton(onClick = onOpenParentZone, modifier = Modifier.fillMaxWidth().height(50.dp)) {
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
        title = { Text(quest.title, color = NordicCream, fontWeight = FontWeight.Bold) },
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
            TextButton(onClick = onDismiss) { Text("Zavrieť", color = NordicMuted) }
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
                onClick = { if (pin == expectedPin) onVerified() else wrong = true },
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) {
                Text("Odomknúť", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Zrušiť", color = NordicMuted) }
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
            .background(NordicSurface, RoundedCornerShape(18.dp))
            .border(1.dp, NordicBorder, RoundedCornerShape(18.dp))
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
