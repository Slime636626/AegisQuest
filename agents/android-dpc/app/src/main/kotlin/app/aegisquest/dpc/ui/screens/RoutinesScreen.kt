package app.aegisquest.dpc.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Bedtime
import androidx.compose.material.icons.rounded.Celebration
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.MenuBook
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.School
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.aegisquest.dpc.domain.AppCategory
import app.aegisquest.dpc.domain.GeofenceZone
import app.aegisquest.dpc.domain.Routine
import app.aegisquest.dpc.domain.RoutineAction
import app.aegisquest.dpc.domain.RoutineCondition
import app.aegisquest.dpc.domain.RoutineTemplates
import app.aegisquest.dpc.location.GeofenceZone as MapGeofenceZone
import app.aegisquest.dpc.maps.GeofenceMapScreen
import app.aegisquest.dpc.ui.theme.NordicBorder
import app.aegisquest.dpc.ui.theme.NordicCarbon
import app.aegisquest.dpc.ui.theme.NordicCream
import app.aegisquest.dpc.ui.theme.NordicGold
import app.aegisquest.dpc.ui.theme.NordicMuted
import app.aegisquest.dpc.ui.theme.NordicOrange
import app.aegisquest.dpc.ui.theme.NordicPurple
import app.aegisquest.dpc.ui.theme.NordicSuccess
import app.aegisquest.dpc.ui.theme.NordicSurface
import java.util.UUID

