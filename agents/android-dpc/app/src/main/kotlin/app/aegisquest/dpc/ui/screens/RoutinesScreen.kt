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
import androidx.compose.material.icons.automirrored.rounded.MenuBook
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.BeachAccess
import androidx.compose.material.icons.rounded.Bedtime
import androidx.compose.material.icons.rounded.Celebration
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.School
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.aegisquest.dpc.domain.AppRule
import app.aegisquest.dpc.domain.GeofenceZone
import app.aegisquest.dpc.domain.HolidayEntry
import app.aegisquest.dpc.domain.HolidayMatchRule
import app.aegisquest.dpc.domain.Routine
import app.aegisquest.dpc.domain.RoutineAction
import app.aegisquest.dpc.domain.RoutineCondition
import app.aegisquest.dpc.domain.RoutineTemplates
import app.aegisquest.dpc.location.GeofenceZone as MapGeofenceZone
import app.aegisquest.dpc.maps.GeofenceMapScreen
import app.aegisquest.dpc.ui.components.RoutineTimelineBar
import app.aegisquest.dpc.ui.theme.NordicBorder
import app.aegisquest.dpc.ui.theme.NordicCarbon
import app.aegisquest.dpc.ui.theme.NordicCream
import app.aegisquest.dpc.ui.theme.NordicGold
import app.aegisquest.dpc.ui.theme.NordicMuted
import app.aegisquest.dpc.ui.theme.NordicPurple
import app.aegisquest.dpc.ui.theme.NordicSuccess
import app.aegisquest.dpc.ui.theme.NordicSurface
import java.util.UUID

