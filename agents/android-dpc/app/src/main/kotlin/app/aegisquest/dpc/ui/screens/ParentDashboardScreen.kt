package app.aegisquest.dpc.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ChildCare
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Dashboard
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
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
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.aegisquest.dpc.BuildConfig
import app.aegisquest.dpc.crypto.DeveloperModeGate
import app.aegisquest.dpc.crypto.TapUnlockDetector
import app.aegisquest.dpc.crypto.TotpAuthenticator
import app.aegisquest.dpc.crypto.UnlockAttemptGuard
import app.aegisquest.dpc.crypto.UnlockResult
import app.aegisquest.dpc.domain.AppCategory
import app.aegisquest.dpc.domain.AppRule
import app.aegisquest.dpc.domain.CategoryLimit
import app.aegisquest.dpc.domain.ChildProfile
import app.aegisquest.dpc.domain.CreatedByRole
import app.aegisquest.dpc.domain.DeviceRole
import app.aegisquest.dpc.domain.FamilyAlert
import app.aegisquest.dpc.domain.FamilyState
import app.aegisquest.dpc.domain.GeofenceZone
import app.aegisquest.dpc.domain.HabitGoal
import app.aegisquest.dpc.domain.HabitKind
import app.aegisquest.dpc.domain.HolidayEntry
import app.aegisquest.dpc.domain.ParentAuditEntry
import app.aegisquest.dpc.domain.QuestItem
import app.aegisquest.dpc.domain.QuestStatus
import app.aegisquest.dpc.domain.RemainingTimeTier
import app.aegisquest.dpc.domain.RewardItem
import app.aegisquest.dpc.domain.Routine
import app.aegisquest.dpc.domain.ValuationStatus
import app.aegisquest.dpc.domain.WebFilterPolicy
import app.aegisquest.dpc.domain.computeRemainingTimeTier
import app.aegisquest.dpc.guard.LiveScreenTimeMeter
import app.aegisquest.dpc.ui.components.ScreenTimeRing
import app.aegisquest.dpc.ui.components.aegisPressScale
import app.aegisquest.dpc.ui.components.animatedCounterInt
import app.aegisquest.dpc.ui.components.formatRelativeTimeSk
import app.aegisquest.dpc.ui.components.normalizeDomainInput
import app.aegisquest.dpc.ui.components.rememberDecodedBitmap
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
import app.aegisquest.dpc.ui.theme.ThemePreference

private val WEB_SERVICE_PRESETS = listOf(
    "tiktok" to "TikTok",
    "youtube" to "YouTube",
    "instagram" to "Instagram",
    "roblox" to "Roblox",
    "discord" to "Discord",
    "gaming_web" to "Webové hry",
    "adult_18" to "18+ obsah",
)

/**
 * Apple-HIG Spacious Nordic Carbon & Gold Parent Dashboard.
 * 4 clean bottom tabs:
 *   0 = Prehľad (Overview + Time Gauge + Web Shield toggle)
 *   1 = Aplikácie (Segmented: Aplikácie | Webové filtre)
 *   2 = Rutiny (Unified Geofencing + Time + Days + Quests/Coins)
 *   3 = Úlohy (Segmented: Úlohy | Schválenia (N) | Odmeny)
 *   4 = Nastavenia (opened via top-right Gear icon)
 */