/**
 * Unified Routines hub replacing separate Geofencing & Schedules tabs.
 * Combines Time, Days, Location (real Google Maps picker), and Quests/Coins conditions
 * in a clean Apple-HIG spacious layout.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun RoutinesScreen(
    routines: List<Routine>,
    geofences: List<GeofenceZone>,
    hasMapsKey: Boolean,
    onToggleRoutine: (String) -> Unit,
    onSaveRoutine: (Routine) -> Unit,
    onDeleteRoutine: (String) -> Unit,
    onAddGeofence: (GeofenceZone) -> Unit,
    onDeleteGeofence: (String) -> Unit,
) {
    var showCreateDialog by remember { mutableStateOf(false) }
    var showMapPicker by remember { mutableStateOf(false) }

    if (showMapPicker) {
        Column(modifier = Modifier.fillMaxSize()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(NordicSurface)
                    .padding(horizontal = 16.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "Vyber miesto na mape",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = NordicCream,
                )
                TextButton(onClick = { showMapPicker = false }) {
                    Text("Hotovo", color = NordicGold, fontWeight = FontWeight.Bold)
                }
            }
            GeofenceMapScreen(
                zones = geofences.map {
                    MapGeofenceZone(it.id, it.name, it.latitude, it.longitude, it.radiusMeters)
                },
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
                            kind = "CUSTOM",
                        ),
                    )
                },
                onDeleteZone = onDeleteGeofence,
                modifier = Modifier.fillMaxSize(),
            )
        }
        return
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Rutiny a miesta",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold,
                    color = NordicCream,
                )
                Text(
                    text = "Čas, dni, miesta a úlohy na jednom mieste",
                    style = MaterialTheme.typography.bodySmall,
                    color = NordicMuted,
                )
            }
            Button(
                onClick = { showCreateDialog = true },
                colors = ButtonDefaults.buttonColors(
                    containerColor = NordicGold,
                    contentColor = NordicCarbon,
                ),
            ) {
                Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(4.dp))
                Text("Nová", fontWeight = FontWeight.Bold)
            }
        }

        // Quick 1-tap Templates Gallery
        Text(
            text = "Rýchle šablóny",
            style = MaterialTheme.typography.labelLarge,
            color = NordicMuted,
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            RoutineTemplates.all().forEach { tpl ->
                val alreadyAdded = routines.any { it.name.equals(tpl.name, ignoreCase = true) }
                Column(
                    modifier = Modifier
                        .width(142.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(NordicSurface)
                        .border(
                            1.dp,
                            if (alreadyAdded) NordicSuccess.copy(alpha = 0.5f) else NordicBorder,
                            RoundedCornerShape(16.dp),
                        )
                        .clickable {
                            if (!alreadyAdded) {
                                onSaveRoutine(tpl.copy(id = UUID.randomUUID().toString(), enabled = true))
                            }
                        }
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Icon(
                        imageVector = routineIcon(tpl.icon),
                        contentDescription = null,
                        tint = if (alreadyAdded) NordicSuccess else NordicGold,
                        modifier = Modifier.size(22.dp),
                    )
                    Text(
                        text = tpl.name,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = NordicCream,
                    )
                    Text(
                        text = if (alreadyAdded) "Pridaná" else "+ Pridať",
                        style = MaterialTheme.typography.labelSmall,
                        color = if (alreadyAdded) NordicSuccess else NordicGold,
                    )
                }
            }
        }

        // Active & Saved Routines
        Text(
            text = "Moje rutiny (${routines.size})",
            style = MaterialTheme.typography.labelLarge,
            color = NordicMuted,
        )
        if (routines.isEmpty()) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(NordicSurface, RoundedCornerShape(18.dp))
                    .border(1.dp, NordicBorder, RoundedCornerShape(18.dp))
                    .padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(
                    text = "Zatiaľ nemáš žiadnu rutinu",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = NordicCream,
                )
                Text(
                    text = "Ťukni na šablónu vyššie (napr. Škola alebo Večierka) alebo vytvor vlastnú rutinu.",
                    style = MaterialTheme.typography.bodySmall,
                    color = NordicMuted,
                )
            }
        } else {
            routines.forEach { routine ->
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(NordicSurface, RoundedCornerShape(18.dp))
                        .border(
                            1.dp,
                            if (routine.enabled) NordicGold.copy(alpha = 0.45f) else NordicBorder,
                            RoundedCornerShape(18.dp),
                        )
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            modifier = Modifier.weight(1f),
                        ) {
                            Icon(
                                imageVector = routineIcon(routine.icon),
                                contentDescription = null,
                                tint = if (routine.enabled) NordicGold else NordicMuted,
                                modifier = Modifier.size(22.dp),
                            )
                            Text(
                                text = routine.name,
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = NordicCream,
                            )
                        }
                        IconButton(onClick = { onDeleteRoutine(routine.id) }) {
                            Icon(
                                imageVector = Icons.Rounded.DeleteOutline,
                                contentDescription = "Odstrániť",
                                tint = NordicMuted,
                                modifier = Modifier.size(20.dp),
                            )
                        }
                        Switch(
                            checked = routine.enabled,
                            onCheckedChange = { onToggleRoutine(routine.id) },
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = NordicCarbon,
                                checkedTrackColor = NordicGold,
                            ),
                        )
                    }

                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        routine.conditions.forEach { c ->
                            RoutineChip(label = formatCondition(c), tint = NordicPurple)
                        }
                        routine.actions.forEach { a ->
                            RoutineChip(label = formatAction(a), tint = NordicSuccess)
                        }
                    }
                }
            }
        }

        // Location / Map Entry Card
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(NordicSurface, RoundedCornerShape(18.dp))
                .border(1.dp, NordicBorder, RoundedCornerShape(18.dp))
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Rounded.LocationOn, contentDescription = null, tint = NordicGold)
                Text(
                    text = "Uložené miesta (${geofences.size})",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = NordicCream,
                )
            }
            if (geofences.isNotEmpty()) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    geofences.forEach { z ->
                        RoutineChip(label = "${z.name} (${z.radiusMeters.toInt()} m)", tint = NordicGold)
                    }
                }
            }
            OutlinedButton(
                onClick = { showMapPicker = true },
                modifier = Modifier.fillMaxWidth(),
            ) {
                Icon(Icons.Rounded.LocationOn, contentDescription = null, tint = NordicGold, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("Otvoriť mapu miest", color = NordicGold, fontWeight = FontWeight.SemiBold)
            }
        }

        Spacer(Modifier.height(12.dp))
    }

    if (showCreateDialog) {
        CreateRoutineDialog(
            geofences = geofences,
            onDismiss = { showCreateDialog = false },
            onOpenMap = {
                showCreateDialog = false
                showMapPicker = true
            },
            onSave = { routine ->
                onSaveRoutine(routine)
                showCreateDialog = false
            },
        )
    }
}

@Composable
private fun CreateRoutineDialog(
    geofences: List<GeofenceZone>,
    onDismiss: () -> Unit,
    onOpenMap: () -> Unit,
    onSave: (Routine) -> Unit,
) {
    var name by remember { mutableStateOf("") }
    var startTime by remember { mutableStateOf("15:00") }
    var endTime by remember { mutableStateOf("17:00") }
    var weekdaysOnly by remember { mutableStateOf(true) }
    var selectedZoneId by remember { mutableStateOf<String?>(null) }
    var blockGames by remember { mutableStateOf(true) }
    var enableSafeWeb by remember { mutableStateOf(true) }
    var requireQuest by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = NordicSurface,
        title = { Text("Nová rutina", color = NordicCream, fontWeight = FontWeight.Bold) },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Názov rutiny") },
                    placeholder = { Text("napr. Po škole") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = startTime,
                        onValueChange = { startTime = it },
                        label = { Text("Od") },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                    OutlinedTextField(
                        value = endTime,
                        onValueChange = { endTime = it },
                        label = { Text("Do") },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    FilterChip(
                        selected = weekdaysOnly,
                        onClick = { weekdaysOnly = true },
                        label = { Text("Po–Pi") },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = NordicGold,
                            selectedLabelColor = NordicCarbon,
                        ),
                    )
                    FilterChip(
                        selected = !weekdaysOnly,
                        onClick = { weekdaysOnly = false },
                        label = { Text("Každý deň") },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = NordicGold,
                            selectedLabelColor = NordicCarbon,
                        ),
                    )
                }

                // Optional location condition
                if (geofences.isNotEmpty()) {
                    Text("Miesto (voliteľné)", style = MaterialTheme.typography.labelSmall, color = NordicMuted)
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        geofences.forEach { z ->
                            FilterChip(
                                selected = selectedZoneId == z.id,
                                onClick = { selectedZoneId = if (selectedZoneId == z.id) null else z.id },
                                label = { Text(z.name) },
                            )
                        }
                    }
                } else {
                    TextButton(onClick = onOpenMap) {
                        Icon(Icons.Rounded.LocationOn, contentDescription = null, tint = NordicGold, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Pridať miesto na mape", color = NordicGold)
                    }
                }

                // Actions
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Blokovať videohry", style = MaterialTheme.typography.bodySmall, color = NordicCream)
                    Switch(checked = blockGames, onCheckedChange = { blockGames = it })
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Zapnúť ochranu internetu", style = MaterialTheme.typography.bodySmall, color = NordicCream)
                    Switch(checked = enableSafeWeb, onCheckedChange = { enableSafeWeb = it })
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Len ak je splnená úloha", style = MaterialTheme.typography.bodySmall, color = NordicCream)
                    Switch(checked = requireQuest, onCheckedChange = { requireQuest = it })
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val conditions = buildList {
                        add(RoutineCondition.TimeWindow(startTime.trim(), endTime.trim()))
                        add(
                            RoutineCondition.DaysOfWeek(
                                if (weekdaysOnly) setOf(1, 2, 3, 4, 5) else setOf(1, 2, 3, 4, 5, 6, 7),
                            ),
                        )
                        selectedZoneId?.let { zid ->
                            val zName = geofences.firstOrNull { it.id == zid }?.name ?: "Miesto"
                            add(RoutineCondition.LocationGeofence(zid, zName))
                        }
                        if (requireQuest) {
                            add(RoutineCondition.QuestOrReward(requireCompletedQuestCount = 1))
                        }
                    }
                    val actions = buildList {
                        if (blockGames) add(RoutineAction.BlockCategories(setOf(AppCategory.VIDEO_GAMES)))
                        if (enableSafeWeb) add(RoutineAction.EnableSafeWeb)
                    }
                    onSave(
                        Routine(
                            id = UUID.randomUUID().toString(),
                            name = name.trim(),
                            icon = if (selectedZoneId != null) "location" else "clock",
                            enabled = true,
                            conditions = conditions,
                            actions = actions,
                        ),
                    )
                },
                enabled = name.trim().isNotEmpty(),
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) {
                Text("Uložiť", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Zrušiť", color = NordicMuted) }
        },
    )
}

@Composable
private fun RoutineChip(label: String, tint: androidx.compose.ui.graphics.Color) {
    Text(
        text = label,
        style = MaterialTheme.typography.labelSmall,
        color = tint,
        modifier = Modifier
            .background(tint.copy(alpha = 0.14f), RoundedCornerShape(999.dp))
            .padding(horizontal = 10.dp, vertical = 4.dp),
    )
}

private fun routineIcon(key: String): ImageVector = when (key) {
    "school" -> Icons.Rounded.School
    "bedtime" -> Icons.Rounded.Bedtime
    "menu_book" -> Icons.Rounded.MenuBook
    "celebration" -> Icons.Rounded.Celebration
    "location" -> Icons.Rounded.LocationOn
    "quest" -> Icons.Rounded.EmojiEvents
    else -> Icons.Rounded.Schedule
}

private fun formatCondition(c: RoutineCondition): String = when (c) {
    is RoutineCondition.TimeWindow -> "${c.startTime}–${c.endTime}"
    is RoutineCondition.DaysOfWeek -> when {
        c.days.size == 7 -> "Každý deň"
        c.days == setOf(1, 2, 3, 4, 5) -> "Po–Pi"
        c.days == setOf(6, 7) -> "Víkend"
        else -> "${c.days.size} dni"
    }
    is RoutineCondition.LocationGeofence -> "Miesto: ${c.zoneName}"
    is RoutineCondition.QuestOrReward -> if (c.requireCompletedQuestCount > 0) "Po splnení úlohy" else "Za ${c.minCoins} mincí"
}

private fun formatAction(a: RoutineAction): String = when (a) {
    is RoutineAction.BlockCategories -> "Blokuje: ${a.categories.joinToString { it.labelSk }}"
    is RoutineAction.AllowOnlyCategories -> "Len: ${a.categories.joinToString { it.labelSk }}"
    is RoutineAction.OverrideCategoryLimit -> "${a.category.labelSk}: ${if (a.limitMinutes < 0) "bez limitu" else "${a.limitMinutes}m"}"
    RoutineAction.EnableSafeWeb -> "Ochrana internetu"
    is RoutineAction.BlockWebDomains -> "Blokuje ${a.domains.size} stránok"
    is RoutineAction.GrantBonusMinutes -> "+${a.minutes} min"
}
