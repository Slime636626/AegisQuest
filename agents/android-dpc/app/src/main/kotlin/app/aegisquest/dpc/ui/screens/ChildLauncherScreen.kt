package app.aegisquest.dpc.ui.screens

import android.widget.Toast
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.HourglassTop
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.MonetizationOn
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.Storefront
import androidx.compose.material.icons.rounded.Whatshot
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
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
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.aegisquest.dpc.domain.AppRule
import app.aegisquest.dpc.domain.ChildProfile
import app.aegisquest.dpc.domain.CosmeticCatalog
import app.aegisquest.dpc.domain.CosmeticItem
import app.aegisquest.dpc.domain.CosmeticSlot
import app.aegisquest.dpc.domain.CreatedByRole
import app.aegisquest.dpc.domain.GoalMilestone
import app.aegisquest.dpc.domain.HabitGoal
import app.aegisquest.dpc.domain.HabitKind
import app.aegisquest.dpc.domain.HabitTrackingMode
import app.aegisquest.dpc.domain.HeroAvatarConfig
import app.aegisquest.dpc.domain.HeroClass
import app.aegisquest.dpc.domain.ParentMessage
import app.aegisquest.dpc.domain.QuestItem
import app.aegisquest.dpc.domain.QuestStatus
import app.aegisquest.dpc.domain.QuestSubmissionValidator
import app.aegisquest.dpc.domain.RemainingTimeTier
import app.aegisquest.dpc.domain.RewardItem
import app.aegisquest.dpc.domain.Routine
import app.aegisquest.dpc.domain.RoutineAction
import app.aegisquest.dpc.domain.RoutineEvaluator
import app.aegisquest.dpc.domain.ValuationStatus
import app.aegisquest.dpc.domain.computeRemainingTimeTier
import app.aegisquest.dpc.guard.LiveScreenTimeMeter
import app.aegisquest.dpc.ui.components.AegisMiniGameDialog
import app.aegisquest.dpc.ui.components.HeroAvatarCard
import app.aegisquest.dpc.ui.components.ParentAuthGateDialog
import app.aegisquest.dpc.ui.components.ScreenTimeRing
import app.aegisquest.dpc.ui.components.aegisPressScale
import app.aegisquest.dpc.ui.components.animatedCounterInt
import app.aegisquest.dpc.ui.pixelart.PixelArtCatalog
import app.aegisquest.dpc.ui.pixelart.PixelSpriteCanvas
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
 * 100% Native Kid-Friendly Child App (Habitica-style Hero + Strict Self-Limits + Habits + Shop).
 * Zero technical jargon anywhere! 4 crisp 2-line bottom tabs:
 *   0 = Hrdina
 *   1 = Appky
 *   2 = Návyky a Úlohy
 *   3 = Obchod
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChildLauncherScreen(
    child: ChildProfile?,
    quests: List<QuestItem>,
    rewards: List<RewardItem>,
    appRules: List<AppRule>,
    habits: List<HabitGoal> = emptyList(),
    parentMessages: List<ParentMessage> = emptyList(),
    activeRoutines: List<Routine> = emptyList(),
    webSafetyActive: Boolean = false,
    parentEmail: String = "",
    coParentEmails: List<String> = emptyList(),
    totpSecret: String = "",
    onSubmitQuest: (questId: String, photoUri: String?) -> Unit,
    onRedeemReward: (rewardId: String) -> Unit,
    onBuyCosmetic: (itemId: String) -> Unit = {},
    onEquipCosmetic: (item: CosmeticItem) -> Unit = {},
    onSelectHeroClass: (HeroClass) -> Unit = {},
    onSetSelfDailyLimit: (Int?) -> Unit = {},
    onSetSelfAppLimit: (packageName: String, capMinutes: Int?) -> Unit = { _, _ -> },
    onCreateChildHabit: (title: String, kind: HabitKind) -> Unit = { _, _ -> },
    onCheckInHabit: (habitId: String) -> Unit = {},
    onIncrementHabitProgress: (habitId: String, delta: Int) -> Unit = { _, _ -> },
    onToggleGoalMilestone: (habitId: String, milestoneId: String) -> Unit = { _, _ -> },
    onMiniGameComplete: (baseXp: Int, baseCoins: Int) -> Unit = { _, _ -> },
    onDeleteHabit: (habitId: String) -> Unit = {},
    onAckMessage: (messageId: String) -> Unit = {},
    onAskParent: (message: String) -> Unit,
    onRequestMoreTime: (targetPackageName: String?, targetAppLabel: String?, requestedMinutes: Int, message: String) -> Unit = { _, _, _, _ -> },
    onEnterParentZone: (actorEmail: String, authMethod: String) -> Unit,
) {
    val context = LocalContext.current
    var selectedTab by remember { mutableIntStateOf(0) }
    var questsSegment by remember { mutableIntStateOf(0) } // 0=Návyky a Ciele, 1=Úlohy
    var shopSegment by remember { mutableIntStateOf(0) }   // 0=Kozmetika, 1=Odmeny
    var activeQuestForProof by remember { mutableStateOf<QuestItem?>(null) }
    var selectedAppDetail by remember { mutableStateOf<AppRule?>(null) }
    var showCreateHabit by remember { mutableStateOf(false) }
    var showMiniGame by remember { mutableStateOf(false) }
    var showPinDialog by remember { mutableStateOf(false) }
    var showTimeRequestDialog by remember { mutableStateOf(false) }
    var timeRequestPreselectedPkg by remember { mutableStateOf<String?>(null) }

    val displayName = child?.name?.takeIf { it.isNotBlank() } ?: "Hrdina"
    val coins = animatedCounterInt(child?.coins ?: 0)               // 💎 Time Gems od rodiča
    val cosmeticGems = animatedCounterInt(child?.cosmeticGems ?: 50) // 🪙 Coins
    val xp = animatedCounterInt(child?.xp ?: 0)
    val level = child?.level ?: 1
    val streak = child?.streakDays ?: 0
    val avatar = child?.avatar ?: HeroAvatarConfig()
    val unreadMessages = parentMessages.filter { it.acknowledgedAtMs == null }

    Scaffold(
        containerColor = NordicCarbon,
        bottomBar = {
            NavigationBar(containerColor = NordicSurface) {
                ChildNavItem(selectedTab == 0, "Hrdina", Icons.Rounded.Shield) { selectedTab = 0 }
                ChildNavItem(selectedTab == 1, "Appky", Icons.Rounded.Apps) { selectedTab = 1 }
                ChildNavItem(selectedTab == 2, "Úlohy", Icons.Rounded.EmojiEvents) { selectedTab = 2 }
                ChildNavItem(selectedTab == 3, "Obchod", Icons.Rounded.Storefront) { selectedTab = 3 }
            }
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            // Clean Header
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Ahoj, $displayName!", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = NordicCream)
                    Text("Úroveň $level · $xp XP", style = MaterialTheme.typography.labelSmall, color = NordicGoldBright)
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    // 🪙 Coins (habits/mini-game cosmetics)
                    Row(
                        modifier = Modifier
                            .background(NordicSurface, RoundedCornerShape(999.dp))
                            .border(1.dp, NordicGold.copy(alpha = 0.5f), RoundedCornerShape(999.dp))
                            .padding(horizontal = 8.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(3.dp),
                    ) {
                        Text("🪙", fontSize = 12.sp)
                        Text(cosmeticGems.toString(), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = NordicGoldBright)
                    }
                    // 💎 Time Gems (quests / valued habits / parent grant)
                    Row(
                        modifier = Modifier
                            .background(NordicSurface, RoundedCornerShape(999.dp))
                            .border(1.dp, NordicPurple.copy(alpha = 0.5f), RoundedCornerShape(999.dp))
                            .padding(horizontal = 8.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(3.dp),
                    ) {
                        Text("💎", fontSize = 12.sp)
                        Text(coins.toString(), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = NordicPurple)
                    }
                    IconButton(onClick = { showPinDialog = true }) {
                        Icon(Icons.Rounded.Lock, contentDescription = "Rodičovská zóna", tint = NordicMuted)
                    }
                }
            }

            when (selectedTab) {
                0 -> {
                    HeroAvatarCard(
                        heroName = displayName,
                        level = level,
                        xp = xp,
                        heroEnergy = child?.heroEnergy ?: 2,
                        streakDays = streak,
                        avatar = avatar,
                    )

                    // Aegis Aréna (secondary) + Daily Challenge Banner
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        OutlinedButton(
                            onClick = { showMiniGame = true },
                            modifier = Modifier.weight(1f).height(48.dp).aegisPressScale(),
                        ) { Text("Aegis Aréna (${child?.heroEnergy ?: 2})", color = NordicGoldBright, fontWeight = FontWeight.SemiBold) }
                        OutlinedButton(
                            onClick = { selectedTab = 2; questsSegment = 0 },
                            modifier = Modifier.weight(1f).height(48.dp).aegisPressScale(),
                        ) { Text("Denná výzva", color = NordicGold, fontWeight = FontWeight.SemiBold) }
                    }

                    // Warm Parent-to-Child Message Banner
                    unreadMessages.firstOrNull()?.let { msg ->
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(NordicGold.copy(alpha = 0.14f), RoundedCornerShape(14.dp))
                                .border(1.dp, NordicGold.copy(alpha = 0.55f), RoundedCornerShape(14.dp))
                                .padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Text("Odkaz od rodiča", style = MaterialTheme.typography.labelMedium, color = NordicGoldBright, fontWeight = FontWeight.Bold)
                            Text(msg.text, style = MaterialTheme.typography.bodyMedium, color = NordicCream)
                            Button(
                                onClick = { onAckMessage(msg.id) },
                                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
                            ) { Text("Pochopil som", fontWeight = FontWeight.Bold) }
                        }
                    }

                    // Today's Time + Strict Voluntary Self-Goal Slider
                    val parentDailyMax = (child?.dailyLimitMinutes ?: 120).coerceAtLeast(15)
                    val effectiveLimit = child?.effectiveDailyLimitMinutes ?: parentDailyMax
                    val remaining = child?.remainingMinutes ?: 0
                    val ratio = (remaining.toFloat() / effectiveLimit.coerceAtLeast(1).toFloat()).coerceIn(0f, 1f)
                    val heroColor = when {
                        ratio > 0.5f -> NordicSuccess
                        ratio >= 0.2f -> NordicGold
                        else -> NordicDanger
                    }
                    var selfSlider by remember(child?.childSelfDailyLimitMinutes, parentDailyMax) {
                        mutableStateOf((child?.childSelfDailyLimitMinutes ?: parentDailyMax).coerceIn(15, parentDailyMax).toFloat())
                    }
                    var showSelfGoal by remember { mutableStateOf(false) }

                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(NordicSurface, RoundedCornerShape(14.dp))
                            .border(1.dp, NordicBorder, RoundedCornerShape(14.dp))
                            .padding(18.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text("Tvoj čas dnes", style = MaterialTheme.typography.titleSmall, color = NordicCream, fontWeight = FontWeight.SemiBold)
                            if (webSafetyActive) {
                                StatusPill("Bezpečný web", NordicSuccess)
                            }
                        }
                        ScreenTimeRing(
                            remainingSeconds = child?.remainingSeconds ?: 0L,
                            limitMinutes = effectiveLimit,
                            size = 156.dp,
                            subtitle = "z $effectiveLimit min",
                        )
                        TextButton(onClick = { showSelfGoal = !showSelfGoal }) {
                            Text(
                                text = if (showSelfGoal) "Skryť môj cieľ" else "Môj vlastný cieľ (${selfSlider.toInt()} min)",
                                color = NordicGoldBright,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                        AnimatedVisibility(visible = showSelfGoal) {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("Môj vlastný denný cieľ: ${selfSlider.toInt()} min (max od rodiča: $parentDailyMax min)", style = MaterialTheme.typography.labelSmall, color = NordicMuted)
                                Slider(
                                    value = selfSlider,
                                    onValueChange = { selfSlider = it },
                                    onValueChangeFinished = {
                                        val chosen = selfSlider.toInt().coerceIn(15, parentDailyMax)
                                        onSetSelfDailyLimit(if (chosen >= parentDailyMax) null else chosen)
                                    },
                                    valueRange = 15f..parentDailyMax.toFloat(),
                                    colors = SliderDefaults.colors(thumbColor = NordicSuccess, activeTrackColor = NordicSuccess),
                                )
                            }
                        }
                    }

                    if (activeRoutines.isNotEmpty()) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(NordicPurple.copy(alpha = 0.14f), RoundedCornerShape(16.dp))
                                .padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(Icons.Rounded.Schedule, contentDescription = null, tint = NordicPurple, modifier = Modifier.size(18.dp))
                            Text("Práve platí: ${activeRoutines.joinToString { it.name }}", style = MaterialTheme.typography.bodySmall, color = NordicCream)
                        }
                    }

                    OutlinedButton(
                        onClick = {
                            timeRequestPreselectedPkg = null
                            showTimeRequestDialog = true
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text("Požiadať o viac času", color = NordicGold, fontWeight = FontWeight.SemiBold)
                    }
                }

                1 -> ChildAppsTab(appRules = appRules, onInspectApp = { selectedAppDetail = it }, onGoToQuests = { selectedTab = 2 })

                2 -> {
                    ChildSegmentedPill(listOf("Návyky a Ciele", "Úlohy"), questsSegment) { questsSegment = it }
                    if (questsSegment == 0) {
                        ChildHabitsTab(
                            habits = habits,
                            onAddClick = { showCreateHabit = true },
                            onCheckIn = onCheckInHabit,
                            onIncrementProgress = onIncrementHabitProgress,
                            onToggleMilestone = onToggleGoalMilestone,
                            onDelete = onDeleteHabit,
                        )
                    } else {
                        ChildQuestsTab(quests = quests) { q ->
                            if (q.status == QuestStatus.ACTIVE || q.status == QuestStatus.REJECTED) {
                                activeQuestForProof = q
                            }
                        }
                    }
                }

                3 -> {
                    ChildSegmentedPill(listOf("Kozmetika (🪙)", "Odmeny (💎)"), shopSegment) { shopSegment = it }
                    if (shopSegment == 0) {
                        ChildCosmeticsShopTab(
                            avatar = avatar,
                            heroName = displayName,
                            level = level,
                            streakDays = streak,
                            cosmeticGems = cosmeticGems,
                            onSelectClass = onSelectHeroClass,
                            onBuy = onBuyCosmetic,
                            onEquip = onEquipCosmetic,
                        )
                    } else {
                        ChildRewardsTab(rewards = rewards, coins = coins, onRedeem = onRedeemReward)
                    }
                }
            }
        }
    }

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
        ModalBottomSheet(onDismissRequest = { selectedAppDetail = null }, containerColor = NordicSurface) {
            AppDetailSheetContent(
                rule = rule,
                affectingRoutines = affectingRoutines,
                onSaveSelfLimit = { cap ->
                    onSetSelfAppLimit(rule.packageName, cap)
                    selectedAppDetail = null
                },
                onAskParent = {
                    timeRequestPreselectedPkg = rule.packageName
                    selectedAppDetail = null
                    showTimeRequestDialog = true
                },
                onGoToQuests = {
                    selectedAppDetail = null
                    selectedTab = 2
                    questsSegment = 1
                },
                onClose = { selectedAppDetail = null },
            )
        }
    }

    if (showMiniGame) {
        AegisMiniGameDialog(
            heroEnergy = child?.heroEnergy ?: 2,
            playsToday = child?.miniGamePlaysToday ?: 0,
            onDismiss = { showMiniGame = false },
            onGameComplete = onMiniGameComplete,
        )
    }

    if (showCreateHabit) {
        CreateChildHabitDialog(
            onDismiss = { showCreateHabit = false },
            onSave = { title, kind ->
                onCreateChildHabit(title, kind)
                showCreateHabit = false
            },
        )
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
        ParentAuthGateDialog(
            title = "Rodičovská zóna",
            parentEmail = parentEmail,
            coParentEmails = coParentEmails,
            totpSecret = totpSecret,
            onDismiss = { showPinDialog = false },
            onVerified = { actor, method ->
                showPinDialog = false
                onEnterParentZone(actor, method)
            },
        )
    }

    if (showTimeRequestDialog) {
        RequestMoreTimeDialog(
            appRules = appRules,
            initialPackageName = timeRequestPreselectedPkg,
            onDismiss = { showTimeRequestDialog = false },
            onSubmit = { pkg, label, minutes, message ->
                showTimeRequestDialog = false
                onRequestMoreTime(pkg, label, minutes, message)
                Toast.makeText(
                    context,
                    "Žiadosť o +${minutes} min odoslaná rodičovi!",
                    Toast.LENGTH_SHORT,
                ).show()
            },
        )
    }
}