/**
 * Unified Routines hub where EVERY routine (including quick-added templates) can be tapped
 * or edited via the full-screen `RoutineEditorScreen` with exact 7 days & international holidays.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun RoutinesScreen(
    routines: List<Routine>,
    appRules: List<AppRule> = emptyList(),
    geofences: List<GeofenceZone>,
    countryCode: String = "SK",
    holidays: List<HolidayEntry> = emptyList(),
    hasMapsKey: Boolean,
    onToggleRoutine: (String) -> Unit,
    onSaveRoutine: (Routine) -> Unit,
    onDeleteRoutine: (String) -> Unit,
    onSyncHolidays: (String) -> Unit = {},
    onAddCustomVacation: (HolidayEntry) -> Unit = {},
    onAddGeofence: (GeofenceZone) -> Unit,
    onDeleteGeofence: (String) -> Unit,
) {
    var editingRoutine by remember { mutableStateOf<Routine?>(null) }
    var showCreateEditor by remember { mutableStateOf(false) }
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
                Text("Vyber miesto na mape", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = NordicCream)
                TextButton(onClick = { showMapPicker = false }) {
                    Text("Hotovo", color = NordicGold, fontWeight = FontWeight.Bold)
                }
            }
            GeofenceMapScreen(
                zones = geofences.map { MapGeofenceZone(it.id, it.name, it.latitude, it.longitude, it.radiusMeters) },
                childLocation = null,
                hasMapsKey = hasMapsKey,
                onAddZone = { mz ->
                    onAddGeofence(GeofenceZone(mz.id, mz.name, mz.latitude, mz.longitude, mz.radiusMeters, "CUSTOM"))
                },
                onDeleteZone = onDeleteGeofence,
                modifier = Modifier.fillMaxSize(),
            )
        }
        return
    }

    if (showCreateEditor || editingRoutine != null) {
        RoutineEditorScreen(
            initialRoutine = editingRoutine,
            appRules = appRules,
            geofences = geofences,
            countryCode = countryCode,
            holidays = holidays,
            onSyncHolidays = onSyncHolidays,
            onAddCustomVacation = onAddCustomVacation,
            onOpenMapPicker = { showMapPicker = true },
            onCancel = {
                showCreateEditor = false
                editingRoutine = null
            },
            onSave = { routine ->
                onSaveRoutine(routine)
                showCreateEditor = false
                editingRoutine = null
            },
            onDelete = { id ->
                onDeleteRoutine(id)
                showCreateEditor = false
                editingRoutine = null
            },
        )
        return
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column(modifier = Modifier.weight(1f)) {
                Text("Rutiny a miesta", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = NordicCream)
                Text("Ťukni na rutinu pre úpravu dní, času a prázdnin", style = MaterialTheme.typography.bodySmall, color = NordicMuted)
            }
            Button(
                onClick = { showCreateEditor = true },
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) {
                Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(4.dp))
                Text("Nová", fontWeight = FontWeight.Bold)
            }
        }

        // 24h Routine Day Timeline (v1.0.10)
        RoutineTimelineBar(
            routines = routines,
            onRoutineClick = { editingRoutine = it },
        )

        // Quick 1-tap Templates Gallery
        Text("Rýchle šablóny", style = MaterialTheme.typography.labelLarge, color = NordicMuted)
        Row(
            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            RoutineTemplates.all().forEach { tpl ->
                val existing = routines.firstOrNull { it.name.equals(tpl.name, ignoreCase = true) }
                Column(
                    modifier = Modifier
                        .width(142.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(NordicSurface)
                        .border(
                            1.dp,
                            if (existing != null) NordicSuccess.copy(alpha = 0.5f) else NordicBorder,
                            RoundedCornerShape(16.dp),
                        )
                        .clickable {
                            if (existing != null) {
                                editingRoutine = existing
                            } else {
                                onSaveRoutine(tpl.copy(id = UUID.randomUUID().toString(), enabled = true))
                            }
                        }
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Icon(routineIcon(tpl.icon), contentDescription = null, tint = if (existing != null) NordicSuccess else NordicGold, modifier = Modifier.size(22.dp))
                    Text(tpl.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                    Text(
                        text = if (existing != null) "Upraviť" else "+ Pridať",
                        style = MaterialTheme.typography.labelSmall,
                        color = if (existing != null) NordicSuccess else NordicGold,
                    )
                }
            }
        }

        // Saved Routines (every card is clickable to edit!)
        Text("Moje rutiny (${routines.size})", style = MaterialTheme.typography.labelLarge, color = NordicMuted)
        if (routines.isEmpty()) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(NordicSurface, RoundedCornerShape(18.dp))
                    .border(1.dp, NordicBorder, RoundedCornerShape(18.dp))
                    .padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text("Zatiaľ nemáš žiadnu rutinu", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                Text("Ťukni na šablónu vyššie alebo klikni „+ Nová“ pre vytvorenie vlastnej rutiny.", style = MaterialTheme.typography.bodySmall, color = NordicMuted)
            }
        } else {
            routines.forEach { routine ->
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(18.dp))
                        .background(NordicSurface)
                        .border(1.dp, if (routine.enabled) NordicGold.copy(alpha = 0.45f) else NordicBorder, RoundedCornerShape(18.dp))
                        .clickable { editingRoutine = routine }
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.weight(1f)) {
                            Icon(routineIcon(routine.icon), contentDescription = null, tint = if (routine.enabled) NordicGold else NordicMuted, modifier = Modifier.size(22.dp))
                            Text(routine.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = NordicCream)
                        }
                        IconButton(onClick = { editingRoutine = routine }) {
                            Icon(Icons.Rounded.Edit, contentDescription = "Upraviť", tint = NordicGold, modifier = Modifier.size(20.dp))
                        }
                        IconButton(onClick = { onDeleteRoutine(routine.id) }) {
                            Icon(Icons.Rounded.DeleteOutline, contentDescription = "Odstrániť", tint = NordicMuted, modifier = Modifier.size(20.dp))
                        }
                        Switch(
                            checked = routine.enabled,
                            onCheckedChange = { onToggleRoutine(routine.id) },
                            colors = SwitchDefaults.colors(checkedThumbColor = NordicCarbon, checkedTrackColor = NordicGold),
                        )
                    }

                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        routine.conditions.forEach { c -> RoutineChip(label = formatCondition(c), tint = NordicPurple) }
                        routine.actions.forEach { a -> RoutineChip(label = formatAction(a), tint = NordicSuccess) }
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
                Text("Uložené miesta (${geofences.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
            }
            if (geofences.isNotEmpty()) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    geofences.forEach { z -> RoutineChip(label = "${z.name} (${z.radiusMeters.toInt()} m)", tint = NordicGold) }
                }
            }
            OutlinedButton(onClick = { showMapPicker = true }, modifier = Modifier.fillMaxWidth()) {
                Icon(Icons.Rounded.LocationOn, contentDescription = null, tint = NordicGold, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("Otvoriť mapu miest", color = NordicGold, fontWeight = FontWeight.SemiBold)
            }
        }
        Spacer(Modifier.height(12.dp))
    }
}

@Composable
private fun RoutineChip(label: String, tint: Color) {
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
    "menu_book" -> Icons.AutoMirrored.Rounded.MenuBook
    "beach" -> Icons.Rounded.BeachAccess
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
        else -> c.days.sorted().joinToString(",") { d ->
            listOf("Po", "Ut", "St", "Št", "Pi", "So", "Ne").getOrElse(d - 1) { "?" }
        }
    }
    is RoutineCondition.CalendarDayRule -> buildList {
        if (c.publicHolidayRule == HolidayMatchRule.SKIP_ON) add("Mimo sviatkov")
        if (c.publicHolidayRule == HolidayMatchRule.ONLY_ON) add("Len sviatky")
        if (c.schoolHolidayRule == HolidayMatchRule.SKIP_ON) add("Mimo prázdnin")
        if (c.schoolHolidayRule == HolidayMatchRule.ONLY_ON) add("Len prázdniny")
    }.joinToString(" · ").ifBlank { "Kalendár" }
    is RoutineCondition.LocationGeofence -> if (c.triggerOnEnter) "Na mieste: ${c.zoneName}" else "Mimo miesta: ${c.zoneName}"
    is RoutineCondition.QuestOrReward -> if (c.requireCompletedQuestCount > 0) "Po splnení úlohy" else "Za ${c.minCoins} Time Gems"
}

private fun formatAction(a: RoutineAction): String = when (a) {
    is RoutineAction.BlockCategories -> "Blokuje: ${a.categories.joinToString { it.labelSk }}"
    is RoutineAction.AllowOnlyCategories -> "Len: ${a.categories.joinToString { it.labelSk }}"
    is RoutineAction.OverrideCategoryLimit -> "${a.category.labelSk}: ${if (a.limitMinutes < 0) "bez limitu" else "${a.limitMinutes}m"}"
    is RoutineAction.BlockPackages -> "Blokuje ${a.packages.size} appiek"
    RoutineAction.EnableSafeWeb -> "Ochrana internetu"
    is RoutineAction.BlockWebServices -> "Web: ${a.services.size} služieb"
    is RoutineAction.BlockWebDomains -> "Web: ${a.domains.size} stránok"
    is RoutineAction.GrantBonusMinutes -> "+${a.minutes} min"
    is RoutineAction.GrantBonusCoins -> "+${a.coins} Time Gems"
}