@Composable
fun ParentDashboardScreen(
    state: FamilyState,
    deviceRole: DeviceRole = DeviceRole.CHILD_DEVICE,
    hasMapsKey: Boolean,
    accessibilityGuardConnected: Boolean,
    vpnActive: Boolean,
    vpnBlockedCount: Long,
    lastBlockedDomain: String?,
    activeRoutinesCount: Int,
    tamperEvents: List<String>,
    onSelectChild: (String) -> Unit,
    onAddChild: (name: String, age: Int) -> Unit,
    onAdjustDailyLimit: (childId: String, deltaMinutes: Int) -> Unit,
    onToggleAppBlocked: (packageName: String) -> Unit,
    onUpdateAppLimit: (packageName: String, newLimitMinutes: Int, unlimited: Boolean) -> Unit,
    onChangeAppCategory: (packageName: String, category: AppCategory) -> Unit,
    onUpdateCategoryLimit: (CategoryLimit) -> Unit,
    onAutoCategorizeApps: () -> Unit,
    onScanInstalledApps: () -> Unit,
    onOpenAccessibilitySettings: () -> Unit,
    onTestBlockApp: (packageName: String) -> Unit,
    onToggleWebShield: (Boolean) -> Unit,
    onToggleWebService: (serviceId: String) -> Unit,
    onAddBlockedDomain: (domain: String) -> Unit,
    onRemoveBlockedDomain: (domain: String) -> Unit,
    onToggleRoutine: (String) -> Unit,
    onSaveRoutine: (Routine) -> Unit,
    onDeleteRoutine: (String) -> Unit,
    onSyncHolidays: (String) -> Unit,
    onAddCustomVacation: (HolidayEntry) -> Unit,
    onAddGeofence: (GeofenceZone) -> Unit,
    onDeleteGeofence: (id: String) -> Unit,
    onCreateQuest: (title: String, description: String, rewardXp: Int, rewardCoins: Int, rewardMinutes: Int, requiresPhotoProof: Boolean) -> Unit,
    onApproveQuest: (questId: String) -> Unit,
    onRejectQuest: (questId: String) -> Unit,
    onApproveTimeRequest: (alertId: String) -> Unit = {},
    onRejectTimeRequest: (alertId: String) -> Unit = {},
    onCreateReward: (title: String, costCoins: Int, bonusMinutes: Int) -> Unit,
    onAddStarterPack: () -> Unit = {},
    onUpdateReward: (reward: RewardItem) -> Unit = {},
    onDeleteReward: (rewardId: String) -> Unit = {},
    developerMode: Boolean = false,
    onToggleDeveloperMode: (Boolean) -> Unit = {},
    themePreference: ThemePreference = ThemePreference.SYSTEM,
    onChangeThemePreference: (ThemePreference) -> Unit = {},
    devAuthUid: String = "",
    devAuthEmail: String = "",
    devFirestoreStatus: String = "IDLE",
    devLastPullAtMs: Long = 0L,
    devLastPushAtMs: Long = 0L,
    devLastSyncError: String? = null,
    devPingResult: String? = null,
    onTestSyncPing: () -> Unit = {},
    onSendParentMessage: (childId: String, text: String) -> Unit = { _, _ -> },
    onGrantCoins: (childId: String, amount: Int) -> Unit = { _, _ -> },
    onAddCoParent: (email: String) -> Unit = {},
    onRemoveCoParent: (email: String) -> Unit = {},
    onCreateParentHabit: (childId: String, title: String, note: String, kind: HabitKind, rewardXp: Int, rewardCoins: Int) -> Unit = { _, _, _, _, _, _ -> },
    onValuateHabit: (habitId: String, rewardCoins: Int, trackingOnly: Boolean) -> Unit = { _, _, _ -> },
    onDeleteParentHabit: (habitId: String) -> Unit = {},
    onUpdatePin: (newPin: String) -> Unit,
    onSwitchToChildMode: () -> Unit,
    onOpenShieldWizard: () -> Unit,
    onExportGdpr: () -> Unit,
    onDeleteGdpr: () -> Unit,
    onSignOut: () -> Unit,
) {
    var selectedTab by remember { mutableIntStateOf(0) }
    var appsSegment by remember { mutableIntStateOf(0) } // 0 = Aplikácie, 1 = Webové filtre
    var questsSegment by remember { mutableIntStateOf(0) } // 0 = Úlohy, 1 = Návyky, 2 = Schválenia, 3 = Odmeny
    var showAddQuestDialog by remember { mutableStateOf(false) }
    var showAddHabitDialog by remember { mutableStateOf(false) }
    var showAddRewardDialog by remember { mutableStateOf(false) }
    var editingReward by remember { mutableStateOf<RewardItem?>(null) }
    var showAddChildDialog by remember { mutableStateOf(false) }
    var showDeleteConfirm by remember { mutableStateOf(false) }
    var zoomedPhotoUri by remember { mutableStateOf<String?>(null) }
    var categoryPickerApp by remember { mutableStateOf<AppRule?>(null) }

    val selectedChild = state.selectedChild
    val pendingQuests = state.quests.filter { it.status == QuestStatus.PENDING_APPROVAL }
    val pendingValuations = state.habits.filter { it.valuationStatus == ValuationStatus.PENDING_PARENT_VALUATION }
    val pendingTimeRequests = state.alerts.filter { it.kind == "TIME_REQUEST" && !it.resolved }
    val totalPending = pendingQuests.size + pendingValuations.size + pendingTimeRequests.size

    Scaffold(
        containerColor = NordicCarbon,
        bottomBar = {
            NavigationBar(containerColor = NordicSurface) {
                ParentNavItem(selectedTab == 0, "Prehľad", Icons.Rounded.Dashboard) { selectedTab = 0 }
                ParentNavItem(selectedTab == 1, "Limity", Icons.Rounded.Apps) { selectedTab = 1 }
                ParentNavItem(selectedTab == 2, "Rutiny", Icons.Rounded.Schedule) { selectedTab = 2 }
                ParentNavItem(
                    selected = selectedTab == 3,
                    label = if (totalPending > 0) "Úlohy ($totalPending)" else "Úlohy",
                    icon = Icons.Rounded.EmojiEvents,
                ) { selectedTab = 3 }
            }
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            // Clean Spacious Header
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(NordicSurface)
                    .padding(horizontal = 20.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = state.familyName.ifBlank { "AegisQuest" },
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = NordicCream,
                    )
                    Text(
                        text = state.parentEmail.ifBlank { "Rodičovský prehľad" },
                        style = MaterialTheme.typography.labelSmall,
                        color = NordicMuted,
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                    if (deviceRole != DeviceRole.PARENT_ONLY_DEVICE) {
                        IconButton(onClick = onSwitchToChildMode) {
                            Icon(Icons.Rounded.ChildCare, contentDescription = "Detský režim", tint = NordicPurple)
                        }
                    }
                    IconButton(onClick = { selectedTab = 4 }) {
                        Icon(
                            Icons.Rounded.Settings,
                            contentDescription = "Nastavenia",
                            tint = if (selectedTab == 4) NordicGoldBright else NordicMuted,
                        )
                    }
                }
            }

            if (selectedTab == 2) {
                RoutinesScreen(
                    routines = state.routines,
                    appRules = state.appRules,
                    geofences = state.geofences,
                    countryCode = state.countryCode,
                    holidays = state.holidays,
                    hasMapsKey = hasMapsKey,
                    onToggleRoutine = onToggleRoutine,
                    onSaveRoutine = onSaveRoutine,
                    onDeleteRoutine = onDeleteRoutine,
                    onSyncHolidays = onSyncHolidays,
                    onAddCustomVacation = onAddCustomVacation,
                    onAddGeofence = onAddGeofence,
                    onDeleteGeofence = onDeleteGeofence,
                )
            } else {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState())
                        .padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    if (state.children.isNotEmpty() && selectedTab != 4) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            state.children.forEach { c ->
                                FilterChip(
                                    selected = c.id == selectedChild?.id,
                                    onClick = { onSelectChild(c.id) },
                                    label = { Text(c.name) },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = NordicGold,
                                        selectedLabelColor = NordicCarbon,
                                        labelColor = NordicCream,
                                    ),
                                )
                            }
                            FilterChip(
                                selected = false,
                                onClick = { showAddChildDialog = true },
                                label = { Text("+ Dieťa") },
                                colors = FilterChipDefaults.filterChipColors(labelColor = NordicGold),
                            )
                        }
                    }

                    when (selectedTab) {
                        0 -> ParentOverviewTab(
                            child = selectedChild,
                            deviceRole = deviceRole,
                            pendingCount = pendingQuests.size,
                            pendingTimeRequests = pendingTimeRequests,
                            activeRoutinesCount = activeRoutinesCount,
                            webShieldEnabled = state.webFilter.enabled && vpnActive,
                            vpnBlockedCount = vpnBlockedCount,
                            auditLog = state.auditLog,
                            onApproveTimeRequest = onApproveTimeRequest,
                            onRejectTimeRequest = onRejectTimeRequest,
                            onToggleWebShield = onToggleWebShield,
                            onAdjustLimit = { delta -> selectedChild?.let { onAdjustDailyLimit(it.id, delta) } },
                            onGrantCoins = { amt -> selectedChild?.let { onGrantCoins(it.id, amt) } },
                            onAddChild = { showAddChildDialog = true },
                            onOpenApprovals = {
                                questsSegment = 2
                                selectedTab = 3
                            },
                            onOpenRoutines = { selectedTab = 2 },
                            onSendMessage = { msg ->
                                selectedChild?.let { onSendParentMessage(it.id, msg) }
                            },
                            onSwitchToChild = onSwitchToChildMode,
                        )

                        1 -> {
                            SegmentedPillRow(
                                options = listOf("Aplikácie", "Webové filtre"),
                                selectedIndex = appsSegment,
                                onSelect = { appsSegment = it },
                            )
                            if (appsSegment == 0) {
                                ParentAppsSubTab(
                                    appRules = state.appRules,
                                    categoryLimits = state.categoryLimits,
                                    accessibilityGuardConnected = accessibilityGuardConnected,
                                    onScanInstalledApps = onScanInstalledApps,
                                    onAutoCategorize = onAutoCategorizeApps,
                                    onOpenAccessibility = onOpenAccessibilitySettings,
                                    onToggleAppBlocked = onToggleAppBlocked,
                                    onUpdateAppLimit = onUpdateAppLimit,
                                    onUpdateCategoryLimit = onUpdateCategoryLimit,
                                    onPickCategory = { categoryPickerApp = it },
                                    onTestBlockApp = onTestBlockApp,
                                )
                            } else {
                                ParentWebFiltersSubTab(
                                    webFilter = state.webFilter,
                                    vpnActive = vpnActive,
                                    vpnBlockedCount = vpnBlockedCount,
                                    lastBlockedDomain = lastBlockedDomain,
                                    onToggleWebShield = onToggleWebShield,
                                    onToggleService = onToggleWebService,
                                    onAddDomain = onAddBlockedDomain,
                                    onRemoveDomain = onRemoveBlockedDomain,
                                )
                            }
                        }

                        3 -> {
                            SegmentedPillRow(
                                options = listOf(
                                    "Úlohy",
                                    "Návyky",
                                    if (pendingQuests.isNotEmpty()) "Schvál. (${pendingQuests.size})" else "Schvál.",
                                    "Odmeny",
                                ),
                                selectedIndex = questsSegment,
                                onSelect = { questsSegment = it },
                            )
                            when (questsSegment) {
                                0 -> QuestsListSubTab(state.quests) { showAddQuestDialog = true }
                                1 -> ParentHabitsSubTab(
                                    habits = state.habits,
                                    onAddClick = { showAddHabitDialog = true },
                                    onDelete = onDeleteParentHabit,
                                )
                                2 -> ApprovalsSubTab(
                                    pendingQuests = pendingQuests,
                                    pendingValuations = pendingValuations,
                                    alerts = state.alerts,
                                    onApprove = onApproveQuest,
                                    onReject = onRejectQuest,
                                    onApproveTimeRequest = onApproveTimeRequest,
                                    onRejectTimeRequest = onRejectTimeRequest,
                                    onValuateHabit = onValuateHabit,
                                ) { zoomedPhotoUri = it }
                                3 -> RewardsListSubTab(
                                    rewards = state.rewards,
                                    onAddRewardClick = { showAddRewardDialog = true },
                                    onAddStarterPack = onAddStarterPack,
                                    onEditReward = { editingReward = it },
                                    onDeleteReward = onDeleteReward,
                                )
                            }
                        }

                        4 -> ParentSettingsTab(
                            deviceRole = deviceRole,
                            familyId = state.familyId,
                            parentEmail = state.parentEmail,
                            coParentEmails = state.coParentEmails,
                            totpSecret = state.totpSecret,
                            tamperEvents = tamperEvents,
                            developerMode = developerMode,
                            onToggleDeveloperMode = onToggleDeveloperMode,
                            themePreference = themePreference,
                            onChangeThemePreference = onChangeThemePreference,
                            devAuthUid = devAuthUid,
                            devAuthEmail = devAuthEmail,
                            devFirestoreStatus = devFirestoreStatus,
                            devLastPullAtMs = devLastPullAtMs,
                            devLastPushAtMs = devLastPushAtMs,
                            devLastSyncError = devLastSyncError,
                            devPingResult = devPingResult,
                            onTestSyncPing = onTestSyncPing,
                            onAddCoParent = onAddCoParent,
                            onRemoveCoParent = onRemoveCoParent,
                            onOpenShieldWizard = onOpenShieldWizard,
                            onExportGdpr = onExportGdpr,
                            onDeleteGdprClick = { showDeleteConfirm = true },
                            onSignOut = onSignOut,
                        )
                    }
                }
            }
        }
    }

    categoryPickerApp?.let { rule ->
        AlertDialog(
            onDismissRequest = { categoryPickerApp = null },
            containerColor = NordicSurface,
            title = { Text("Kategória: ${rule.label}", color = NordicCream, fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    AppCategory.entries.forEach { cat ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(if (rule.appCategory == cat) NordicGold.copy(alpha = 0.2f) else NordicSurfaceElevated)
                                .clickable {
                                    onChangeAppCategory(rule.packageName, cat)
                                    categoryPickerApp = null
                                }
                                .padding(14.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(cat.labelSk, color = NordicCream, fontWeight = FontWeight.SemiBold)
                            Text(
                                text = if (cat.defaultDailyMinutes < 0) "Bez limitu" else "${cat.defaultDailyMinutes}m",
                                style = MaterialTheme.typography.labelSmall,
                                color = NordicMuted,
                            )
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { categoryPickerApp = null }) { Text("Zavrieť", color = NordicGold) }
            },
        )
    }

    if (showAddQuestDialog) {
        AddQuestDialog(
            onDismiss = { showAddQuestDialog = false },
            onSave = { title, desc, xp, coins, mins, requiresPhoto ->
                onCreateQuest(title, desc, xp, coins, mins, requiresPhoto)
                showAddQuestDialog = false
            },
        )
    }
    if (showAddHabitDialog) {
        AddParentHabitDialog(
            onDismiss = { showAddHabitDialog = false },
            onSave = { title, note, kind, xp, coins ->
                selectedChild?.let { onCreateParentHabit(it.id, title, note, kind, xp, coins) }
                showAddHabitDialog = false
            },
        )
    }
    if (showAddRewardDialog) {
        RewardEditorDialog(
            initial = null,
            onDismiss = { showAddRewardDialog = false },
            onSave = { title, _, cost, mins ->
                onCreateReward(title, cost, mins)
                showAddRewardDialog = false
            },
        )
    }
    editingReward?.let { reward ->
        RewardEditorDialog(
            initial = reward,
            onDismiss = { editingReward = null },
            onSave = { title, description, cost, mins ->
                onUpdateReward(
                    reward.copy(
                        title = title,
                        description = description,
                        costCoins = cost,
                        bonusMinutes = mins,
                    ),
                )
                editingReward = null
            },
        )
    }
    if (showAddChildDialog) {
        AddChildDialog(
            onDismiss = { showAddChildDialog = false },
            onSave = { name, age ->
                onAddChild(name, age)
                showAddChildDialog = false
            },
        )
    }
    if (showDeleteConfirm) {
        AlertDialog(
            onDismissRequest = { showDeleteConfirm = false },
            containerColor = NordicSurface,
            title = { Text("Vymazať všetky údaje?", color = NordicCream, fontWeight = FontWeight.Bold) },
            text = {
                Text(
                    "Táto akcia natrvalo vymaže rodinné údaje, úlohy a nastavenia z tohto zariadenia.",
                    style = MaterialTheme.typography.bodySmall,
                    color = NordicMuted,
                )
            },
            confirmButton = {
                Button(
                    onClick = { showDeleteConfirm = false; onDeleteGdpr() },
                    colors = ButtonDefaults.buttonColors(containerColor = NordicOrange, contentColor = NordicCarbon),
                ) { Text("Vymazať", fontWeight = FontWeight.Bold) }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteConfirm = false }) { Text("Zrušiť", color = NordicMuted) }
            },
        )
    }
    zoomedPhotoUri?.let { uri ->
        val bmp = rememberDecodedBitmap(uri, maxDimension = 1440)
        AlertDialog(
            onDismissRequest = { zoomedPhotoUri = null },
            containerColor = NordicSurface,
            title = { Text("Fotka dôkazu", color = NordicCream, fontWeight = FontWeight.Bold) },
            text = {
                if (bmp != null) {
                    Image(
                        bitmap = bmp,
                        contentDescription = "Fotka dôkazu",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier.fillMaxWidth().height(320.dp).clip(RoundedCornerShape(12.dp)),
                    )
                } else {
                    Text("Fotku sa nepodarilo načítať.", color = NordicMuted)
                }
            },
            confirmButton = { TextButton(onClick = { zoomedPhotoUri = null }) { Text("Zavrieť", color = NordicGold) } },
        )
    }
}

