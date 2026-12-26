package app.aegisquest.dpc.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ChildCare
import androidx.compose.material.icons.rounded.Dashboard
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.FactCheck
import androidx.compose.material.icons.rounded.Logout
import androidx.compose.material.icons.rounded.Map
import androidx.compose.material.icons.rounded.Refresh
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
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.aegisquest.dpc.domain.AppRule
import app.aegisquest.dpc.domain.ChildProfile
import app.aegisquest.dpc.domain.FamilyState
import app.aegisquest.dpc.domain.GeofenceZone
import app.aegisquest.dpc.domain.QuestItem
import app.aegisquest.dpc.domain.QuestStatus
import app.aegisquest.dpc.domain.RewardItem
import app.aegisquest.dpc.domain.ScheduleRule
import app.aegisquest.dpc.location.GeofenceZone as MapGeofenceZone
import app.aegisquest.dpc.maps.GeofenceMapScreen
import app.aegisquest.dpc.ui.components.rememberDecodedBitmap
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

@Composable
fun ParentDashboardScreen(
    state: FamilyState,
    hasMapsKey: Boolean,
    accessibilityGuardConnected: Boolean,
    tamperEvents: List<String>,
    onSelectChild: (String) -> Unit,
    onAddChild: (name: String, age: Int) -> Unit,
    onAdjustDailyLimit: (childId: String, deltaMinutes: Int) -> Unit,
    onToggleAppBlocked: (packageName: String) -> Unit,
    onUpdateAppLimit: (packageName: String, newLimitMinutes: Int) -> Unit,
    onScanInstalledApps: () -> Unit,
    onOpenAccessibilitySettings: () -> Unit,
    onTestBlockApp: (packageName: String) -> Unit,
    onAddAppRule: (label: String, packageName: String, dailyCapMinutes: Int) -> Unit,
    onAddSchedule: (label: String, startTime: String, endTime: String, daysLabel: String) -> Unit,
    onToggleSchedule: (id: String) -> Unit,
    onCreateQuest: (title: String, description: String, rewardXp: Int, rewardCoins: Int, rewardMinutes: Int, requiresPhotoProof: Boolean) -> Unit,
    onApproveQuest: (questId: String) -> Unit,
    onRejectQuest: (questId: String) -> Unit,
    onCreateReward: (title: String, costCoins: Int, bonusMinutes: Int) -> Unit,
    onAddGeofence: (GeofenceZone) -> Unit,
    onDeleteGeofence: (id: String) -> Unit,
    onUpdatePin: (newPin: String) -> Unit,
    onSwitchToChildMode: () -> Unit,
    onOpenShieldWizard: () -> Unit,
    onExportGdpr: () -> Unit,
    onDeleteGdpr: () -> Unit,
    onSignOut: () -> Unit,
) {
    var selectedTab by remember { mutableIntStateOf(0) }
    var showAddQuestDialog by remember { mutableStateOf(false) }
    var showAddRewardDialog by remember { mutableStateOf(false) }
    var showAddChildDialog by remember { mutableStateOf(false) }
    var showAddAppDialog by remember { mutableStateOf(false) }
    var showAddScheduleDialog by remember { mutableStateOf(false) }
    var showDeleteConfirm by remember { mutableStateOf(false) }
    var zoomedPhotoUri by remember { mutableStateOf<String?>(null) }

    val selectedChild = state.selectedChild
    val pendingQuests = state.quests.filter { it.status == QuestStatus.PENDING_APPROVAL }

    Scaffold(
        containerColor = NordicCarbon,
        bottomBar = {
            NavigationBar(containerColor = NordicSurface) {
                ParentNavItem(selectedTab == 0, "Prehľad", Icons.Rounded.Dashboard) { selectedTab = 0 }
                ParentNavItem(selectedTab == 1, "Appky", Icons.Rounded.Apps) { selectedTab = 1 }
                ParentNavItem(selectedTab == 2, "Úlohy", Icons.Rounded.EmojiEvents) { selectedTab = 2 }
                ParentNavItem(
                    selected = selectedTab == 3,
                    label = if (pendingQuests.isNotEmpty()) "Schváliť (${pendingQuests.size})" else "Schváliť",
                    icon = Icons.Rounded.FactCheck,
                ) { selectedTab = 3 }
                ParentNavItem(selectedTab == 4, "Zóny", Icons.Rounded.Map) { selectedTab = 4 }
            }
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            // Shared Parent Header
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(NordicSurface)
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = state.familyName.ifBlank { "AegisQuest Rodič" },
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = NordicCream,
                    )
                    Text(
                        text = state.parentEmail.ifBlank { "Rodičovské centrum" },
                        style = MaterialTheme.typography.labelSmall,
                        color = NordicMuted,
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                    IconButton(onClick = onSwitchToChildMode) {
                        Icon(Icons.Rounded.ChildCare, contentDescription = "Detský režim", tint = NordicPurple)
                    }
                    IconButton(onClick = onOpenShieldWizard) {
                        Icon(Icons.Rounded.Shield, contentDescription = "Štít a ochrana", tint = NordicGold)
                    }
                    IconButton(onClick = { selectedTab = 5 }) {
                        Icon(
                            Icons.Rounded.Settings,
                            contentDescription = "Nastavenia",
                            tint = if (selectedTab == 5) NordicGoldBright else NordicMuted,
                        )
                    }
                }
            }

            // Tab 4 (Map) fills available height directly without verticalScroll
            if (selectedTab == 4) {
                val mapZones = state.geofences.map { z ->
                    MapGeofenceZone(
                        id = z.id,
                        name = z.name,
                        latitude = z.latitude,
                        longitude = z.longitude,
                        radiusMeters = z.radiusMeters,
                    )
                }
                GeofenceMapScreen(
                    zones = mapZones,
                    childLocation = null,
                    hasMapsKey = hasMapsKey,
                    onAddZone = { mz ->
                        onAddGeofence(
                            GeofenceZone(
                                id = mz.id,
                                name = mz.name,
                                latitude = mz.latitude,
                                longitude = mz.longitude,
                                radiusMeters = mz.radiusMeters,
                                kind = "HOME",
                            ),
                        )
                    },
                    onDeleteZone = onDeleteGeofence,
                    modifier = Modifier.fillMaxSize(),
                )
            } else {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState())
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    // Child Selector Chips
                    if (state.children.isNotEmpty()) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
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
                        0 -> OverviewTab(
                            child = selectedChild,
                            pendingCount = pendingQuests.size,
                            alertCount = state.alerts.count { !it.resolved } + tamperEvents.size,
                            onAdjustLimit = { delta ->
                                selectedChild?.let { onAdjustDailyLimit(it.id, delta) }
                            },
                            onAddChild = { showAddChildDialog = true },
                            onSwitchToChild = onSwitchToChildMode,
                            onOpenApprovals = { selectedTab = 3 },
                        )

                        1 -> AppsAndSchedulesTab(
                            appRules = state.appRules,
                            schedules = state.schedules,
                            accessibilityGuardConnected = accessibilityGuardConnected,
                            onToggleAppBlocked = onToggleAppBlocked,
                            onUpdateAppLimit = onUpdateAppLimit,
                            onScanInstalledApps = onScanInstalledApps,
                            onOpenAccessibilitySettings = onOpenAccessibilitySettings,
                            onTestBlockApp = onTestBlockApp,
                            onAddAppClick = { showAddAppDialog = true },
                            onToggleSchedule = onToggleSchedule,
                            onAddScheduleClick = { showAddScheduleDialog = true },
                        )

                        2 -> QuestsAndRewardsTab(
                            quests = state.quests,
                            rewards = state.rewards,
                            onAddQuestClick = { showAddQuestDialog = true },
                            onAddRewardClick = { showAddRewardDialog = true },
                        )

                        3 -> ApprovalsTab(
                            pendingQuests = pendingQuests,
                            alerts = state.alerts,
                            onApprove = onApproveQuest,
                            onReject = onRejectQuest,
                            onPreviewPhoto = { zoomedPhotoUri = it },
                        )

                        5 -> SettingsAndGdprTab(
                            parentPin = state.parentPin,
                            tamperEvents = tamperEvents,
                            onUpdatePin = onUpdatePin,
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

    if (showAddQuestDialog) {
        AddQuestDialog(
            onDismiss = { showAddQuestDialog = false },
            onSave = { title, desc, xp, coins, mins, requiresPhoto ->
                onCreateQuest(title, desc, xp, coins, mins, requiresPhoto)
                showAddQuestDialog = false
            },
        )
    }

    if (showAddRewardDialog) {
        AddRewardDialog(
            onDismiss = { showAddRewardDialog = false },
            onSave = { title, cost, mins ->
                onCreateReward(title, cost, mins)
                showAddRewardDialog = false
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

    if (showAddAppDialog) {
        AddAppRuleDialog(
            onDismiss = { showAddAppDialog = false },
            onSave = { label, pkg, cap ->
                onAddAppRule(label, pkg, cap)
                showAddAppDialog = false
            },
        )
    }

    if (showAddScheduleDialog) {
        AddScheduleDialog(
            onDismiss = { showAddScheduleDialog = false },
            onSave = { label, start, end, days ->
                onAddSchedule(label, start, end, days)
                showAddScheduleDialog = false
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
                    "Táto akcia natrvalo vymaže rodinné údaje, úlohy a nastavenia z tohto zariadenia (a z cloudu, ak si prihlásený).",
                    style = MaterialTheme.typography.bodySmall,
                    color = NordicMuted,
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        showDeleteConfirm = false
                        onDeleteGdpr()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = NordicOrange, contentColor = NordicCarbon),
                ) {
                    Text("Vymazať", fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteConfirm = false }) {
                    Text("Zrušiť", color = NordicMuted)
                }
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
                        contentDescription = "Fotka dôkazu úlohy",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(320.dp)
                            .clip(RoundedCornerShape(12.dp)),
                    )
                } else {
                    Text("Fotku sa nepodarilo načítať.", color = NordicMuted)
                }
            },
            confirmButton = {
                TextButton(onClick = { zoomedPhotoUri = null }) {
                    Text("Zavrieť", color = NordicGold)
                }
            },
        )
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
        label = { Text(label, style = MaterialTheme.typography.labelSmall, maxLines = 1) },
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
private fun OverviewTab(
    child: ChildProfile?,
    pendingCount: Int,
    alertCount: Int,
    onAdjustLimit: (Int) -> Unit,
    onAddChild: () -> Unit,
    onSwitchToChild: () -> Unit,
    onOpenApprovals: () -> Unit,
) {
    if (child == null) {
        ParentCard {
            Text("Zatiaľ nemáš pridané žiadne dieťa", style = MaterialTheme.typography.titleMedium, color = NordicCream, fontWeight = FontWeight.Bold)
            Text("Pridaj profil dieťaťa pre nastavenie denného času, úloh a ochrany.", style = MaterialTheme.typography.bodySmall, color = NordicMuted)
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

    ParentCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column {
                Text(child.name, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = NordicCream)
                Text("Vek ${child.age} · Level ${child.level} · ${child.coins} mincí", style = MaterialTheme.typography.bodySmall, color = NordicGoldBright)
            }
            if (child.pairingCode.isNotBlank()) {
                Column(horizontalAlignment = Alignment.End) {
                    Text("Kód párovania", style = MaterialTheme.typography.labelSmall, color = NordicMuted)
                    Text(
                        text = child.pairingCode,
                        style = MaterialTheme.typography.titleMedium,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Bold,
                        color = NordicGold,
                    )
                }
            }
        }
    }

    ParentCard {
        Text("Denný časový limit", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
        Text(
            text = "${child.remainingMinutes} min zostáva z ${child.dailyLimitMinutes} min",
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.Bold,
            color = NordicGoldBright,
        )
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedButton(onClick = { onAdjustLimit(-15) }, modifier = Modifier.weight(1f)) {
                Text("-15 min", color = NordicOrange)
            }
            Button(
                onClick = { onAdjustLimit(15) },
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
                modifier = Modifier.weight(1f),
            ) {
                Text("+15 min", fontWeight = FontWeight.Bold)
            }
        }
    }

    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        ParentStatBox("Čaká na schválenie", pendingCount.toString(), if (pendingCount > 0) NordicPurple else NordicSuccess, Modifier.weight(1f).clickable(onClick = onOpenApprovals))
        ParentStatBox("Upozornenia", alertCount.toString(), if (alertCount > 0) NordicOrange else NordicSuccess, Modifier.weight(1f))
    }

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

@Composable
private fun AppsAndSchedulesTab(
    appRules: List<AppRule>,
    schedules: List<ScheduleRule>,
    accessibilityGuardConnected: Boolean,
    onToggleAppBlocked: (String) -> Unit,
    onUpdateAppLimit: (String, Int) -> Unit,
    onScanInstalledApps: () -> Unit,
    onOpenAccessibilitySettings: () -> Unit,
    onTestBlockApp: (String) -> Unit,
    onAddAppClick: () -> Unit,
    onToggleSchedule: (String) -> Unit,
    onAddScheduleClick: () -> Unit,
) {
    var searchQuery by remember { mutableStateOf("") }
    var selectedFilter by remember { mutableIntStateOf(0) } // 0=All, 1=Blocked, 2=User, 3=System

    LaunchedEffect(Unit) {
        if (appRules.isEmpty()) {
            onScanInstalledApps()
        }
    }

    val blockedCount = appRules.count { it.blocked || it.dailyCapMinutes <= 0 }

    // Guard Status Banner
    if (accessibilityGuardConnected) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(NordicSuccess.copy(alpha = 0.14f), RoundedCornerShape(14.dp))
                .border(1.dp, NordicSuccess.copy(alpha = 0.45f), RoundedCornerShape(14.dp))
                .padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = NordicSuccess, modifier = Modifier.size(22.dp))
            Text(
                text = "Ochrana aktívna — blokované appky ($blockedCount) sa okamžite zamknú",
                style = MaterialTheme.typography.bodySmall,
                fontWeight = FontWeight.SemiBold,
                color = NordicCream,
                modifier = Modifier.weight(1f),
            )
        }
    } else {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(NordicOrange.copy(alpha = 0.14f), RoundedCornerShape(14.dp))
                .border(1.dp, NordicOrange.copy(alpha = 0.55f), RoundedCornerShape(14.dp))
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Rounded.WarningAmber, contentDescription = null, tint = NordicOrange, modifier = Modifier.size(22.dp))
                Text(
                    text = "Pre blokovanie appiek zapni AegisQuest Guard v Prístupnosti",
                    style = MaterialTheme.typography.bodySmall,
                    fontWeight = FontWeight.SemiBold,
                    color = NordicCream,
                    modifier = Modifier.weight(1f),
                )
            }
            Button(
                onClick = onOpenAccessibilitySettings,
                colors = ButtonDefaults.buttonColors(containerColor = NordicOrange, contentColor = NordicCarbon),
            ) {
                Text("Zapnúť teraz", fontWeight = FontWeight.Bold)
            }
        }
    }

    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text("Appky a služby (${appRules.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = NordicCream)
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            TextButton(onClick = onScanInstalledApps) {
                Icon(Icons.Rounded.Refresh, contentDescription = null, tint = NordicGold, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text("Skenovať appky", color = NordicGold)
            }
            TextButton(onClick = onAddAppClick) { Text("+ Manuálne", color = NordicMuted) }
        }
    }

    OutlinedTextField(
        value = searchQuery,
        onValueChange = { searchQuery = it },
        label = { Text("Hľadať appku alebo balík") },
        leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null, tint = NordicMuted) },
        singleLine = true,
        modifier = Modifier.fillMaxWidth(),
    )

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        val filters = listOf("Všetky", "Blokované", "Používateľské", "Systémové")
        filters.forEachIndexed { index, label ->
            FilterChip(
                selected = selectedFilter == index,
                onClick = { selectedFilter = index },
                label = { Text(label) },
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = NordicGold,
                    selectedLabelColor = NordicCarbon,
                    labelColor = NordicCream,
                ),
            )
        }
    }

    val queryLower = searchQuery.trim().lowercase()
    val filteredApps = appRules.filter { app ->
        val matchesQuery = queryLower.isEmpty() ||
            app.label.lowercase().contains(queryLower) ||
            app.packageName.lowercase().contains(queryLower) ||
            app.category.lowercase().contains(queryLower)
        val matchesFilter = when (selectedFilter) {
            1 -> app.blocked || app.dailyCapMinutes <= 0
            2 -> !app.isSystemApp
            3 -> app.isSystemApp
            else -> true
        }
        matchesQuery && matchesFilter
    }

    if (filteredApps.isEmpty()) {
        ParentCard {
            Text(
                text = if (appRules.isEmpty()) {
                    "Klikni na „Skenovať appky“ pre načítanie nainštalovaných aplikácií z mobilu."
                } else {
                    "Žiadna aplikácia nezodpovedá filtru."
                },
                style = MaterialTheme.typography.bodySmall,
                color = NordicMuted,
            )
        }
    } else {
        filteredApps.forEach { app ->
            val isEffectivelyBlocked = app.blocked || app.dailyCapMinutes <= 0
            ParentCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(app.label, style = MaterialTheme.typography.titleSmall, color = NordicCream, fontWeight = FontWeight.Bold)
                        Text(
                            text = app.packageName,
                            style = MaterialTheme.typography.labelSmall,
                            fontFamily = FontFamily.Monospace,
                            color = NordicMuted,
                        )
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = app.category,
                                style = MaterialTheme.typography.labelSmall,
                                color = NordicPurple,
                                modifier = Modifier
                                    .background(NordicPurple.copy(alpha = 0.14f), RoundedCornerShape(999.dp))
                                    .padding(horizontal = 8.dp, vertical = 2.dp),
                            )
                            Text(
                                text = "${app.usedMinutesToday} min dnes",
                                style = MaterialTheme.typography.labelSmall,
                                color = NordicGoldBright,
                            )
                        }
                    }
                    Column(horizontalAlignment = Alignment.End) {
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
                        Text(
                            text = if (app.blocked) "Blokovať" else "Povoliť",
                            style = MaterialTheme.typography.labelSmall,
                            color = if (app.blocked) NordicOrange else NordicSuccess,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }

                // Daily limit quick controls
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "Limit: ${app.dailyCapMinutes}m",
                        style = MaterialTheme.typography.labelMedium,
                        color = if (app.dailyCapMinutes <= 0) NordicOrange else NordicCream,
                        fontWeight = FontWeight.SemiBold,
                    )
                    OutlinedButton(onClick = { onUpdateAppLimit(app.packageName, (app.dailyCapMinutes - 15).coerceAtLeast(0)) }) {
                        Text("-15m", color = NordicOrange, style = MaterialTheme.typography.labelSmall)
                    }
                    OutlinedButton(onClick = { onUpdateAppLimit(app.packageName, (app.dailyCapMinutes + 15).coerceAtMost(480)) }) {
                        Text("+15m", color = NordicGold, style = MaterialTheme.typography.labelSmall)
                    }
                    listOf(0 to "0 min", 30 to "30m", 60 to "60m").forEach { (preset, label) ->
                        FilterChip(
                            selected = app.dailyCapMinutes == preset,
                            onClick = { onUpdateAppLimit(app.packageName, preset) },
                            label = { Text(label, style = MaterialTheme.typography.labelSmall) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = if (preset == 0) NordicOrange else NordicGold,
                                selectedLabelColor = NordicCarbon,
                                labelColor = NordicMuted,
                            ),
                        )
                    }
                }

                if (isEffectivelyBlocked) {
                    OutlinedButton(
                        onClick = { onTestBlockApp(app.packageName) },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text("Otestovať blokovanie", color = NordicGold, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
    }

    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text("Časové plány", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = NordicCream)
        TextButton(onClick = onAddScheduleClick) { Text("+ Pridať plán", color = NordicGold) }
    }
    if (schedules.isEmpty()) {
        ParentCard {
            Text("Nastav večierku alebo čas na učenie.", style = MaterialTheme.typography.bodySmall, color = NordicMuted)
        }
    } else {
        schedules.forEach { s ->
            ParentCard {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(s.label, style = MaterialTheme.typography.titleSmall, color = NordicCream, fontWeight = FontWeight.SemiBold)
                        Text("${s.startTime} – ${s.endTime} · ${s.daysLabel}", style = MaterialTheme.typography.labelSmall, color = NordicMuted)
                    }
                    Switch(
                        checked = s.active,
                        onCheckedChange = { onToggleSchedule(s.id) },
                        colors = SwitchDefaults.colors(checkedThumbColor = NordicCarbon, checkedTrackColor = NordicGold),
                    )
                }
            }
        }
    }
}

