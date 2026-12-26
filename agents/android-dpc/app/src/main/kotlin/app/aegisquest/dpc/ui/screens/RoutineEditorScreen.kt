package app.aegisquest.dpc.ui.screens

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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.MenuBook
import androidx.compose.material.icons.rounded.BeachAccess
import androidx.compose.material.icons.rounded.Bedtime
import androidx.compose.material.icons.rounded.Celebration
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.School
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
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
import androidx.compose.ui.unit.dp
import app.aegisquest.dpc.domain.AppCategory
import app.aegisquest.dpc.domain.AppRule
import app.aegisquest.dpc.domain.GeofenceZone
import app.aegisquest.dpc.domain.HolidayCalendarService
import app.aegisquest.dpc.domain.HolidayEntry
import app.aegisquest.dpc.domain.HolidayKind
import app.aegisquest.dpc.domain.HolidayMatchRule
import app.aegisquest.dpc.domain.Routine
import app.aegisquest.dpc.domain.RoutineAction
import app.aegisquest.dpc.domain.RoutineCondition
import app.aegisquest.dpc.domain.RoutineTemplates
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
import java.util.UUID

private val WEEKDAY_LABELS = listOf(
    1 to "Po",
    2 to "Ut",
    3 to "St",
    4 to "Št",
    5 to "Pi",
    6 to "So",
    7 to "Ne",
)

private val EDITOR_WEB_PRESETS = listOf(
    "tiktok" to "TikTok",
    "youtube" to "YouTube",
    "instagram" to "Instagram",
    "roblox" to "Roblox",
    "discord" to "Discord",
    "gaming_web" to "Webové hry",
    "adult_18" to "18+ obsah",
)

private val ICON_CHOICES = listOf("clock", "school", "bedtime", "menu_book", "beach", "celebration", "location")