@Composable
private fun ChildSegmentedPill(options: List<String>, selectedIndex: Int, onSelect: (Int) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().background(NordicSurface, RoundedCornerShape(14.dp)).padding(4.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        options.forEachIndexed { idx, label ->
            val sel = idx == selectedIndex
            Box(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(10.dp))
                    .background(if (sel) NordicGold else Color.Transparent)
                    .clickable { onSelect(idx) }
                    .padding(vertical = 9.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(label, style = MaterialTheme.typography.labelLarge, fontWeight = if (sel) FontWeight.Bold else FontWeight.Medium, color = if (sel) NordicCarbon else NordicMuted)
            }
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
        label = {
            Text(
                text = label,
                fontSize = 11.sp,
                lineHeight = 12.sp,
                maxLines = 2,
                textAlign = TextAlign.Center,
            )
        },
        colors = NavigationBarItemDefaults.colors(
            selectedIconColor = NordicGoldBright,
            selectedTextColor = NordicGoldBright,
            indicatorColor = NordicGold.copy(alpha = 0.14f),
            unselectedIconColor = NordicMuted,
            unselectedTextColor = NordicMuted,
        ),
    )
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
    onSaveSelfLimit: (Int?) -> Unit,
    onAskParent: () -> Unit,
    onGoToQuests: () -> Unit,
    onClose: () -> Unit,
) {
    val tier = computeRemainingTimeTier(rule)
    val accent = tierColor(tier)
    val effectiveCap = rule.effectiveCapMinutes
    val ratio = when {
        rule.blocked || effectiveCap == 0 -> 0f
        effectiveCap < 0 -> 1f
        else -> (rule.remainingMinutes.toFloat() / effectiveCap.toFloat()).coerceIn(0f, 1f)
    }

    val maxAllowedByParent = when {
        rule.blocked -> 0
        rule.unlimited -> 180
        else -> rule.dailyCapMinutes.coerceAtLeast(5)
    }
    var selfCapSlider by remember(rule.packageName, rule.childSelfCapMinutes) {
        mutableStateOf((rule.childSelfCapMinutes ?: maxAllowedByParent).coerceIn(5, maxAllowedByParent.coerceAtLeast(5)).toFloat())
    }

    Column(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 24.dp, vertical = 12.dp).padding(bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text(rule.label, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = NordicCream, modifier = Modifier.weight(1f))
            StatusPill(
                text = when {
                    rule.blocked -> "Nastavil rodič"
                    effectiveCap < 0 -> "Bez limitu"
                    rule.remainingMinutes == 0 -> "Čas vypršal"
                    else -> "Povolená"
                },
                color = accent,
            )
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            StatusPill(rule.appCategory.labelSk, NordicPurple)
            rule.tags.forEach { StatusPill(it, NordicGoldBright) }
        }
        Column(modifier = Modifier.fillMaxWidth().background(NordicSurfaceElevated, RoundedCornerShape(16.dp)).padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = when {
                    rule.blocked -> "Táto appka je zamknutá (nastavil rodič)."
                    effectiveCap < 0 -> "Bez denného limitu"
                    else -> "Zostáva ${rule.remainingMinutes} min z $effectiveCap min (${(ratio * 100).toInt()}%)"
                },
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold,
                color = accent,
            )
            LinearProgressIndicator(
                progress = { ratio },
                color = accent,
                trackColor = NordicBorder,
                drawStopIndicator = {},
                gapSize = 0.dp,
                modifier = Modifier.fillMaxWidth().height(10.dp).clip(RoundedCornerShape(999.dp)),
            )
        }

        // Strict Voluntary Child Self-Limit (NEVER exceeds parent limit!)
        if (!rule.blocked && maxAllowedByParent >= 5) {
            Column(modifier = Modifier.fillMaxWidth().background(NordicSurfaceElevated, RoundedCornerShape(16.dp)).padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = "Môj vlastný limit pre túto appku: ${selfCapSlider.toInt()} min",
                    style = MaterialTheme.typography.labelLarge,
                    color = NordicSuccess,
                    fontWeight = FontWeight.SemiBold,
                )
                Text(
                    text = if (rule.unlimited) "Dobrovoľný cieľ (môžeš si nastaviť prísnejší limit)" else "Max od rodiča: ${rule.dailyCapMinutes} min",
                    style = MaterialTheme.typography.labelSmall,
                    color = NordicMuted,
                )
                Slider(
                    value = selfCapSlider,
                    onValueChange = { selfCapSlider = it },
                    valueRange = 5f..maxAllowedByParent.toFloat(),
                    colors = SliderDefaults.colors(thumbColor = NordicSuccess, activeTrackColor = NordicSuccess),
                )
                Button(
                    onClick = {
                        val chosen = selfCapSlider.toInt().coerceIn(5, maxAllowedByParent)
                        onSaveSelfLimit(if (!rule.unlimited && chosen >= rule.dailyCapMinutes) null else chosen)
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = NordicSuccess, contentColor = NordicCarbon),
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Uložiť môj limit", fontWeight = FontWeight.Bold) }
            }
        }

        if (affectingRoutines.isNotEmpty()) {
            affectingRoutines.forEach { r ->
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(Icons.Rounded.Schedule, contentDescription = null, tint = NordicPurple, modifier = Modifier.size(16.dp))
                    Text("Pravidlo: ${r.name}", style = MaterialTheme.typography.bodySmall, color = NordicCream)
                }
            }
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedButton(onClick = onAskParent, modifier = Modifier.weight(1f)) { Text("Požiadať o viac času", color = NordicGold, maxLines = 1) }
            Button(onClick = onGoToQuests, colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon), modifier = Modifier.weight(1f)) { Text("Splniť úlohu", fontWeight = FontWeight.Bold) }
        }
        TextButton(onClick = onClose, modifier = Modifier.align(Alignment.CenterHorizontally)) { Text("Zavrieť", color = NordicMuted) }
    }
}