@Composable
private fun QuestsAndRewardsTab(
    quests: List<QuestItem>,
    rewards: List<RewardItem>,
    onAddQuestClick: () -> Unit,
    onAddRewardClick: () -> Unit,
) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text("Úlohy (${quests.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = NordicCream)
        TextButton(onClick = onAddQuestClick) { Text("+ Nová úloha", color = NordicGold) }
    }
    if (quests.isEmpty()) {
        ParentCard {
            Text("Vytvor prvú úlohu pre svoje dieťa — môžeš zapnúť aj povinnú fotku ako dôkaz.", style = MaterialTheme.typography.bodySmall, color = NordicMuted)
        }
    } else {
        quests.forEach { q ->
            ParentCard {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(q.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                        Text("+${q.rewardXp} XP · +${q.rewardCoins} mincí · +${q.rewardMinutes} min", style = MaterialTheme.typography.labelSmall, color = NordicGoldBright)
                    }
                    if (q.requiresPhotoProof) {
                        Row(
                            modifier = Modifier
                                .background(NordicPurple.copy(alpha = 0.16f), RoundedCornerShape(999.dp))
                                .padding(horizontal = 8.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Icon(Icons.Rounded.CameraAlt, contentDescription = null, tint = NordicPurple, modifier = Modifier.size(14.dp))
                            Text("Fotka povinná", style = MaterialTheme.typography.labelSmall, color = NordicPurple)
                        }
                    }
                }
            }
        }
    }

    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text("Obchod s odmenami (${rewards.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = NordicCream)
        TextButton(onClick = onAddRewardClick) { Text("+ Nová odmena", color = NordicGold) }
    }
    if (rewards.isEmpty()) {
        ParentCard {
            Text("Pridaj odmeny, na ktoré môže dieťa vymeniť nazbierané mince.", style = MaterialTheme.typography.bodySmall, color = NordicMuted)
        }
    } else {
        rewards.forEach { r ->
            ParentCard {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(r.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = NordicCream)
                    Text("${r.costCoins} mincí · +${r.bonusMinutes} min", style = MaterialTheme.typography.labelSmall, color = NordicGoldBright)
                }
            }
        }
    }
}