/**
 * Full-screen Apple-HIG Create + Edit Routine Editor with:
 * - Quick template strip (when creating)
 * - Exact 7-day checkboxes (`Po Ut St Št Pi So Ne`)
 * - International Public & School Holidays sync + custom family vacation
 * - Geofence Location condition (`Na mieste | Mimo miesta`) + Google Maps picker
 * - Quests & Coins steppers
 * - Category mode (`Bez zmeny | Blokovať | Len povolené`) + limit slider + apps + web + bonuses
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun RoutineEditorScreen(
    initialRoutine: Routine?,
    appRules: List<AppRule>,
    geofences: List<GeofenceZone>,
    countryCode: String,
    holidays: List<HolidayEntry>,
    onSyncHolidays: (String) -> Unit,
    onAddCustomVacation: (HolidayEntry) -> Unit,
    onOpenMapPicker: () -> Unit,
    onCancel: () -> Unit,
    onSave: (Routine) -> Unit,
    onDelete: (String) -> Unit,
) {
    val isEditing = initialRoutine != null
    val startTimeCond = initialRoutine?.conditions?.filterIsInstance<RoutineCondition.TimeWindow>()?.firstOrNull()
    val startDaysCond = initialRoutine?.conditions?.filterIsInstance<RoutineCondition.DaysOfWeek>()?.firstOrNull()
    val startCalCond = initialRoutine?.conditions?.filterIsInstance<RoutineCondition.CalendarDayRule>()?.firstOrNull()
    val startLocCond = initialRoutine?.conditions?.filterIsInstance<RoutineCondition.LocationGeofence>()?.firstOrNull()
    val startQuestCond = initialRoutine?.conditions?.filterIsInstance<RoutineCondition.QuestOrReward>()?.firstOrNull()

    val startBlockCats = initialRoutine?.actions?.filterIsInstance<RoutineAction.BlockCategories>()?.firstOrNull()
    val startAllowCats = initialRoutine?.actions?.filterIsInstance<RoutineAction.AllowOnlyCategories>()?.firstOrNull()
    val startOverride = initialRoutine?.actions?.filterIsInstance<RoutineAction.OverrideCategoryLimit>()?.firstOrNull()
    val startBlockPkgs = initialRoutine?.actions?.filterIsInstance<RoutineAction.BlockPackages>()?.firstOrNull()
    val startSafeWeb = initialRoutine?.actions?.any { it is RoutineAction.EnableSafeWeb } == true
    val startWebServices = initialRoutine?.actions?.filterIsInstance<RoutineAction.BlockWebServices>()?.firstOrNull()
    val startWebDomains = initialRoutine?.actions?.filterIsInstance<RoutineAction.BlockWebDomains>()?.firstOrNull()
    val startBonusMin = initialRoutine?.actions?.filterIsInstance<RoutineAction.GrantBonusMinutes>()?.firstOrNull()
    val startBonusCoins = initialRoutine?.actions?.filterIsInstance<RoutineAction.GrantBonusCoins>()?.firstOrNull()

    var name by remember { mutableStateOf(initialRoutine?.name ?: "") }
    var iconKey by remember { mutableStateOf(initialRoutine?.icon ?: "clock") }
    var enabled by remember { mutableStateOf(initialRoutine?.enabled ?: true) }
    var selectedDays by remember { mutableStateOf(startDaysCond?.days?.ifEmpty { setOf(1, 2, 3, 4, 5) } ?: setOf(1, 2, 3, 4, 5)) }

    var useTimeWindow by remember { mutableStateOf(startTimeCond != null || initialRoutine == null) }
    var startTime by remember { mutableStateOf(startTimeCond?.startTime ?: "15:00") }
    var endTime by remember { mutableStateOf(startTimeCond?.endTime ?: "17:00") }

    var publicHolidayRule by remember { mutableStateOf(startCalCond?.publicHolidayRule ?: HolidayMatchRule.IGNORE) }
    var schoolHolidayRule by remember { mutableStateOf(startCalCond?.schoolHolidayRule ?: HolidayMatchRule.IGNORE) }
    var countryMenuExpanded by remember { mutableStateOf(false) }
    var showVacationForm by remember { mutableStateOf(false) }
    var vacName by remember { mutableStateOf("") }
    var vacStart by remember { mutableStateOf("2026-07-10") }
    var vacEnd by remember { mutableStateOf("2026-07-20") }

    var useLocation by remember { mutableStateOf(startLocCond != null) }
    var selectedZoneId by remember { mutableStateOf(startLocCond?.zoneId) }
    var triggerOnEnter by remember { mutableStateOf(startLocCond?.triggerOnEnter ?: true) }

    var useQuestGate by remember { mutableStateOf(startQuestCond != null) }
    var minQuests by remember { mutableIntStateOf(startQuestCond?.requireCompletedQuestCount ?: 1) }
    var minCoins by remember { mutableIntStateOf(startQuestCond?.minCoins ?: 0) }

    var categoryMode by remember {
        mutableIntStateOf(
            when {
                startAllowCats != null -> 2
                startBlockCats != null -> 1
                else -> 0
            },
        )
    } // 0=none, 1=block, 2=allowOnly
    var selectedCategories by remember {
        mutableStateOf(startAllowCats?.categories ?: startBlockCats?.categories ?: setOf(AppCategory.VIDEO_GAMES))
    }

    var useLimitOverride by remember { mutableStateOf(startOverride != null) }
    var overrideCategory by remember { mutableStateOf(startOverride?.category ?: AppCategory.VIDEO_GAMES) }
    var overrideMinutes by remember {
        mutableStateOf(
            if (startOverride != null && startOverride.limitMinutes < 0) 180f
            else (startOverride?.limitMinutes ?: 60).toFloat(),
        )
    }

    var showAppsPicker by remember { mutableStateOf(startBlockPkgs != null) }
    var blockedPackages by remember { mutableStateOf(startBlockPkgs?.packages ?: emptySet()) }

    var enableSafeWeb by remember { mutableStateOf(startSafeWeb) }
    var blockedWebServices by remember { mutableStateOf(startWebServices?.services ?: emptySet()) }
    var blockedDomains by remember { mutableStateOf(startWebDomains?.domains ?: emptySet()) }
    var domainDraft by remember { mutableStateOf("") }

    var bonusMinutes by remember { mutableStateOf((startBonusMin?.minutes ?: 0).toFloat()) }
    var bonusCoins by remember { mutableStateOf((startBonusCoins?.coins ?: 0).toFloat()) }

    fun applyTemplate(tpl: Routine) {
        name = tpl.name
        iconKey = tpl.icon
        enabled = true
        val tc = tpl.conditions.filterIsInstance<RoutineCondition.TimeWindow>().firstOrNull()
        useTimeWindow = tc != null
        if (tc != null) { startTime = tc.startTime; endTime = tc.endTime }
        val dc = tpl.conditions.filterIsInstance<RoutineCondition.DaysOfWeek>().firstOrNull()
        selectedDays = dc?.days ?: setOf(1, 2, 3, 4, 5, 6, 7)
        val cc = tpl.conditions.filterIsInstance<RoutineCondition.CalendarDayRule>().firstOrNull()
        publicHolidayRule = cc?.publicHolidayRule ?: HolidayMatchRule.IGNORE
        schoolHolidayRule = cc?.schoolHolidayRule ?: HolidayMatchRule.IGNORE

        val bc = tpl.actions.filterIsInstance<RoutineAction.BlockCategories>().firstOrNull()
        val ac = tpl.actions.filterIsInstance<RoutineAction.AllowOnlyCategories>().firstOrNull()
        categoryMode = when {
            ac != null -> 2
            bc != null -> 1
            else -> 0
        }
        selectedCategories = ac?.categories ?: bc?.categories ?: setOf(AppCategory.VIDEO_GAMES)

        val ov = tpl.actions.filterIsInstance<RoutineAction.OverrideCategoryLimit>().firstOrNull()
        useLimitOverride = ov != null
        if (ov != null) {
            overrideCategory = ov.category
            overrideMinutes = if (ov.limitMinutes < 0) 180f else ov.limitMinutes.toFloat()
        }
        enableSafeWeb = tpl.actions.any { it is RoutineAction.EnableSafeWeb }
        bonusMinutes = (tpl.actions.filterIsInstance<RoutineAction.GrantBonusMinutes>().firstOrNull()?.minutes ?: 0).toFloat()
        bonusCoins = (tpl.actions.filterIsInstance<RoutineAction.GrantBonusCoins>().firstOrNull()?.coins ?: 0).toFloat()
    }

    val pubCount = holidays.count { it.kind == HolidayKind.PUBLIC_HOLIDAY }
    val schCount = holidays.count { it.kind == HolidayKind.SCHOOL_HOLIDAY || it.kind == HolidayKind.FAMILY_VACATION }

    Column(modifier = Modifier.fillMaxSize().background(NordicCarbon)) {
        // Sticky Apple-HIG Top Bar
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(NordicSurface)
                .padding(horizontal = 12.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            TextButton(onClick = onCancel) { Text("Zrušiť", color = NordicMuted) }
            Text(
                text = if (isEditing) "Upraviť rutinu" else "Nová rutina",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = NordicCream,
            )
            Button(
                onClick = {
                    val conditions = buildList {
                        if (selectedDays.isNotEmpty()) add(RoutineCondition.DaysOfWeek(selectedDays))
                        if (useTimeWindow) add(RoutineCondition.TimeWindow(startTime.trim(), endTime.trim()))
                        if (publicHolidayRule != HolidayMatchRule.IGNORE || schoolHolidayRule != HolidayMatchRule.IGNORE) {
                            add(RoutineCondition.CalendarDayRule(publicHolidayRule, schoolHolidayRule))
                        }
                        if (useLocation && selectedZoneId != null) {
                            val zName = geofences.firstOrNull { it.id == selectedZoneId }?.name ?: "Miesto"
                            add(RoutineCondition.LocationGeofence(selectedZoneId!!, zName, triggerOnEnter))
                        }
                        if (useQuestGate && (minQuests > 0 || minCoins > 0)) {
                            add(RoutineCondition.QuestOrReward(minQuests, minCoins))
                        }
                    }
                    val actions = buildList {
                        if (categoryMode == 1 && selectedCategories.isNotEmpty()) {
                            add(RoutineAction.BlockCategories(selectedCategories))
                        } else if (categoryMode == 2 && selectedCategories.isNotEmpty()) {
                            add(RoutineAction.AllowOnlyCategories(selectedCategories))
                        }
                        if (useLimitOverride) {
                            val mins = overrideMinutes.toInt()
                            add(RoutineAction.OverrideCategoryLimit(overrideCategory, if (mins >= 180) -1 else mins))
                        }
                        if (blockedPackages.isNotEmpty()) add(RoutineAction.BlockPackages(blockedPackages))
                        if (enableSafeWeb) add(RoutineAction.EnableSafeWeb)
                        if (blockedWebServices.isNotEmpty()) add(RoutineAction.BlockWebServices(blockedWebServices))
                        if (blockedDomains.isNotEmpty()) add(RoutineAction.BlockWebDomains(blockedDomains))
                        if (bonusMinutes.toInt() > 0) add(RoutineAction.GrantBonusMinutes(bonusMinutes.toInt()))
                        if (bonusCoins.toInt() > 0) add(RoutineAction.GrantBonusCoins(bonusCoins.toInt()))
                    }
                    onSave(
                        Routine(
                            id = initialRoutine?.id ?: UUID.randomUUID().toString(),
                            name = name.trim(),
                            icon = iconKey,
                            enabled = enabled,
                            priority = initialRoutine?.priority ?: 25,
                            conditions = conditions,
                            actions = actions,
                        ),
                    )
                },
                enabled = name.trim().isNotEmpty(),
                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
            ) { Text("Uložiť", fontWeight = FontWeight.Bold) }
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            if (!isEditing) {
                Text("Rýchly štart zo šablóny", style = MaterialTheme.typography.labelLarge, color = NordicMuted)
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    RoutineTemplates.all().forEach { tpl ->
                        FilterChip(
                            selected = name == tpl.name,
                            onClick = { applyTemplate(tpl) },
                            label = { Text(tpl.name) },
                            leadingIcon = {
                                Icon(editorIcon(tpl.icon), contentDescription = null, modifier = Modifier.size(16.dp))
                            },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = NordicGold,
                                selectedLabelColor = NordicCarbon,
                            ),
                        )
                    }
                }
            }

            // Name, icon & enabled
            EditorCard {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Názov rutiny") },
                    placeholder = { Text("napr. Večierka") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    ICON_CHOICES.forEach { key ->
                        Box(
                            modifier = Modifier
                                .size(40.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (iconKey == key) NordicGold else NordicSurfaceElevated)
                                .clickable { iconKey = key },
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                editorIcon(key),
                                contentDescription = null,
                                tint = if (iconKey == key) NordicCarbon else NordicCream,
                                modifier = Modifier.size(20.dp),
                            )
                        }
                    }
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Rutina je aktívna", style = MaterialTheme.typography.bodyMedium, color = NordicCream, fontWeight = FontWeight.SemiBold)
                    Switch(checked = enabled, onCheckedChange = { enabled = it })
                }
            }

            // 7 Exact Weekdays
            EditorCard {
                Text("Dni v týždni", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    WEEKDAY_LABELS.forEach { (dayNum, label) ->
                        val active = dayNum in selectedDays
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .height(42.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (active) NordicGold else NordicSurfaceElevated)
                                .clickable {
                                    selectedDays = if (active) selectedDays - dayNum else selectedDays + dayNum
                                },
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                text = label,
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                                color = if (active) NordicCarbon else NordicMuted,
                            )
                        }
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(selected = selectedDays == setOf(1, 2, 3, 4, 5), onClick = { selectedDays = setOf(1, 2, 3, 4, 5) }, label = { Text("Po–Pi") })
                    FilterChip(selected = selectedDays == setOf(6, 7), onClick = { selectedDays = setOf(6, 7) }, label = { Text("Víkend") })
                    FilterChip(selected = selectedDays.size == 7, onClick = { selectedDays = setOf(1, 2, 3, 4, 5, 6, 7) }, label = { Text("Všetky") })
                }
            }

            // Time Window
            EditorCard {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Časové okno", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                    Switch(checked = useTimeWindow, onCheckedChange = { useTimeWindow = it })
                }
                AnimatedVisibility(visible = useTimeWindow) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            OutlinedTextField(value = startTime, onValueChange = { startTime = it }, label = { Text("Od") }, singleLine = true, modifier = Modifier.weight(1f))
                            OutlinedTextField(value = endTime, onValueChange = { endTime = it }, label = { Text("Do") }, singleLine = true, modifier = Modifier.weight(1f))
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("08:00" to "14:00", "15:00" to "17:00", "21:00" to "07:00").forEach { (s, e) ->
                                FilterChip(
                                    selected = startTime == s && endTime == e,
                                    onClick = { startTime = s; endTime = e },
                                    label = { Text("$s–$e") },
                                )
                            }
                        }
                    }
                }
            }

            // International Public & School Holidays
            EditorCard {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Sviatky a prázdniny", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                        Text(
                            text = "${countryCode.uppercase()} · $pubCount sviatkov · $schCount prázdnin",
                            style = MaterialTheme.typography.labelSmall,
                            color = NordicGoldBright,
                        )
                    }
                    Box {
                        OutlinedButton(onClick = { countryMenuExpanded = true }) {
                            Text(HolidayCalendarService.countryLabelSk(countryCode), color = NordicCream)
                        }
                        DropdownMenu(expanded = countryMenuExpanded, onDismissRequest = { countryMenuExpanded = false }) {
                            HolidayCalendarService.SUPPORTED_COUNTRIES.forEach { c ->
                                DropdownMenuItem(
                                    text = { Text("${c.code} — ${c.labelSk}") },
                                    onClick = {
                                        countryMenuExpanded = false
                                        onSyncHolidays(c.code)
                                    },
                                )
                            }
                        }
                    }
                }
                OutlinedButton(onClick = { onSyncHolidays(countryCode) }, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Rounded.Refresh, contentDescription = null, tint = NordicGold, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Načítať prázdniny", color = NordicGold)
                }

                Text("Štátne sviatky", style = MaterialTheme.typography.labelMedium, color = NordicMuted)
                HolidayRuleSegment(publicHolidayRule) { publicHolidayRule = it }

                Text("Školské prázdniny", style = MaterialTheme.typography.labelMedium, color = NordicMuted)
                HolidayRuleSegment(schoolHolidayRule) { schoolHolidayRule = it }

                TextButton(onClick = { showVacationForm = !showVacationForm }) {
                    Text(if (showVacationForm) "Skryť vlastnú dovolenku" else "+ Vlastná dovolenka", color = NordicGold)
                }
                AnimatedVisibility(visible = showVacationForm) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = vacName, onValueChange = { vacName = it }, label = { Text("Názov dovolenky") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(value = vacStart, onValueChange = { vacStart = it }, label = { Text("Od (YYYY-MM-DD)") }, singleLine = true, modifier = Modifier.weight(1f))
                            OutlinedTextField(value = vacEnd, onValueChange = { vacEnd = it }, label = { Text("Do (YYYY-MM-DD)") }, singleLine = true, modifier = Modifier.weight(1f))
                        }
                        Button(
                            onClick = {
                                if (vacName.isNotBlank() && vacStart.length == 10 && vacEnd.length == 10) {
                                    onAddCustomVacation(
                                        HolidayEntry(
                                            id = "vac_${UUID.randomUUID()}",
                                            name = vacName.trim(),
                                            startDate = vacStart.trim(),
                                            endDate = vacEnd.trim(),
                                            kind = HolidayKind.FAMILY_VACATION,
                                            countryCode = countryCode,
                                        ),
                                    )
                                    vacName = ""
                                    showVacationForm = false
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
                        ) { Text("Pridať dovolenku", fontWeight = FontWeight.Bold) }
                    }
                }
            }

            // Location Condition
            EditorCard {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Miesto (voliteľné)", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                    Switch(checked = useLocation, onCheckedChange = { useLocation = it })
                }
                AnimatedVisibility(visible = useLocation) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (geofences.isNotEmpty()) {
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                geofences.forEach { z ->
                                    FilterChip(
                                        selected = selectedZoneId == z.id,
                                        onClick = { selectedZoneId = z.id },
                                        label = { Text(z.name) },
                                        colors = FilterChipDefaults.filterChipColors(selectedContainerColor = NordicGold, selectedLabelColor = NordicCarbon),
                                    )
                                }
                            }
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FilterChip(selected = triggerOnEnter, onClick = { triggerOnEnter = true }, label = { Text("Na mieste") })
                            FilterChip(selected = !triggerOnEnter, onClick = { triggerOnEnter = false }, label = { Text("Mimo miesta") })
                        }
                        OutlinedButton(onClick = onOpenMapPicker, modifier = Modifier.fillMaxWidth()) {
                            Icon(Icons.Rounded.LocationOn, contentDescription = null, tint = NordicGold, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Vybrať na Google Mape", color = NordicGold)
                        }
                    }
                }
            }

            // Quests & Coins Gate
            EditorCard {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Úlohy a mince (voliteľné)", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                    Switch(checked = useQuestGate, onCheckedChange = { useQuestGate = it })
                }
                AnimatedVisibility(visible = useQuestGate) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        StepperRow("Min. úloh dnes", minQuests) { minQuests = it.coerceIn(0, 20) }
                        StepperRow("Min. mincí", minCoins, step = 10) { minCoins = it.coerceIn(0, 500) }
                    }
                }
            }

            // Actions
            EditorCard {
                Text("Čo sa stane (akcie)", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = NordicCream)
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("Bez zmeny", "Blokovať", "Len povolené").forEachIndexed { idx, label ->
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (categoryMode == idx) NordicGold else NordicSurfaceElevated)
                                .clickable { categoryMode = idx }
                                .padding(vertical = 8.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(label, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = if (categoryMode == idx) NordicCarbon else NordicMuted)
                        }
                    }
                }
                AnimatedVisibility(visible = categoryMode != 0) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        AppCategory.entries.forEach { cat ->
                            val sel = cat in selectedCategories
                            FilterChip(
                                selected = sel,
                                onClick = { selectedCategories = if (sel) selectedCategories - cat else selectedCategories + cat },
                                label = { Text(cat.labelSk) },
                                colors = FilterChipDefaults.filterChipColors(selectedContainerColor = NordicPurple, selectedLabelColor = NordicCarbon),
                            )
                        }
                    }
                }

                // Category limit override slider
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Zmeniť limit kategórie", style = MaterialTheme.typography.bodySmall, color = NordicCream)
                    Switch(checked = useLimitOverride, onCheckedChange = { useLimitOverride = it })
                }
                AnimatedVisibility(visible = useLimitOverride) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            AppCategory.entries.forEach { cat ->
                                FilterChip(
                                    selected = overrideCategory == cat,
                                    onClick = { overrideCategory = cat },
                                    label = { Text(cat.labelSk) },
                                )
                            }
                        }
                        Text(
                            text = if (overrideMinutes >= 180f) "Bez limitu" else "${overrideMinutes.toInt()} min denne",
                            style = MaterialTheme.typography.labelLarge,
                            color = NordicGoldBright,
                            fontWeight = FontWeight.Bold,
                        )
                        Slider(
                            value = overrideMinutes,
                            onValueChange = { overrideMinutes = it },
                            valueRange = 0f..180f,
                            colors = SliderDefaults.colors(thumbColor = NordicGold, activeTrackColor = NordicGold),
                        )
                    }
                }

                // Specific apps
                if (appRules.isNotEmpty()) {
                    TextButton(onClick = { showAppsPicker = !showAppsPicker }) {
                        Text(if (showAppsPicker) "Skryť konkrétne aplikácie" else "Konkrétne aplikácie (${blockedPackages.size})", color = NordicGold)
                    }
                    AnimatedVisibility(visible = showAppsPicker) {
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            appRules.take(24).forEach { app ->
                                val sel = app.packageName in blockedPackages
                                FilterChip(
                                    selected = sel,
                                    onClick = { blockedPackages = if (sel) blockedPackages - app.packageName else blockedPackages + app.packageName },
                                    label = { Text(app.label) },
                                    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = NordicOrange, selectedLabelColor = NordicCarbon),
                                )
                            }
                        }
                    }
                }

                // Web protection
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Ochrana internetu", style = MaterialTheme.typography.bodySmall, color = NordicCream)
                    Switch(checked = enableSafeWeb, onCheckedChange = { enableSafeWeb = it })
                }
                AnimatedVisibility(visible = enableSafeWeb) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            EDITOR_WEB_PRESETS.forEach { (id, label) ->
                                val sel = id in blockedWebServices
                                FilterChip(
                                    selected = sel,
                                    onClick = { blockedWebServices = if (sel) blockedWebServices - id else blockedWebServices + id },
                                    label = { Text(label) },
                                    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = NordicOrange, selectedLabelColor = NordicCarbon),
                                )
                            }
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            OutlinedTextField(value = domainDraft, onValueChange = { domainDraft = it }, label = { Text("Doména") }, singleLine = true, modifier = Modifier.weight(1f))
                            Button(
                                onClick = {
                                    val clean = domainDraft.trim().lowercase().removePrefix("https://").removePrefix("http://").substringBefore("/")
                                    if (clean.isNotBlank()) {
                                        blockedDomains = blockedDomains + clean
                                        domainDraft = ""
                                    }
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
                            ) { Text("Pridať") }
                        }
                    }
                }

                // Bonus rewards
                Text("Odmena: +${bonusMinutes.toInt()} min · +${bonusCoins.toInt()} mincí", style = MaterialTheme.typography.bodySmall, color = NordicSuccess)
                Slider(value = bonusMinutes, onValueChange = { bonusMinutes = it }, valueRange = 0f..60f)
                Slider(value = bonusCoins, onValueChange = { bonusCoins = it }, valueRange = 0f..100f)
            }

            if (isEditing && initialRoutine != null) {
                OutlinedButton(
                    onClick = { onDelete(initialRoutine.id) },
                    modifier = Modifier.fillMaxWidth().height(50.dp),
                ) {
                    Icon(Icons.Rounded.DeleteOutline, contentDescription = null, tint = NordicOrange)
                    Spacer(Modifier.width(8.dp))
                    Text("Odstrániť rutinu", color = NordicOrange, fontWeight = FontWeight.Bold)
                }
            }
            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable
private fun HolidayRuleSegment(
    selected: HolidayMatchRule,
    onSelect: (HolidayMatchRule) -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth().background(NordicSurfaceElevated, RoundedCornerShape(10.dp)).padding(3.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        HolidayMatchRule.entries.forEach { rule ->
            val active = selected == rule
            Box(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(8.dp))
                    .background(if (active) NordicGold else Color.Transparent)
                    .clickable { onSelect(rule) }
                    .padding(vertical = 7.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = rule.labelSk,
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                    color = if (active) NordicCarbon else NordicMuted,
                )
            }
        }
    }
}

@Composable
private fun StepperRow(label: String, value: Int, step: Int = 1, onValueChange: (Int) -> Unit) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = NordicCream)
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { onValueChange(value - step) }) { Text("-", color = NordicOrange) }
            Text(value.toString(), style = MaterialTheme.typography.titleSmall, color = NordicGoldBright, fontWeight = FontWeight.Bold)
            OutlinedButton(onClick = { onValueChange(value + step) }) { Text("+", color = NordicGold) }
        }
    }
}

@Composable
private fun EditorCard(content: @Composable () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(NordicSurface, RoundedCornerShape(18.dp))
            .border(1.dp, NordicBorder, RoundedCornerShape(18.dp))
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        content()
    }
}

private fun editorIcon(key: String): ImageVector = when (key) {
    "school" -> Icons.Rounded.School
    "bedtime" -> Icons.Rounded.Bedtime
    "menu_book" -> Icons.AutoMirrored.Rounded.MenuBook
    "beach" -> Icons.Rounded.BeachAccess
    "celebration" -> Icons.Rounded.Celebration
    "location" -> Icons.Rounded.LocationOn
    else -> Icons.Rounded.Schedule
}