@Composable
private fun ChildAppsTab(appRules: List<AppRule>, onInspectApp: (AppRule) -> Unit, onGoToQuests: () -> Unit) {
    if (appRules.isEmpty()) {
        EmptyChildCard("Zatiaľ žiadne appky", "Rodič ti čoskoro pripraví prehľad appiek.", "Pozrieť úlohy", onGoToQuests)
    } else {
        appRules.forEach { app ->
            val tier = computeRemainingTimeTier(app)
            val barColor = tierColor(tier)
            val effectiveCap = app.effectiveCapMinutes
            val ratio = when {
                app.blocked || effectiveCap == 0 -> 0f
                effectiveCap < 0 -> 1f
                else -> (app.remainingMinutes.toFloat() / effectiveCap.toFloat()).coerceIn(0f, 1f)
            }
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(NordicSurface)
                    .border(1.dp, barColor.copy(alpha = 0.35f), RoundedCornerShape(14.dp))
                    .clickable { onInspectApp(app) }
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(app.label, style = MaterialTheme.typography.titleSmall, color = NordicCream, fontWeight = FontWeight.Bold)
                        Text(
                            text = if (app.childSelfCapMinutes != null) "${app.appCategory.labelSk} · Môj limit: ${app.childSelfCapMinutes}m" else app.appCategory.labelSk,
                            style = MaterialTheme.typography.labelSmall,
                            color = if (app.childSelfCapMinutes != null) NordicSuccess else NordicMuted,
                        )
                    }
                    Text(
                        text = when {
                            app.blocked -> "Zamknutá"
                            effectiveCap < 0 -> "Bez limitu"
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
                    drawStopIndicator = {},
                    gapSize = 0.dp,
                    modifier = Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(999.dp)),
                )
            }
        }
    }
}