@Composable
private fun ApprovalsTab(
    pendingQuests: List<QuestItem>,
    alerts: List<app.aegisquest.dpc.domain.FamilyAlert>,
    onApprove: (String) -> Unit,
    onReject: (String) -> Unit,
    onPreviewPhoto: (String) -> Unit,
) {
    Text("Schválenia úloh", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = NordicCream)
    if (pendingQuests.isEmpty()) {
        ParentCard {
            Text("Žiadne úlohy nečakajú na schválenie.", style = MaterialTheme.typography.bodySmall, color = NordicMuted)
        }
    } else {
        pendingQuests.forEach { q ->
            val bitmap = rememberDecodedBitmap(q.photoUri)
            ParentCard {
                Text(q.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                if (q.requiresPhotoProof) {
                    Text("Fotka povinná", style = MaterialTheme.typography.labelSmall, color = NordicPurple)
                }
                if (q.photoUri != null && bitmap != null) {
                    Image(
                        bitmap = bitmap,
                        contentDescription = "Fotka od dieťaťa",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(180.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .clickable { onPreviewPhoto(q.photoUri) },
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
        Text("Správy od dieťaťa", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = NordicCream)
        alerts.take(10).forEach { alert ->
            ParentCard {
                Text(alert.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = NordicGoldBright)
                Text(alert.message, style = MaterialTheme.typography.bodySmall, color = NordicCream)
            }
        }
    }
}

@Composable
private fun SettingsAndGdprTab(
    parentPin: String,
    tamperEvents: List<String>,
    onUpdatePin: (String) -> Unit,
    onOpenShieldWizard: () -> Unit,
    onExportGdpr: () -> Unit,
    onDeleteGdprClick: () -> Unit,
    onSignOut: () -> Unit,
) {
    var pinDraft by remember { mutableStateOf(parentPin) }

    Text("Nastavenia, bezpečnosť a GDPR", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = NordicCream)

    ParentCard {
        Text("Ochrana zariadenia (Shield / Fortress)", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
        Button(
            onClick = onOpenShieldWizard,
            colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Icon(Icons.Rounded.Shield, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Otvoriť Shield Wizard", fontWeight = FontWeight.Bold)
        }
    }

    ParentCard {
        Text("Rodičovský PIN", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = pinDraft,
                onValueChange = { pinDraft = it.filter(Char::isDigit).take(6) },
                label = { Text("Nový PIN") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                modifier = Modifier.weight(1f),
            )
            Button(
                onClick = { if (pinDraft.length >= 4) onUpdatePin(pinDraft) },
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) {
                Text("Uložiť", fontWeight = FontWeight.SemiBold)
            }
        }
    }

    ParentCard {
        Text("Tamper Log (${tamperEvents.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
        if (tamperEvents.isEmpty()) {
            Text("Žiadne pokusy o obídenie ochrany.", style = MaterialTheme.typography.bodySmall, color = NordicSuccess)
        } else {
            tamperEvents.takeLast(8).forEach { ev ->
                Text("• $ev", style = MaterialTheme.typography.labelSmall, fontFamily = FontFamily.Monospace, color = NordicOrange)
            }
        }
    }

    ParentCard {
        Text("GDPR & Súkromie", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
        OutlinedButton(onClick = onExportGdpr, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.Rounded.Download, contentDescription = null, tint = NordicGold, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Exportovať rodinné údaje (JSON)", color = NordicGold)
        }
        OutlinedButton(onClick = onDeleteGdprClick, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.Rounded.DeleteOutline, contentDescription = null, tint = NordicOrange, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Vymazať všetky údaje", color = NordicOrange)
        }
        TextButton(onClick = onSignOut, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.Rounded.Logout, contentDescription = null, tint = NordicMuted, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Odhlásiť sa", color = NordicMuted)
        }
    }
}

@Composable
private fun ParentCard(content: @Composable () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(NordicSurface, RoundedCornerShape(16.dp))
            .border(1.dp, NordicBorder, RoundedCornerShape(16.dp))
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        content()
    }
}

@Composable
private fun ParentStatBox(label: String, value: String, color: Color, modifier: Modifier = Modifier) {
    Column(
        modifier = modifier
            .background(NordicSurface, RoundedCornerShape(16.dp))
            .border(1.dp, NordicBorder, RoundedCornerShape(16.dp))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Text(value, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = color)
        Text(label, style = MaterialTheme.typography.labelSmall, color = NordicMuted)
    }
}

@Composable
private fun AddQuestDialog(
    onDismiss: () -> Unit,
    onSave: (String, String, Int, Int, Int, Boolean) -> Unit,
) {
    var title by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var xp by remember { mutableStateOf("30") }
    var coins by remember { mutableStateOf("15") }
    var minutes by remember { mutableStateOf("15") }
    var requiresPhoto by remember { mutableStateOf(true) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = NordicSurface,
        title = { Text("Nová úloha", color = NordicCream, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Názov úlohy") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = description, onValueChange = { description = it }, label = { Text("Popis (voliteľné)") }, modifier = Modifier.fillMaxWidth())
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = xp, onValueChange = { xp = it.filter(Char::isDigit) }, label = { Text("XP") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
                    OutlinedTextField(value = coins, onValueChange = { coins = it.filter(Char::isDigit) }, label = { Text("Mince") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
                    OutlinedTextField(value = minutes, onValueChange = { minutes = it.filter(Char::isDigit) }, label = { Text("Min") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Vyžadovať fotku", style = MaterialTheme.typography.bodyMedium, color = NordicCream, fontWeight = FontWeight.SemiBold)
                        Text("Dieťa musí nahrať fotku pred odoslaním", style = MaterialTheme.typography.labelSmall, color = NordicMuted)
                    }
                    Switch(
                        checked = requiresPhoto,
                        onCheckedChange = { requiresPhoto = it },
                        colors = SwitchDefaults.colors(checkedThumbColor = NordicCarbon, checkedTrackColor = NordicPurple),
                    )
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    onSave(
                        title.trim(),
                        description.trim(),
                        xp.toIntOrNull() ?: 30,
                        coins.toIntOrNull() ?: 15,
                        minutes.toIntOrNull() ?: 15,
                        requiresPhoto,
                    )
                },
                enabled = title.trim().isNotEmpty(),
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) {
                Text("Pridať", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Zrušiť", color = NordicMuted) }
        },
    )
}

@Composable
private fun AddRewardDialog(onDismiss: () -> Unit, onSave: (String, Int, Int) -> Unit) {
    var title by remember { mutableStateOf("") }
    var cost by remember { mutableStateOf("40") }
    var minutes by remember { mutableStateOf("30") }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = NordicSurface,
        title = { Text("Nová odmena", color = NordicCream, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Názov odmeny") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = cost, onValueChange = { cost = it.filter(Char::isDigit) }, label = { Text("Cena (mince)") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
                    OutlinedTextField(value = minutes, onValueChange = { minutes = it.filter(Char::isDigit) }, label = { Text("Bonus min") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { onSave(title.trim(), cost.toIntOrNull() ?: 40, minutes.toIntOrNull() ?: 0) },
                enabled = title.trim().isNotEmpty(),
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) { Text("Uložiť", fontWeight = FontWeight.Bold) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Zrušiť", color = NordicMuted) } },
    )
}

@Composable
private fun AddChildDialog(onDismiss: () -> Unit, onSave: (String, Int) -> Unit) {
    var name by remember { mutableStateOf("") }
    var age by remember { mutableStateOf("10") }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = NordicSurface,
        title = { Text("Pridať dieťa", color = NordicCream, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Meno dieťaťa") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = age, onValueChange = { age = it.filter(Char::isDigit).take(2) }, label = { Text("Vek") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(
                onClick = { onSave(name.trim(), age.toIntOrNull()?.coerceIn(3, 18) ?: 10) },
                enabled = name.trim().isNotEmpty(),
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) { Text("Pridať", fontWeight = FontWeight.Bold) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Zrušiť", color = NordicMuted) } },
    )
}

@Composable
private fun AddAppRuleDialog(onDismiss: () -> Unit, onSave: (String, String, Int) -> Unit) {
    var label by remember { mutableStateOf("") }
    var pkg by remember { mutableStateOf("") }
    var cap by remember { mutableStateOf("60") }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = NordicSurface,
        title = { Text("Pridať appku", color = NordicCream, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(value = label, onValueChange = { label = it }, label = { Text("Názov appky") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = pkg, onValueChange = { pkg = it }, label = { Text("Package (napr. com.example)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = cap, onValueChange = { cap = it.filter(Char::isDigit) }, label = { Text("Denný limit (min)") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(
                onClick = { onSave(label.trim(), pkg.trim().ifBlank { label.trim().lowercase() }, cap.toIntOrNull() ?: 60) },
                enabled = label.trim().isNotEmpty(),
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) { Text("Uložiť", fontWeight = FontWeight.Bold) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Zrušiť", color = NordicMuted) } },
    )
}

@Composable
private fun AddScheduleDialog(onDismiss: () -> Unit, onSave: (String, String, String, String) -> Unit) {
    var label by remember { mutableStateOf("") }
    var start by remember { mutableStateOf("21:00") }
    var end by remember { mutableStateOf("07:00") }
    var days by remember { mutableStateOf("Po–Ne") }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = NordicSurface,
        title = { Text("Nový časový plán", color = NordicCream, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(value = label, onValueChange = { label = it }, label = { Text("Názov (napr. Večierka)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = start, onValueChange = { start = it }, label = { Text("Od") }, singleLine = true, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = end, onValueChange = { end = it }, label = { Text("Do") }, singleLine = true, modifier = Modifier.weight(1f))
                }
                OutlinedTextField(value = days, onValueChange = { days = it }, label = { Text("Dni") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(
                onClick = { onSave(label.trim(), start.trim(), end.trim(), days.trim()) },
                enabled = label.trim().isNotEmpty(),
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) { Text("Uložiť", fontWeight = FontWeight.Bold) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Zrušiť", color = NordicMuted) } },
    )
}