@Composable
private fun SegmentedPillRow(
    options: List<String>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(NordicSurface, RoundedCornerShape(14.dp))
            .padding(4.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        options.forEachIndexed { idx, label ->
            val selected = idx == selectedIndex
            Box(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(10.dp))
                    .background(if (selected) NordicGold else Color.Transparent)
                    .clickable { onSelect(idx) }
                    .padding(vertical = 10.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                    color = if (selected) NordicCarbon else NordicMuted,
                    maxLines = 1,
                )
            }
        }
    }
}

@Composable
private fun androidx.compose.foundation.layout.RowScope.ParentNavItem(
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
                maxLines = 1,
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
private fun ParentOverviewTab(
    child: ChildProfile?,
    deviceRole: DeviceRole,
    pendingCount: Int,
    pendingTimeRequests: List<FamilyAlert>,
    activeRoutinesCount: Int,
    webShieldEnabled: Boolean,
    vpnBlockedCount: Long,
    auditLog: List<ParentAuditEntry>,
    onApproveTimeRequest: (String) -> Unit,
    onRejectTimeRequest: (String) -> Unit,
    onToggleWebShield: (Boolean) -> Unit,
    onAdjustLimit: (Int) -> Unit,
    onGrantCoins: (Int) -> Unit,
    onAddChild: () -> Unit,
    onOpenApprovals: () -> Unit,
    onOpenRoutines: () -> Unit,
    onSendMessage: (String) -> Unit,
    onSwitchToChild: () -> Unit,
) {
    var quickMessage by remember { mutableStateOf("") }

    // Live Time-Request Notification Banner — STRICTLY only on PARENT_ONLY_DEVICE!
    if (deviceRole == DeviceRole.PARENT_ONLY_DEVICE && pendingTimeRequests.isNotEmpty()) {
        pendingTimeRequests.forEach { req ->
            val targetLabel = req.targetAppLabel?.takeIf { it.isNotBlank() } ?: "Denný limit"
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(NordicGold.copy(alpha = 0.14f), RoundedCornerShape(14.dp))
                    .border(1.dp, NordicGold.copy(alpha = 0.6f), RoundedCornerShape(14.dp))
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(
                    text = "${req.title} žiada o +${req.requestedMinutes} min ($targetLabel)",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = NordicGoldBright,
                )
                if (req.message.isNotBlank()) {
                    Text(req.message, style = MaterialTheme.typography.bodySmall, color = NordicCream)
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(
                        onClick = { onRejectTimeRequest(req.id) },
                        modifier = Modifier.weight(1f),
                    ) { Text("Zamietnuť", color = NordicOrange) }
                    Button(
                        onClick = { onApproveTimeRequest(req.id) },
                        colors = ButtonDefaults.buttonColors(containerColor = NordicSuccess, contentColor = NordicCarbon),
                        modifier = Modifier.weight(1f),
                    ) {
                        Text(
                            text = "Schváliť (+${req.requestedMinutes} min)",
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                        )
                    }
                }
            }
        }
    }
    if (child == null) {
        ParentCard {
            Text("Zatiaľ nemáš pridané žiadne dieťa", style = MaterialTheme.typography.titleMedium, color = NordicCream, fontWeight = FontWeight.Bold)
            Text("Pridaj profil dieťaťa pre nastavenie denného času, rutín a ochrany.", style = MaterialTheme.typography.bodySmall, color = NordicMuted)
            Button(
                onClick = onAddChild,
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) {
                Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("Pridať dieťa", fontWeight = FontWeight.Bold)
            }
        }
        return
    }

    val ratio = (child.remainingMinutes.toFloat() / child.dailyLimitMinutes.coerceAtLeast(1).toFloat()).coerceIn(0f, 1f)
    val gaugeColor = when {
        ratio > 0.5f -> NordicSuccess
        ratio >= 0.2f -> NordicGold
        else -> NordicDanger
    }

    ParentCard {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column {
                Text(child.name, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = NordicCream)
                Text(
                    "Vek ${child.age} · Level ${child.level} · 🪙 ${animatedCounterInt(child.cosmeticGems)} Coins · 💎 ${animatedCounterInt(child.coins)} Time Gems",
                    style = MaterialTheme.typography.bodySmall,
                    color = NordicGoldBright,
                )
            }
            if (child.pairingCode.isNotBlank()) {
                Column(horizontalAlignment = Alignment.End) {
                    Text("Kód", style = MaterialTheme.typography.labelSmall, color = NordicMuted)
                    Text(child.pairingCode, style = MaterialTheme.typography.titleMedium, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, color = NordicGold)
                }
            }
        }
        Text(
            text = "${LiveScreenTimeMeter.formatSecondsMmSs(child.remainingSeconds)} zostáva z ${child.effectiveDailyLimitMinutes} min",
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
            color = gaugeColor,
        )
        Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            ScreenTimeRing(
                remainingSeconds = child.remainingSeconds,
                limitMinutes = child.effectiveDailyLimitMinutes,
                size = 152.dp,
                subtitle = "z ${child.effectiveDailyLimitMinutes} min",
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { onAdjustLimit(-15) }, modifier = Modifier.weight(1f).aegisPressScale()) {
                Text("Pauza / -15", color = NordicOrange, maxLines = 1)
            }
            OutlinedButton(onClick = { onAdjustLimit(30) }, modifier = Modifier.weight(1f).aegisPressScale()) {
                Text("+30 min", color = NordicGoldBright, maxLines = 1)
            }
            Button(
                onClick = { onAdjustLimit(15) },
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
                modifier = Modifier.weight(1f).aegisPressScale(),
            ) {
                Text("+15 min", fontWeight = FontWeight.Bold, maxLines = 1)
            }
        }
        if (pendingTimeRequests.isEmpty() && pendingCount == 0) {
            Text(
                text = "Všetko vybavené",
                style = MaterialTheme.typography.labelMedium,
                color = NordicSuccess,
            )
        }
    }

    // 1-Tap Live Web Shield Card
    ParentCard {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.weight(1f)) {
                Icon(Icons.Rounded.Shield, contentDescription = null, tint = if (webShieldEnabled) NordicSuccess else NordicMuted, modifier = Modifier.size(26.dp))
                Column {
                    Text("Ochrana internetu", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                    Text(
                        text = if (webShieldEnabled) "Aktívna · zablokovaných stránok: $vpnBlockedCount" else "Vypnutá — ťukni pre zapnutie",
                        style = MaterialTheme.typography.labelSmall,
                        color = if (webShieldEnabled) NordicSuccess else NordicMuted,
                    )
                }
            }
            Switch(
                checked = webShieldEnabled,
                onCheckedChange = onToggleWebShield,
                colors = SwitchDefaults.colors(checkedThumbColor = NordicCarbon, checkedTrackColor = NordicSuccess),
            )
        }
    }

    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        ParentStatBox("Čaká na schválenie", pendingCount.toString(), if (pendingCount > 0) NordicPurple else NordicSuccess, Modifier.weight(1f).clickable(onClick = onOpenApprovals))
        ParentStatBox("Aktívne rutiny", activeRoutinesCount.toString(), NordicGold, Modifier.weight(1f).clickable(onClick = onOpenRoutines))
    }

    // Quick Parent-to-Child Message Card
    ParentCard {
        Text("Odkaz pre dieťa", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = quickMessage,
                onValueChange = { quickMessage = it },
                label = { Text("Napíš povzbudenie alebo odkaz") },
                singleLine = true,
                modifier = Modifier.weight(1f),
            )
            Button(
                onClick = {
                    if (quickMessage.isNotBlank()) {
                        onSendMessage(quickMessage.trim())
                        quickMessage = ""
                    }
                },
                enabled = quickMessage.isNotBlank(),
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) { Text("Poslať", fontWeight = FontWeight.Bold) }
        }
    }

    // Direct Parent Time Gems Grant (Parent-only currency 💎)
    ParentCard {
        Text("Odmeniť Time Gems od rodiča (💎)", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { onGrantCoins(10) }, modifier = Modifier.weight(1f)) { Text("+10 💎", color = NordicPurple, fontWeight = FontWeight.Bold) }
            Button(
                onClick = { onGrantCoins(25) },
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
                modifier = Modifier.weight(1f),
            ) { Text("+25 💎", fontWeight = FontWeight.Bold) }
        }
    }

    // Multi-Parent Audit Log preview
    if (auditLog.isNotEmpty()) {
        ParentCard {
            Text("História schválení (kto čo povolil)", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
            auditLog.take(5).forEach { entry ->
                Text("• ${entry.summarySk} — ${entry.actorEmail}", style = MaterialTheme.typography.labelSmall, color = NordicMuted)
            }
        }
    }

    if (deviceRole != DeviceRole.PARENT_ONLY_DEVICE) {
        Button(
            onClick = onSwitchToChild,
            colors = ButtonDefaults.buttonColors(containerColor = NordicPurple, contentColor = NordicCarbon),
            modifier = Modifier.fillMaxWidth().height(50.dp),
        ) {
            Icon(Icons.Rounded.ChildCare, contentDescription = null, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(8.dp))
            Text("Prepnúť do detského režimu", fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun ParentAppsSubTab(
    appRules: List<AppRule>,
    categoryLimits: List<CategoryLimit>,
    accessibilityGuardConnected: Boolean,
    onScanInstalledApps: () -> Unit,
    onAutoCategorize: () -> Unit,
    onOpenAccessibility: () -> Unit,
    onToggleAppBlocked: (String) -> Unit,
    onUpdateAppLimit: (String, Int, Boolean) -> Unit,
    onUpdateCategoryLimit: (CategoryLimit) -> Unit,
    onPickCategory: (AppRule) -> Unit,
    onTestBlockApp: (String) -> Unit,
) {
    var searchQuery by remember { mutableStateOf("") }
    var selectedCategory by remember { mutableStateOf<AppCategory?>(null) }

    LaunchedEffect(Unit) {
        if (appRules.isEmpty()) onScanInstalledApps()
    }

    if (!accessibilityGuardConnected) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(NordicOrange.copy(alpha = 0.14f), RoundedCornerShape(16.dp))
                .border(1.dp, NordicOrange.copy(alpha = 0.5f), RoundedCornerShape(16.dp))
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Rounded.WarningAmber, contentDescription = null, tint = NordicOrange, modifier = Modifier.size(20.dp))
                Text("Pre blokovanie aplikácií zapni Strážcu aplikácií", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, color = NordicCream, modifier = Modifier.weight(1f))
            }
            Button(
                onClick = onOpenAccessibility,
                colors = ButtonDefaults.buttonColors(containerColor = NordicOrange, contentColor = NordicCarbon),
            ) { Text("Zapnúť teraz", fontWeight = FontWeight.Bold) }
        }
    }

    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedButton(onClick = onScanInstalledApps, modifier = Modifier.weight(1f)) {
            Icon(Icons.Rounded.Refresh, contentDescription = null, tint = NordicGold, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(4.dp))
            Text("Skenovať", color = NordicGold)
        }
        Button(
            onClick = onAutoCategorize,
            colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            modifier = Modifier.weight(1f),
        ) {
            Icon(Icons.Rounded.Bolt, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(4.dp))
            Text("Roztriediť", fontWeight = FontWeight.Bold)
        }
    }

    OutlinedButton(
        onClick = onAutoCategorize,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Icon(Icons.Rounded.Tune, contentDescription = null, tint = NordicGold, modifier = Modifier.size(16.dp))
        Spacer(Modifier.width(6.dp))
        Text("Použiť odporúčané limity kategórií", color = NordicGoldBright, fontWeight = FontWeight.SemiBold)
    }

    // Category filter pills
    Row(
        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        FilterChip(
            selected = selectedCategory == null,
            onClick = { selectedCategory = null },
            label = { Text("Všetky") },
            colors = FilterChipDefaults.filterChipColors(selectedContainerColor = NordicGold, selectedLabelColor = NordicCarbon),
        )
        AppCategory.entries.forEach { cat ->
            FilterChip(
                selected = selectedCategory == cat,
                onClick = { selectedCategory = if (selectedCategory == cat) null else cat },
                label = { Text(cat.labelSk) },
                colors = FilterChipDefaults.filterChipColors(selectedContainerColor = NordicGold, selectedLabelColor = NordicCarbon),
            )
        }
    }

    // Selected Category Quick Limit Slider + Explicit Confirm
    selectedCategory?.let { cat ->
        val limit = categoryLimits.firstOrNull { it.category == cat } ?: CategoryLimit(cat)
        var isUnlimited by remember(cat, limit.dailyLimitMinutes) {
            mutableStateOf(limit.dailyLimitMinutes < 0)
        }
        var sliderValue by remember(cat, limit.dailyLimitMinutes) {
            mutableStateOf(if (limit.dailyLimitMinutes < 0) 60f else limit.dailyLimitMinutes.coerceIn(15, 240).toFloat())
        }
        val snappedMinutes = ((sliderValue / 15f).toInt() * 15).coerceIn(15, 240)
        ParentCard {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Limit pre ${cat.labelSk}", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                Text(
                    text = if (isUnlimited) "Bez limitu" else "$snappedMinutes min",
                    style = MaterialTheme.typography.labelLarge,
                    color = NordicGoldBright,
                    fontWeight = FontWeight.Bold,
                )
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Bez limitu", style = MaterialTheme.typography.bodySmall, color = NordicCream)
                Switch(
                    checked = isUnlimited,
                    onCheckedChange = { isUnlimited = it },
                    colors = SwitchDefaults.colors(checkedThumbColor = NordicCarbon, checkedTrackColor = NordicSuccess),
                )
            }
            if (!isUnlimited) {
                Slider(
                    value = sliderValue,
                    onValueChange = { sliderValue = it },
                    valueRange = 15f..240f,
                    steps = 14,
                    colors = SliderDefaults.colors(thumbColor = NordicGold, activeTrackColor = NordicGold),
                )
            }
            Button(
                onClick = {
                    onUpdateCategoryLimit(limit.copy(dailyLimitMinutes = if (isUnlimited) -1 else snappedMinutes))
                },
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Potvrdiť", fontWeight = FontWeight.Bold) }
        }
    }

    OutlinedTextField(
        value = searchQuery,
        onValueChange = { searchQuery = it },
        label = { Text("Hľadať aplikáciu") },
        leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null, tint = NordicMuted) },
        singleLine = true,
        modifier = Modifier.fillMaxWidth(),
    )

    val q = searchQuery.trim().lowercase()
    val filtered = appRules.filter { app ->
        (q.isEmpty() || app.label.lowercase().contains(q) || app.category.lowercase().contains(q)) &&
            (selectedCategory == null || app.appCategory == selectedCategory)
    }

    if (filtered.isEmpty()) {
        ParentCard {
            Text("Ťukni na „Skenovať“ pre načítanie aplikácií z telefónu.", style = MaterialTheme.typography.bodySmall, color = NordicMuted)
        }
    } else {
        filtered.forEach { app ->
            val tier = computeRemainingTimeTier(app)
            val barColor = when (tier) {
                RemainingTimeTier.HEALTHY_GREEN -> NordicSuccess
                RemainingTimeTier.CAUTION_GOLD -> NordicGold
                RemainingTimeTier.CRITICAL_RED -> NordicDanger
            }
            val ratio = when {
                app.blocked -> 0f
                app.unlimited -> 1f
                app.dailyCapMinutes <= 0 -> 0f
                else -> (app.remainingMinutes.toFloat() / app.dailyCapMinutes.toFloat()).coerceIn(0f, 1f)
            }
            val isBlocked = app.blocked || (!app.unlimited && app.dailyCapMinutes <= 0)

            ParentCard {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(app.label, style = MaterialTheme.typography.titleSmall, color = NordicCream, fontWeight = FontWeight.Bold)
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = app.appCategory.labelSk,
                                style = MaterialTheme.typography.labelSmall,
                                color = NordicPurple,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(999.dp))
                                    .background(NordicPurple.copy(alpha = 0.14f))
                                    .clickable { onPickCategory(app) }
                                    .padding(horizontal = 8.dp, vertical = 2.dp),
                            )
                            Text(
                                text = when {
                                    app.blocked -> "Blokovaná"
                                    app.unlimited -> "Bez limitu"
                                    else -> "${app.remainingMinutes} / ${app.dailyCapMinutes} min"
                                },
                                style = MaterialTheme.typography.labelSmall,
                                color = barColor,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                        if (app.childSelfCapMinutes != null) {
                            Text(
                                text = "Vlastný limit dieťaťa: ${app.childSelfCapMinutes} min",
                                style = MaterialTheme.typography.labelSmall,
                                color = NordicSuccess,
                            )
                        }
                    }
                    Switch(
                        checked = !app.blocked,
                        onCheckedChange = { onToggleAppBlocked(app.packageName) },
                        colors = SwitchDefaults.colors(
                            checkedThumbColor = NordicCarbon,
                            checkedTrackColor = NordicSuccess,
                            uncheckedThumbColor = NordicCarbon,
                            uncheckedTrackColor = NordicOrange,
                        ),
                    )
                }

                LinearProgressIndicator(
                    progress = { ratio },
                    color = barColor,
                    trackColor = NordicBorder,
                    drawStopIndicator = {},
                    gapSize = 0.dp,
                    modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(999.dp)),
                )

                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    listOf(0 to "0m", 30 to "30m", 60 to "60m", -1 to "Bez limitu").forEach { (preset, label) ->
                        val isSelected = if (preset < 0) app.unlimited else (!app.unlimited && app.dailyCapMinutes == preset)
                        FilterChip(
                            selected = isSelected,
                            onClick = {
                                if (preset < 0) onUpdateAppLimit(app.packageName, 0, true)
                                else onUpdateAppLimit(app.packageName, preset, false)
                            },
                            label = { Text(label, style = MaterialTheme.typography.labelSmall) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = if (preset == 0) NordicOrange else NordicGold,
                                selectedLabelColor = NordicCarbon,
                            ),
                        )
                    }
                }

                if (isBlocked) {
                    OutlinedButton(onClick = { onTestBlockApp(app.packageName) }, modifier = Modifier.fillMaxWidth()) {
                        Text("Otestovať blokovanie", color = NordicGold, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ParentWebFiltersSubTab(
    webFilter: WebFilterPolicy,
    vpnActive: Boolean,
    vpnBlockedCount: Long,
    lastBlockedDomain: String?,
    onToggleWebShield: (Boolean) -> Unit,
    onToggleService: (String) -> Unit,
    onAddDomain: (String) -> Unit,
    onRemoveDomain: (String) -> Unit,
) {
    var domainDraft by remember { mutableStateOf("") }

    ParentCard {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column(modifier = Modifier.weight(1f)) {
                Text("Ochrana internetu", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = NordicCream)
                Text(
                    text = if (vpnActive && webFilter.enabled) {
                        "Aktívna · zablokované pokusy: $vpnBlockedCount"
                    } else {
                        "Zapni pre blokovanie nevhodných stránok"
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = if (vpnActive && webFilter.enabled) NordicSuccess else NordicMuted,
                )
            }
            Switch(
                checked = webFilter.enabled && vpnActive,
                onCheckedChange = onToggleWebShield,
                colors = SwitchDefaults.colors(checkedThumbColor = NordicCarbon, checkedTrackColor = NordicSuccess),
            )
        }
        if (!lastBlockedDomain.isNullOrBlank()) {
            Text("Naposledy zablokované: $lastBlockedDomain", style = MaterialTheme.typography.labelSmall, color = NordicGoldBright)
        }
    }

    ParentCard {
        Text("Rýchle filtre služieb", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            WEB_SERVICE_PRESETS.forEach { (id, label) ->
                val active = id in webFilter.blockedServices
                FilterChip(
                    selected = active,
                    onClick = { onToggleService(id) },
                    label = { Text(label) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = NordicOrange,
                        selectedLabelColor = NordicCarbon,
                        labelColor = NordicCream,
                    ),
                )
            }
        }
    }

    ParentCard {
        Text("Zablokovať vlastnú stránku", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = domainDraft,
                onValueChange = { domainDraft = it },
                label = { Text("napr. poki.com") },
                singleLine = true,
                modifier = Modifier.weight(1f),
            )
            Button(
                onClick = {
                    val cleaned = normalizeDomainInput(domainDraft)
                    if (cleaned.isNotBlank()) {
                        onAddDomain(cleaned)
                        domainDraft = ""
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) { Text("Pridať", fontWeight = FontWeight.Bold) }
        }
        if (webFilter.blockedDomains.isNotEmpty()) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                webFilter.blockedDomains.forEach { domain ->
                    Row(
                        modifier = Modifier
                            .background(NordicSurfaceElevated, RoundedCornerShape(999.dp))
                            .clickable { onRemoveDomain(domain) }
                            .padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Text(domain, style = MaterialTheme.typography.labelSmall, color = NordicCream)
                        Icon(Icons.Rounded.Close, contentDescription = "Odstrániť", tint = NordicOrange, modifier = Modifier.size(14.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun QuestsListSubTab(quests: List<QuestItem>, onAddQuestClick: () -> Unit) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text("Úlohy (${quests.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = NordicCream)
        TextButton(onClick = onAddQuestClick) { Text("+ Nová úloha", color = NordicGold) }
    }
    if (quests.isEmpty()) {
        ParentCard {
            Text("Vytvor prvú úlohu pre svoje dieťa.", style = MaterialTheme.typography.bodySmall, color = NordicMuted)
        }
    } else {
        quests.forEach { q ->
            ParentCard {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(q.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                        Text("+${q.rewardXp} XP · +${q.rewardCoins} Time Gems · +${q.rewardMinutes} min", style = MaterialTheme.typography.labelSmall, color = NordicGoldBright)
                    }
                    if (q.requiresPhotoProof) {
                        Text("Fotka povinná", style = MaterialTheme.typography.labelSmall, color = NordicPurple)
                    }
                }
            }
        }
    }
}

@Composable
private fun RewardsListSubTab(
    rewards: List<RewardItem>,
    onAddRewardClick: () -> Unit,
    onAddStarterPack: () -> Unit,
    onEditReward: (RewardItem) -> Unit,
    onDeleteReward: (String) -> Unit,
) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text("Odmeny (${rewards.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = NordicCream)
        TextButton(onClick = onAddRewardClick) { Text("+ Nová odmena", color = NordicGold) }
    }
    OutlinedButton(
        onClick = onAddStarterPack,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Text("Pridať Starter Pack", color = NordicGoldBright, fontWeight = FontWeight.SemiBold)
    }
    if (rewards.isEmpty()) {
        ParentCard {
            Text("Pridaj odmeny, na ktoré dieťa vymení nazbierané Time Gems (💎).", style = MaterialTheme.typography.bodySmall, color = NordicMuted)
        }
    } else {
        rewards.forEach { r ->
            ParentCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(r.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = NordicCream)
                        if (r.description.isNotBlank()) {
                            Text(r.description, style = MaterialTheme.typography.bodySmall, color = NordicMuted)
                        }
                        Text(
                            text = "💎 ${r.costCoins} Time Gems" + if (r.bonusMinutes > 0) " · +${r.bonusMinutes} min" else "",
                            style = MaterialTheme.typography.labelSmall,
                            color = NordicPurple,
                        )
                    }
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { onEditReward(r) }, modifier = Modifier.weight(1f)) {
                        Text("Upraviť", color = NordicGold)
                    }
                    OutlinedButton(onClick = { onDeleteReward(r.id) }, modifier = Modifier.weight(1f)) {
                        Text("Zmazať", color = NordicOrange)
                    }
                }
            }
        }
    }
}

@Composable
private fun ApprovalsSubTab(
    pendingQuests: List<QuestItem>,
    pendingValuations: List<HabitGoal>,
    alerts: List<FamilyAlert>,
    onApprove: (String) -> Unit,
    onReject: (String) -> Unit,
    onApproveTimeRequest: (String) -> Unit,
    onRejectTimeRequest: (String) -> Unit,
    onValuateHabit: (habitId: String, rewardCoins: Int, trackingOnly: Boolean) -> Unit,
    onPreviewPhoto: (String) -> Unit,
) {
    if (pendingValuations.isNotEmpty()) {
        Text("Návyky a ciele na ohodnotenie", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicGoldBright)
        pendingValuations.forEach { habit ->
            var sliderCoins by remember(habit.id) { mutableStateOf(20f) }
            ParentCard {
                Text("${habit.kind.labelSk}: ${habit.title}", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(0 to "Bez (0)", 10 to "Ľahký (10)", 20 to "Stredný (20)", 40 to "Ťažký (40)").forEach { (coins, label) ->
                        FilterChip(
                            selected = sliderCoins.toInt() == coins,
                            onClick = { sliderCoins = coins.toFloat() },
                            label = { Text(label, style = MaterialTheme.typography.labelSmall) },
                            colors = FilterChipDefaults.filterChipColors(selectedContainerColor = NordicGold, selectedLabelColor = NordicCarbon),
                        )
                    }
                }
                Slider(value = sliderCoins, onValueChange = { sliderCoins = it }, valueRange = 0f..100f)
                Button(
                    onClick = {
                        val c = sliderCoins.toInt()
                        onValuateHabit(habit.id, c, c == 0)
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = NordicSuccess, contentColor = NordicCarbon),
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Potvrdiť ohodnotenie (${sliderCoins.toInt()} Time Gems)", fontWeight = FontWeight.Bold) }
            }
        }
    }

    if (pendingQuests.isEmpty() && pendingValuations.isEmpty()) {
        ParentCard {
            Text("Žiadne úlohy nečakajú na schválenie.", style = MaterialTheme.typography.bodySmall, color = NordicMuted)
        }
    } else {
        pendingQuests.forEach { q ->
            val bitmap = rememberDecodedBitmap(q.photoUri)
            ParentCard {
                Text(q.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                if (q.photoUri != null && bitmap != null) {
                    Image(
                        bitmap = bitmap,
                        contentDescription = "Fotka od dieťaťa",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxWidth().height(180.dp).clip(RoundedCornerShape(12.dp)).clickable { onPreviewPhoto(q.photoUri) },
                    )
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(onClick = { onReject(q.id) }, modifier = Modifier.weight(1f)) {
                        Text("Vrátiť", color = NordicOrange)
                    }
                    Button(
                        onClick = { onApprove(q.id) },
                        colors = ButtonDefaults.buttonColors(containerColor = NordicSuccess, contentColor = NordicCarbon),
                        modifier = Modifier.weight(1f),
                    ) {
                        Icon(Icons.Rounded.CheckCircle, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Schváliť", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
    if (alerts.isNotEmpty()) {
        Text("Správy a žiadosti od dieťaťa", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
        alerts.take(8).forEach { a ->
            ParentCard {
                val isTimeReq = a.kind == "TIME_REQUEST"
                val targetLabel = a.targetAppLabel?.takeIf { it.isNotBlank() } ?: "Denný limit"
                Text(
                    text = if (isTimeReq) "${a.title} · +${a.requestedMinutes} min ($targetLabel)" else a.title,
                    style = MaterialTheme.typography.titleSmall,
                    color = NordicGoldBright,
                    fontWeight = FontWeight.Bold,
                )
                if (a.message.isNotBlank()) {
                    Text(a.message, style = MaterialTheme.typography.bodySmall, color = NordicCream)
                }
                if (isTimeReq && !a.resolved) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        OutlinedButton(onClick = { onRejectTimeRequest(a.id) }, modifier = Modifier.weight(1f)) {
                            Text("Zamietnuť", color = NordicOrange)
                        }
                        Button(
                            onClick = { onApproveTimeRequest(a.id) },
                            colors = ButtonDefaults.buttonColors(containerColor = NordicSuccess, contentColor = NordicCarbon),
                            modifier = Modifier.weight(1f),
                        ) {
                            Text("Schváliť (+${a.requestedMinutes} min)", fontWeight = FontWeight.Bold, maxLines = 1)
                        }
                    }
                } else if (isTimeReq && a.resolved) {
                    Text("Vybavené", style = MaterialTheme.typography.labelSmall, color = NordicMuted)
                }
            }
        }
    }
}

@Composable
private fun ParentSettingsTab(
    deviceRole: DeviceRole,
    familyId: String,
    parentEmail: String,
    coParentEmails: List<String>,
    totpSecret: String,
    tamperEvents: List<String>,
    developerMode: Boolean,
    onToggleDeveloperMode: (Boolean) -> Unit,
    themePreference: ThemePreference,
    onChangeThemePreference: (ThemePreference) -> Unit,
    devAuthUid: String,
    devAuthEmail: String,
    devFirestoreStatus: String,
    devLastPullAtMs: Long,
    devLastPushAtMs: Long,
    devLastSyncError: String?,
    devPingResult: String?,
    onTestSyncPing: () -> Unit,
    onAddCoParent: (String) -> Unit,
    onRemoveCoParent: (String) -> Unit,
    onOpenShieldWizard: () -> Unit,
    onExportGdpr: () -> Unit,
    onDeleteGdprClick: () -> Unit,
    onSignOut: () -> Unit,
) {
    var coParentDraft by remember { mutableStateOf("") }

    val tapDetector = remember { TapUnlockDetector() }
    val attemptGuard = remember { UnlockAttemptGuard() }
    var showDevUnlockDialog by remember { mutableStateOf(false) }
    var devPasskeyInput by remember { mutableStateOf("") }
    var devUnlockError by remember { mutableStateOf<String?>(null) }

    Text("Nastavenia", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = NordicCream)

    // 3-way Theme Preference Selector (Systém · Svetlý · Tmavý)
    ParentCard {
        Text("Vzhľad", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
        val options = listOf(
            ThemePreference.SYSTEM to "Systém",
            ThemePreference.LIGHT to "Svetlý",
            ThemePreference.DARK to "Tmavý",
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(NordicSurfaceElevated, RoundedCornerShape(14.dp))
                .padding(4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            options.forEach { (pref, label) ->
                val selected = themePreference == pref
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (selected) NordicGold else Color.Transparent)
                        .clickable { onChangeThemePreference(pref) },
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = label,
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                        color = if (selected) NordicCarbon else NordicMuted,
                        maxLines = 1,
                    )
                }
            }
        }
    }

    // Live Rotating 5-Minute Offline TOTP Code Card (ticks every 1 second!)
    if (totpSecret.isNotBlank()) {
        var nowMs by remember { mutableLongStateOf(System.currentTimeMillis()) }
        LaunchedEffect(totpSecret) {
            while (true) {
                nowMs = System.currentTimeMillis()
                kotlinx.coroutines.delay(1_000L)
            }
        }
        val code = TotpAuthenticator.generateCode(totpSecret, timeMillis = nowMs)
        val secsLeft = TotpAuthenticator.secondsRemainingInWindow(timeMillis = nowMs)
        ParentCard {
            Text("Offline kód rodiča (5 min)", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
            Text(
                text = code.chunked(3).joinToString(" "),
                style = MaterialTheme.typography.headlineMedium,
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.Bold,
                color = NordicGoldBright,
            )
            LinearProgressIndicator(
                progress = { (secsLeft.toFloat() / 300f).coerceIn(0f, 1f) },
                color = NordicGold,
                trackColor = NordicBorder,
                drawStopIndicator = {},
                gapSize = 0.dp,
                modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(999.dp)),
            )
            Text("Platný ešte ${secsLeft}s · Funguje 100% bez internetu", style = MaterialTheme.typography.labelSmall, color = NordicMuted)
        }
    }

    // Co-Parents Management
    ParentCard {
        Text("Spolurodičia", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
        Text("Hlavný rodič: ${parentEmail.ifBlank { "prihlásený účet" }}", style = MaterialTheme.typography.labelSmall, color = NordicGoldBright)
        coParentEmails.forEach { email ->
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text(email, style = MaterialTheme.typography.bodySmall, color = NordicCream)
                TextButton(onClick = { onRemoveCoParent(email) }) { Text("Odobrať", color = NordicOrange) }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(value = coParentDraft, onValueChange = { coParentDraft = it }, label = { Text("E-mail spolurodiča") }, singleLine = true, modifier = Modifier.weight(1f))
            Button(
                onClick = {
                    if (coParentDraft.contains("@")) {
                        onAddCoParent(coParentDraft.trim().lowercase())
                        coParentDraft = ""
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) { Text("Pridať", fontWeight = FontWeight.Bold) }
        }
    }

    AnimatedVisibility(visible = developerMode) {
        ParentCard {
            Text("Diagnostika (Developer)", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicGoldBright)
            Text("Auth UID: ${devAuthUid.ifBlank { "—" }}", style = MaterialTheme.typography.labelSmall, fontFamily = FontFamily.Monospace, color = NordicCream)
            Text("Auth e-mail: ${devAuthEmail.ifBlank { "—" }}", style = MaterialTheme.typography.labelSmall, fontFamily = FontFamily.Monospace, color = NordicCream)
            Text("Family ID: ${familyId.ifBlank { "—" }}", style = MaterialTheme.typography.labelSmall, fontFamily = FontFamily.Monospace, color = NordicCream)
            Text("Firestore: $devFirestoreStatus", style = MaterialTheme.typography.labelSmall, fontFamily = FontFamily.Monospace, color = if (devFirestoreStatus == "CONNECTED") NordicSuccess else NordicOrange)
            Text("Posledný pull: ${if (devLastPullAtMs > 0L) formatRelativeTimeSk(devLastPullAtMs) else "—"}", style = MaterialTheme.typography.labelSmall, fontFamily = FontFamily.Monospace, color = NordicMuted)
            Text("Posledný push: ${if (devLastPushAtMs > 0L) formatRelativeTimeSk(devLastPushAtMs) else "—"}", style = MaterialTheme.typography.labelSmall, fontFamily = FontFamily.Monospace, color = NordicMuted)
            if (!devLastSyncError.isNullOrBlank()) {
                Text("Chyba: $devLastSyncError", style = MaterialTheme.typography.labelSmall, fontFamily = FontFamily.Monospace, color = NordicOrange)
                OutlinedButton(
                    onClick = onTestSyncPing,
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Skúsiť znova", color = NordicGoldBright, fontWeight = FontWeight.SemiBold) }
            }
            if (!devPingResult.isNullOrBlank()) {
                Text("Ping: $devPingResult", style = MaterialTheme.typography.labelSmall, fontFamily = FontFamily.Monospace, color = NordicSuccess)
            }
            Button(
                onClick = onTestSyncPing,
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Test Sync Ping", fontWeight = FontWeight.Bold) }
            Text("Záznam udalostí (${tamperEvents.size})", style = MaterialTheme.typography.labelLarge, color = NordicCream)
            if (tamperEvents.isEmpty()) {
                Text("Žiadne neobvyklé udalosti.", style = MaterialTheme.typography.bodySmall, color = NordicSuccess)
            } else {
                tamperEvents.takeLast(8).forEach { ev ->
                    Text("• $ev", style = MaterialTheme.typography.labelSmall, fontFamily = FontFamily.Monospace, color = NordicOrange)
                }
            }
            OutlinedButton(
                onClick = { onToggleDeveloperMode(false) },
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Uzamknúť a skryť vývojársky režim", color = NordicOrange, fontWeight = FontWeight.SemiBold)
            }
        }
    }

    if (deviceRole != DeviceRole.PARENT_ONLY_DEVICE) {
        ParentCard {
            Text("Ochrana tohto telefónu", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
            Button(
                onClick = onOpenShieldWizard,
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Icon(Icons.Rounded.Shield, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Nastaviť ochranu telefónu", fontWeight = FontWeight.Bold)
            }
        }
    }

    ParentCard {
        Text("Údaje a súkromie", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
        OutlinedButton(onClick = onExportGdpr, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.Rounded.Download, contentDescription = null, tint = NordicGold, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Exportovať údaje (GDPR)", color = NordicGold)
        }
        OutlinedButton(onClick = onDeleteGdprClick, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.Rounded.DeleteOutline, contentDescription = null, tint = NordicOrange, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Vymazať všetky údaje", color = NordicOrange)
        }
        TextButton(onClick = onSignOut, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.AutoMirrored.Rounded.Logout, contentDescription = null, tint = NordicMuted, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Odhlásiť sa", color = NordicMuted)
        }
    }

    Text(
        text = "AegisQuest v${BuildConfig.VERSION_NAME}",
        style = MaterialTheme.typography.labelSmall,
        color = NordicMuted.copy(alpha = 0.65f),
        textAlign = TextAlign.Center,
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 4.dp, bottom = 8.dp)
            .clickable(
                indication = null,
                interactionSource = remember { MutableInteractionSource() },
            ) {
                if (!developerMode && tapDetector.registerTap(System.currentTimeMillis())) {
                    devPasskeyInput = ""
                    devUnlockError = null
                    showDevUnlockDialog = true
                }
            },
    )

    if (showDevUnlockDialog) {
        AlertDialog(
            onDismissRequest = { showDevUnlockDialog = false },
            containerColor = NordicSurface,
            title = { Text("Vývojársky prístup", color = NordicCream, fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = devPasskeyInput,
                        onValueChange = {
                            devPasskeyInput = it
                            devUnlockError = null
                        },
                        label = { Text("Prístupový kľúč") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    if (!devUnlockError.isNullOrBlank()) {
                        Text(
                            text = devUnlockError.orEmpty(),
                            style = MaterialTheme.typography.bodySmall,
                            color = NordicOrange,
                        )
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val expectedHash = DeveloperModeGate.resolveExpectedHash(BuildConfig.DEV_MODE_KEY_HASH)
                        when (val result = attemptGuard.verify(devPasskeyInput, expectedHash)) {
                            UnlockResult.Unlocked -> {
                                showDevUnlockDialog = false
                                devPasskeyInput = ""
                                devUnlockError = null
                                onToggleDeveloperMode(true)
                            }
                            is UnlockResult.Invalid -> {
                                devUnlockError = "Nesprávny kľúč. Zostáva pokusov: ${result.attemptsRemaining}."
                            }
                            is UnlockResult.LockedOut -> {
                                devUnlockError = "Príliš veľa pokusov. Skús znova o ${result.remainingSeconds} s."
                            }
                        }
                    },
                    enabled = devPasskeyInput.isNotBlank(),
                    colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
                ) { Text("Odomknúť", fontWeight = FontWeight.Bold) }
            },
            dismissButton = {
                TextButton(onClick = { showDevUnlockDialog = false }) {
                    Text("Zrušiť", color = NordicMuted)
                }
            },
        )
    }
}

@Composable
private fun ParentCard(content: @Composable () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .animateContentSize(animationSpec = tween(durationMillis = 180))
            .background(MaterialTheme.colorScheme.surfaceContainer, RoundedCornerShape(14.dp))
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(14.dp))
            .padding(horizontal = 20.dp, vertical = 18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        content()
    }
}

@Composable
private fun ParentStatBox(label: String, value: String, color: Color, modifier: Modifier = Modifier) {
    Column(
        modifier = modifier
            .background(MaterialTheme.colorScheme.surfaceContainer, RoundedCornerShape(14.dp))
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(14.dp))
            .padding(horizontal = 20.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Text(value, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.SemiBold, color = color)
        Text(label, style = MaterialTheme.typography.labelSmall, color = NordicMuted)
    }
}

@Composable
private fun AddQuestDialog(onDismiss: () -> Unit, onSave: (String, String, Int, Int, Int, Boolean) -> Unit) {
    var title by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var xp by remember { mutableStateOf(30f) }
    var coins by remember { mutableStateOf(15f) }
    var minutes by remember { mutableStateOf(15f) }
    var requiresPhoto by remember { mutableStateOf(true) }

    val xpVal = ((xp / 10f).toInt() * 10).coerceIn(10, 200)
    val coinsVal = ((coins / 5f).toInt() * 5).coerceIn(5, 100)
    val minutesVal = ((minutes / 5f).toInt() * 5).coerceIn(0, 120)

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = NordicSurface,
        title = { Text("Nová úloha", color = NordicCream, fontWeight = FontWeight.Bold) },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Názov úlohy") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = description, onValueChange = { description = it }, label = { Text("Popis (voliteľné)") }, modifier = Modifier.fillMaxWidth())
                LabeledSlider("XP odmena", "$xpVal XP", xp, 10f..200f, { xp = it })
                LabeledSlider("Time Gems", "$coinsVal 💎", coins, 5f..100f, { coins = it })
                LabeledSlider("Bonus minúty", "+$minutesVal min", minutes, 0f..120f, { minutes = it })
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Vyžadovať fotku", style = MaterialTheme.typography.bodyMedium, color = NordicCream)
                    Switch(checked = requiresPhoto, onCheckedChange = { requiresPhoto = it })
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { onSave(title.trim(), description.trim(), xpVal, coinsVal, minutesVal, requiresPhoto) },
                enabled = title.trim().isNotEmpty(),
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) { Text("Potvrdiť", fontWeight = FontWeight.Bold) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Zrušiť", color = NordicMuted) } },
    )
}

@Composable
private fun RewardEditorDialog(
    initial: RewardItem?,
    onDismiss: () -> Unit,
    onSave: (title: String, description: String, costTimeGems: Int, bonusMinutes: Int) -> Unit,
) {
    var title by remember(initial?.id) { mutableStateOf(initial?.title.orEmpty()) }
    var description by remember(initial?.id) { mutableStateOf(initial?.description.orEmpty()) }
    var cost by remember(initial?.id) { mutableStateOf((initial?.costCoins ?: 40).coerceIn(5, 200).toFloat()) }
    var minutes by remember(initial?.id) { mutableStateOf((initial?.bonusMinutes ?: 30).coerceIn(0, 120).toFloat()) }

    val costVal = ((cost / 5f).toInt() * 5).coerceIn(5, 200)
    val minutesVal = ((minutes / 5f).toInt() * 5).coerceIn(0, 120)

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = NordicSurface,
        title = {
            Text(
                text = if (initial == null) "Nová odmena" else "Upraviť odmenu",
                color = NordicCream,
                fontWeight = FontWeight.Bold,
            )
        },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Názov odmeny") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = description, onValueChange = { description = it }, label = { Text("Popis (voliteľné)") }, modifier = Modifier.fillMaxWidth())
                LabeledSlider("Cena (Time Gems)", "$costVal 💎", cost, 5f..200f, { cost = it })
                LabeledSlider("Bonus minúty", "+$minutesVal min", minutes, 0f..120f, { minutes = it })
            }
        },
        confirmButton = {
            Button(
                onClick = { onSave(title.trim(), description.trim(), costVal, minutesVal) },
                enabled = title.trim().isNotEmpty(),
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) { Text("Potvrdiť", fontWeight = FontWeight.Bold) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Zrušiť", color = NordicMuted) } },
    )
}

@Composable
private fun ParentHabitsSubTab(
    habits: List<HabitGoal>,
    onAddClick: () -> Unit,
    onDelete: (String) -> Unit,
) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text("Návyky a ciele (${habits.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = NordicCream)
        TextButton(onClick = onAddClick) { Text("+ Nový návyk", color = NordicGold) }
    }
    if (habits.isEmpty()) {
        ParentCard {
            Text("Zatiaľ žiadne návyky. Pridaj denný návyk alebo cieľ pre dieťa.", style = MaterialTheme.typography.bodySmall, color = NordicMuted)
        }
    } else {
        habits.forEach { h ->
            ParentCard {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(h.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                        Text(
                            text = "${if (h.createdBy == CreatedByRole.PARENT) "Od rodiča" else "Vlastný cieľ dieťaťa"} · Séria: ${h.streakDays} dní · +${h.rewardCoins} Time Gems",
                            style = MaterialTheme.typography.labelSmall,
                            color = NordicGoldBright,
                        )
                        if (!h.parentNote.isNullOrBlank()) {
                            Text(h.parentNote, style = MaterialTheme.typography.bodySmall, color = NordicMuted)
                        }
                    }
                    IconButton(onClick = { onDelete(h.id) }) {
                        Icon(Icons.Rounded.DeleteOutline, contentDescription = "Odstrániť", tint = NordicMuted, modifier = Modifier.size(18.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun AddParentHabitDialog(
    onDismiss: () -> Unit,
    onSave: (title: String, note: String, kind: HabitKind, xp: Int, coins: Int) -> Unit,
) {
    var title by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    var kind by remember { mutableStateOf(HabitKind.HABIT) }
    var xp by remember { mutableStateOf(20f) }
    var coins by remember { mutableStateOf(15f) }

    val xpVal = ((xp / 5f).toInt() * 5).coerceIn(10, 150)
    val coinsVal = ((coins / 5f).toInt() * 5).coerceIn(0, 100)

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = NordicSurface,
        title = { Text("Nový návyk od rodiča", color = NordicCream, fontWeight = FontWeight.Bold) },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Názov") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = note, onValueChange = { note = it }, label = { Text("Poznámka pre dieťa") }, modifier = Modifier.fillMaxWidth())
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    HabitKind.entries.forEach { k ->
                        FilterChip(selected = kind == k, onClick = { kind = k }, label = { Text(k.labelSk) })
                    }
                }
                LabeledSlider("XP odmena", "$xpVal XP", xp, 10f..150f, { xp = it })
                LabeledSlider("Time Gems", "$coinsVal 💎", coins, 0f..100f, { coins = it })
            }
        },
        confirmButton = {
            Button(
                onClick = { onSave(title.trim(), note.trim(), kind, xpVal, coinsVal) },
                enabled = title.trim().isNotEmpty(),
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) { Text("Potvrdiť", fontWeight = FontWeight.Bold) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Zrušiť", color = NordicMuted) } },
    )
}

@Composable
private fun AddChildDialog(onDismiss: () -> Unit, onSave: (String, Int) -> Unit) {
    var name by remember { mutableStateOf("") }
    var age by remember { mutableStateOf(10f) }
    val ageVal = age.toInt().coerceIn(3, 18)

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = NordicSurface,
        title = { Text("Pridať dieťa", color = NordicCream, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Meno dieťaťa") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                LabeledSlider("Vek dieťaťa", "$ageVal rokov", age, 3f..18f, { age = it }, steps = 14)
            }
        },
        confirmButton = {
            Button(
                onClick = { onSave(name.trim(), ageVal) },
                enabled = name.trim().isNotEmpty(),
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) { Text("Potvrdiť", fontWeight = FontWeight.Bold) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Zrušiť", color = NordicMuted) } },
    )
}

@Composable
private fun LabeledSlider(
    label: String,
    valueLabel: String,
    value: Float,
    range: ClosedFloatingPointRange<Float>,
    onValueChange: (Float) -> Unit,
    steps: Int = 0,
) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(label, style = MaterialTheme.typography.labelLarge, color = NordicCream)
            Text(valueLabel, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold, color = NordicGoldBright)
        }
        Slider(
            value = value.coerceIn(range.start, range.endInclusive),
            onValueChange = onValueChange,
            valueRange = range,
            steps = steps,
            colors = SliderDefaults.colors(thumbColor = NordicGold, activeTrackColor = NordicGold),
        )
    }
}