@Composable
private fun ChildHabitsTab(
    habits: List<HabitGoal>,
    onAddClick: () -> Unit,
    onCheckIn: (String) -> Unit,
    onIncrementProgress: (String, Int) -> Unit,
    onToggleMilestone: (String, String) -> Unit,
    onDelete: (String) -> Unit,
) {
    val today = RoutineEvaluator.todayIsoDate()
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text("Moje návyky a ciele", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = NordicCream)
        TextButton(onClick = onAddClick) {
            Icon(Icons.Rounded.Add, contentDescription = null, tint = NordicGold, modifier = Modifier.size(16.dp))
            Text("Pridať", color = NordicGold)
        }
    }
    if (habits.isEmpty()) {
        EmptyChildCard("Zatiaľ žiadne návyky", "Vytvor si vlastný dobrý návyk alebo cieľ (napr. Čítanie 15 minút) a zbieraj Coins!")
    } else {
        habits.forEach { habit ->
            val doneToday = today in habit.completedDates
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(NordicSurface, RoundedCornerShape(14.dp))
                    .border(1.dp, if (doneToday) NordicSuccess.copy(alpha = 0.55f) else NordicBorder, RoundedCornerShape(14.dp))
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(habit.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                            StatusPill(habit.kind.labelSk, if (habit.kind == HabitKind.GOAL) NordicPurple else NordicGold)
                            if (habit.createdBy == CreatedByRole.PARENT) {
                                StatusPill("Od rodiča", NordicSuccess)
                            }
                        }
                        if (habit.valuationStatus == ValuationStatus.PENDING_PARENT_VALUATION) {
                            Text("Čaká na ohodnotenie rodiča", style = MaterialTheme.typography.labelSmall, color = NordicOrange)
                        } else if (habit.valuationStatus == ValuationStatus.TRACKING_ONLY) {
                            Text("Len sledovanie", style = MaterialTheme.typography.labelSmall, color = NordicMuted)
                        }
                        if (!habit.parentNote.isNullOrBlank()) {
                            Text(habit.parentNote, style = MaterialTheme.typography.bodySmall, color = NordicMuted)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Rounded.Whatshot, contentDescription = null, tint = NordicOrange, modifier = Modifier.size(14.dp))
                            Text("${habit.streakDays} dní · +${habit.rewardXp} XP · +${habit.effectiveRewardCoins} Time Gems", style = MaterialTheme.typography.labelSmall, color = NordicGoldBright)
                        }
                    }
                    if (habit.createdBy == CreatedByRole.CHILD) {
                        IconButton(onClick = { onDelete(habit.id) }) {
                            Icon(Icons.Rounded.DeleteOutline, contentDescription = "Odstrániť", tint = NordicMuted, modifier = Modifier.size(18.dp))
                        }
                    }
                }

                // Deep tracking for COUNTER / TIMER_MINUTES
                if (habit.trackingMode == HabitTrackingMode.COUNTER || habit.trackingMode == HabitTrackingMode.TIMER_MINUTES) {
                    val target = habit.targetCount.coerceAtLeast(1)
                    val ratio = (habit.progressToday.toFloat() / target.toFloat()).coerceIn(0f, 1f)
                    val unit = habit.unitLabel.ifBlank { if (habit.trackingMode == HabitTrackingMode.TIMER_MINUTES) "min" else "×" }
                    val step = if (habit.trackingMode == HabitTrackingMode.TIMER_MINUTES) 5 else 1
                    LinearProgressIndicator(
                        progress = { ratio },
                        color = NordicGold,
                        trackColor = NordicBorder,
                        drawStopIndicator = {},
                        gapSize = 0.dp,
                        modifier = Modifier.fillMaxWidth().height(7.dp).clip(RoundedCornerShape(999.dp)),
                    )
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("${habit.progressToday} / $target $unit", style = MaterialTheme.typography.labelMedium, color = NordicCream)
                        OutlinedButton(onClick = { onIncrementProgress(habit.id, step) }) {
                            Text("+$step $unit", color = NordicGold, fontWeight = FontWeight.Bold)
                        }
                    }
                }

                // Goal milestones checklist
                if (habit.milestones.isNotEmpty()) {
                    habit.milestones.forEach { ms ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (ms.done) NordicSuccess.copy(alpha = 0.14f) else NordicSurfaceElevated)
                                .clickable { onToggleMilestone(habit.id, ms.id) }
                                .padding(horizontal = 10.dp, vertical = 7.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(ms.title, style = MaterialTheme.typography.bodySmall, color = NordicCream)
                            if (ms.done) Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = NordicSuccess, modifier = Modifier.size(16.dp))
                        }
                    }
                }

                // 7-day progress dots + 1-tap check-in
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    listOf("P", "U", "S", "Š", "P", "S", "N").forEachIndexed { idx, letter ->
                        val filled = idx < (habit.completedDates.size.coerceAtMost(7))
                        Box(
                            modifier = Modifier.size(26.dp).clip(CircleShape).background(if (filled) NordicSuccess else NordicSurfaceElevated),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(letter, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = if (filled) NordicCarbon else NordicMuted)
                        }
                    }
                    Spacer(Modifier.weight(1f))
                    Button(
                        onClick = { onCheckIn(habit.id) },
                        enabled = !doneToday,
                        colors = ButtonDefaults.buttonColors(containerColor = NordicSuccess, contentColor = NordicCarbon),
                    ) { Text(if (doneToday) "Splnené" else "Hotovo!", fontWeight = FontWeight.Bold) }
                }
            }
        }
    }
}

@Composable
private fun ChildCosmeticsShopTab(
    avatar: HeroAvatarConfig,
    heroName: String,
    level: Int,
    streakDays: Int,
    cosmeticGems: Int,
    onSelectClass: (HeroClass) -> Unit,
    onBuy: (String) -> Unit,
    onEquip: (CosmeticItem) -> Unit,
) {
    var selectedSlot by remember { mutableStateOf<CosmeticSlot?>(null) }

    HeroAvatarCard(heroName = heroName, level = level, streakDays = streakDays, avatar = avatar)

    // Hero Class picker
    Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        HeroClass.entries.forEach { cls ->
            FilterChip(
                selected = avatar.baseClass == cls,
                onClick = { onSelectClass(cls) },
                label = { Text(cls.labelSk) },
                colors = FilterChipDefaults.filterChipColors(selectedContainerColor = NordicGold, selectedLabelColor = NordicCarbon),
            )
        }
    }

    // Slot filters
    Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        FilterChip(selected = selectedSlot == null, onClick = { selectedSlot = null }, label = { Text("Všetko") })
        CosmeticSlot.entries.forEach { slot ->
            FilterChip(
                selected = selectedSlot == slot,
                onClick = { selectedSlot = slot },
                label = { Text(slot.labelSk) },
                colors = FilterChipDefaults.filterChipColors(selectedContainerColor = NordicPurple, selectedLabelColor = NordicCarbon),
            )
        }
    }

    val items = if (selectedSlot == null) CosmeticCatalog.ALL else CosmeticCatalog.bySlot(selectedSlot!!)
    items.forEach { item ->
        val owned = item.id in avatar.ownedCosmeticIds
        val equipped = when (item.slot) {
            CosmeticSlot.HAT -> avatar.equippedHat == item.id
            CosmeticSlot.OUTFIT -> avatar.equippedOutfit == item.id
            CosmeticSlot.PET -> avatar.equippedPet == item.id
            CosmeticSlot.AURA -> avatar.equippedAura == item.id
        }
        val canAfford = cosmeticGems >= item.costCoins
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(NordicSurface, RoundedCornerShape(16.dp))
                .border(1.dp, if (equipped) NordicSuccess else NordicBorder, RoundedCornerShape(16.dp))
                .padding(14.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.weight(1f)) {
                Box(
                    modifier = Modifier
                        .size(64.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(NordicCarbon)
                        .border(1.dp, Color(item.colorHex).copy(alpha = 0.45f), RoundedCornerShape(14.dp))
                        .padding(4.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    PixelSpriteCanvas(
                        sprite = PixelArtCatalog.spriteForCosmetic(item.id),
                        modifier = Modifier.size(56.dp),
                    )
                }
                Column {
                    Text(item.nameSk, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                    Text(
                        text = if (owned) item.perkLabelSk.ifBlank { item.slot.labelSk } else "🪙 ${item.costCoins} · ${item.perkLabelSk}",
                        style = MaterialTheme.typography.labelSmall,
                        color = if (owned) NordicSuccess else NordicPurple,
                    )
                }
            }
            when {
                equipped -> StatusPill("Používaš", NordicSuccess)
                owned -> OutlinedButton(onClick = { onEquip(item) }) { Text("Nasadiť", color = NordicGold) }
                else -> Button(
                    onClick = { onBuy(item.id) },
                    enabled = canAfford,
                    colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
                ) { Text("Kúpiť", fontWeight = FontWeight.Bold) }
            }
        }
    }
}

@Composable
private fun ChildQuestsTab(quests: List<QuestItem>, onOpenQuest: (QuestItem) -> Unit) {
    if (quests.isEmpty()) {
        EmptyChildCard("Žiadne nové úlohy", "Keď rodič pridá úlohu, uvidíš ju tu.")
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
                    .clip(RoundedCornerShape(14.dp))
                    .background(NordicSurface)
                    .border(1.dp, accent.copy(alpha = 0.45f), RoundedCornerShape(14.dp))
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
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    RewardChip("+${quest.rewardXp} XP", Icons.Rounded.Star, NordicGoldBright)
                    RewardChip("+${quest.rewardCoins} Time Gems", Icons.Rounded.MonetizationOn, NordicPurple)
                    if (quest.rewardMinutes > 0) RewardChip("+${quest.rewardMinutes}m", Icons.Rounded.HourglassTop, NordicSuccess)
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

@Composable
private fun ChildRewardsTab(rewards: List<RewardItem>, coins: Int, onRedeem: (String) -> Unit) {
    if (rewards.isEmpty()) {
        EmptyChildCard("Žiadne odmeny", "Zbieraj Time Gems — rodič ti sem čoskoro pridá super odmeny.")
    } else {
        rewards.forEach { reward ->
            val canAfford = coins >= reward.costCoins
            Row(
                modifier = Modifier.fillMaxWidth().background(NordicSurface, RoundedCornerShape(14.dp)).border(1.dp, NordicBorder, RoundedCornerShape(14.dp)).padding(16.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(reward.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                    Text("💎 ${reward.costCoins} Time Gems" + if (reward.bonusMinutes > 0) " · +${reward.bonusMinutes} min" else "", style = MaterialTheme.typography.labelMedium, color = NordicPurple)
                }
                Button(onClick = { onRedeem(reward.id) }, enabled = canAfford, colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon)) {
                    Text("Vymeniť", fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

@Composable
private fun CreateChildHabitDialog(onDismiss: () -> Unit, onSave: (String, HabitKind) -> Unit) {
    var title by remember { mutableStateOf("") }
    var kind by remember { mutableStateOf(HabitKind.HABIT) }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = NordicSurface,
        title = { Text("Môj návyk / cieľ", color = NordicCream, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Názov") }, placeholder = { Text("napr. Čítať 15 minút") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    HabitKind.entries.forEach { k ->
                        FilterChip(selected = kind == k, onClick = { kind = k }, label = { Text(k.labelSk) })
                    }
                }
            }
        },
        confirmButton = {
            Button(onClick = { onSave(title.trim(), kind) }, enabled = title.trim().isNotEmpty(), colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon)) {
                Text("Pridať", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Zrušiť", color = NordicMuted) } },
    )
}

@Composable
private fun QuestProofDialog(quest: QuestItem, onDismiss: () -> Unit, onSubmit: (String?) -> Unit) {
    var selectedPhotoUri by remember { mutableStateOf(quest.photoUri) }
    val canSubmit = QuestSubmissionValidator.canSubmit(quest.requiresPhotoProof, selectedPhotoUri)
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = NordicSurface,
        title = { Text(quest.title, color = NordicCream, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (quest.requiresPhotoProof) {
                    Text(
                        text = if (selectedPhotoUri.isNullOrBlank()) QuestSubmissionValidator.HINT_PHOTO_REQUIRED_SK else "Super! Fotka je pripravená.",
                        style = MaterialTheme.typography.bodySmall,
                        color = if (selectedPhotoUri.isNullOrBlank()) NordicOrange else NordicSuccess,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
                PhotoProofPicker(photoUri = selectedPhotoUri, onPhotoSelected = { selectedPhotoUri = it })
                if (quest.requiresPhotoProof && !canSubmit) {
                    Text(QuestSubmissionValidator.SUBMIT_BLOCKED_SK, style = MaterialTheme.typography.labelSmall, color = NordicOrange)
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { onSubmit(selectedPhotoUri) },
                enabled = canSubmit,
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon, disabledContainerColor = NordicSurfaceElevated, disabledContentColor = NordicMuted),
            ) { Text("Odoslať úlohu", fontWeight = FontWeight.Bold) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Zavrieť", color = NordicMuted) } },
    )
}

@Composable
private fun ParentPinDialog(expectedPin: String, onDismiss: () -> Unit, onVerified: () -> Unit) {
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
                    onValueChange = { pin = it.filter(Char::isDigit).take(6); wrong = false },
                    label = { Text("PIN") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                    visualTransformation = PasswordVisualTransformation(),
                    modifier = Modifier.fillMaxWidth(),
                )
                if (wrong) Text("Nesprávny PIN.", style = MaterialTheme.typography.bodySmall, color = NordicOrange)
            }
        },
        confirmButton = {
            Button(onClick = { if (pin == expectedPin) onVerified() else wrong = true }, colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon)) {
                Text("Odomknúť", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Zrušiť", color = NordicMuted) } },
    )
}

@Composable
private fun EmptyChildCard(title: String, message: String, actionLabel: String? = null, onAction: (() -> Unit)? = null) {
    Column(modifier = Modifier.fillMaxWidth().background(NordicSurface, RoundedCornerShape(14.dp)).border(1.dp, NordicBorder, RoundedCornerShape(14.dp)).padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
        Text(message, style = MaterialTheme.typography.bodySmall, color = NordicMuted)
        if (actionLabel != null && onAction != null) {
            Button(onClick = onAction, colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon)) {
                Text(actionLabel, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
private fun RewardChip(label: String, icon: ImageVector, color: Color) {
    Row(modifier = Modifier.background(color.copy(alpha = 0.14f), RoundedCornerShape(999.dp)).padding(horizontal = 8.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(14.dp))
        Text(label, style = MaterialTheme.typography.labelSmall, color = color, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun StatusPill(text: String, color: Color) {
    Box(modifier = Modifier.background(color.copy(alpha = 0.16f), RoundedCornerShape(999.dp)).padding(horizontal = 10.dp, vertical = 4.dp)) {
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

@Composable
private fun RequestMoreTimeDialog(
    appRules: List<AppRule>,
    initialPackageName: String?,
    onDismiss: () -> Unit,
    onSubmit: (targetPackageName: String?, targetAppLabel: String?, requestedMinutes: Int, message: String) -> Unit,
) {
    var selectedPkg by remember(initialPackageName) { mutableStateOf(initialPackageName) }
    var minutesValue by remember { mutableStateOf(15f) }
    var message by remember { mutableStateOf("") }
    val selectedMinutes = ((minutesValue / 5f).toInt() * 5).coerceIn(5, 120)

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = NordicSurface,
        title = {
            Text(
                text = "Požiadať o viac času",
                color = NordicCream,
                fontWeight = FontWeight.Bold,
            )
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(
                    text = "Na čo potrebuješ viac času?",
                    style = MaterialTheme.typography.labelLarge,
                    color = NordicGoldBright,
                    fontWeight = FontWeight.SemiBold,
                )
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    FilterChip(
                        selected = selectedPkg == null,
                        onClick = { selectedPkg = null },
                        label = { Text("Denný limit") },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = NordicGold,
                            selectedLabelColor = NordicCarbon,
                            labelColor = NordicCream,
                        ),
                    )
                    appRules.forEach { rule ->
                        FilterChip(
                            selected = selectedPkg == rule.packageName,
                            onClick = { selectedPkg = rule.packageName },
                            label = { Text(rule.label, maxLines = 1) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = NordicGold,
                                selectedLabelColor = NordicCarbon,
                                labelColor = NordicCream,
                            ),
                        )
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "Koľko minút si prosíš?",
                        style = MaterialTheme.typography.labelLarge,
                        color = NordicGoldBright,
                        fontWeight = FontWeight.SemiBold,
                    )
                    Text(
                        text = "+$selectedMinutes min",
                        style = MaterialTheme.typography.labelLarge,
                        color = NordicPurple,
                        fontWeight = FontWeight.Bold,
                    )
                }
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    listOf(15, 30, 60).forEach { preset ->
                        FilterChip(
                            selected = selectedMinutes == preset,
                            onClick = { minutesValue = preset.toFloat() },
                            label = { Text("+$preset min") },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = NordicPurple,
                                selectedLabelColor = NordicCarbon,
                                labelColor = NordicCream,
                            ),
                        )
                    }
                }
                Slider(
                    value = minutesValue,
                    onValueChange = { minutesValue = it },
                    valueRange = 5f..120f,
                    steps = 22,
                    colors = SliderDefaults.colors(thumbColor = NordicGold, activeTrackColor = NordicGold),
                )
                OutlinedTextField(
                    value = message,
                    onValueChange = { message = it },
                    label = { Text("Správa pre rodiča") },
                    placeholder = { Text("napr. Chcem dokončiť úlohu") },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val targetLabel = if (selectedPkg == null) {
                        "Denný limit"
                    } else {
                        appRules.firstOrNull { it.packageName == selectedPkg }?.label ?: "Aplikácia"
                    }
                    onSubmit(selectedPkg, targetLabel, selectedMinutes, message.trim())
                },
                colors = ButtonDefaults.buttonColors(
                    containerColor = NordicGold,
                    contentColor = NordicCarbon,
                ),
            ) {
                Text("Odoslať žiadosť", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Zrušiť", color = NordicMuted)
            }
        },
    )
}
