package app.aegisquest.dpc.domain

import app.aegisquest.dpc.location.GeofenceEvaluator
import app.aegisquest.dpc.vpn.BrowserFilterMode
import app.aegisquest.dpc.vpn.DomainFilterPolicy
import java.util.Calendar
import java.util.Locale

enum class RemainingTimeTier {
    HEALTHY_GREEN,   // >50% or unlimited
    CAUTION_GOLD,    // 20%..50%
    CRITICAL_RED,    // <20% or blocked
}

fun computeRemainingTimeTier(rule: AppRule): RemainingTimeTier {
    if (rule.blocked) return RemainingTimeTier.CRITICAL_RED
    if (rule.unlimited) return RemainingTimeTier.HEALTHY_GREEN
    if (rule.dailyCapMinutes <= 0) return RemainingTimeTier.CRITICAL_RED
    val ratio = rule.remainingMinutes.toFloat() / rule.dailyCapMinutes.toFloat()
    return when {
        ratio > 0.5f -> RemainingTimeTier.HEALTHY_GREEN
        ratio >= 0.2f -> RemainingTimeTier.CAUTION_GOLD
        else -> RemainingTimeTier.CRITICAL_RED
    }
}

data class EffectivePolicyResult(
    val activeRoutines: List<Routine>,
    val blockedPackages: Set<String>,
    val perAppLimitsMinutes: Map<String, Int>,
    val perAppUsedMinutes: Map<String, Int>,
    val webPolicy: DomainFilterPolicy,
    val bonusMinutesGranted: Int,
    val bonusCoinsGranted: Int = 0,
)

/**
 * Pure Kotlin Unified Routines Engine combining Time, Exact Days,
 * International Public & School Holidays, Geofencing, and Quests/Coins.
 */
object RoutineEvaluator {

    fun todayIsoDate(): String {
        val cal = Calendar.getInstance()
        return String.format(
            Locale.US,
            "%04d-%02d-%02d",
            cal.get(Calendar.YEAR),
            cal.get(Calendar.MONTH) + 1,
            cal.get(Calendar.DAY_OF_MONTH),
        )
    }

    fun parseMinutesOfDay(hhmm: String): Int? {
        val parts = hhmm.trim().split(":")
        if (parts.size != 2) return null
        val h = parts[0].toIntOrNull() ?: return null
        val m = parts[1].toIntOrNull() ?: return null
        if (h !in 0..23 || m !in 0..59) return null
        return h * 60 + m
    }

    fun isWithinTimeWindow(nowMinutes: Int, startHhMm: String, endHhMm: String): Boolean {
        val start = parseMinutesOfDay(startHhMm) ?: return false
        val end = parseMinutesOfDay(endHhMm) ?: return false
        return if (start <= end) {
            nowMinutes in start..end
        } else {
            nowMinutes >= start || nowMinutes <= end
        }
    }

    fun isRoutineActive(
        routine: Routine,
        state: FamilyState,
        nowHour: Int,
        nowMinute: Int,
        dayOfWeek: Int, // 1=Mon .. 7=Sun
        currentLatLng: Pair<Double, Double>? = null,
        todayIsoDate: String = todayIsoDate(),
    ): Boolean {
        if (!routine.enabled) return false
        if (routine.conditions.isEmpty()) return true
        val nowMinutes = nowHour * 60 + nowMinute

        val selectedChild = state.selectedChild
        val completedQuestCount = state.quests.count { it.status == QuestStatus.APPROVED }
        val coins = selectedChild?.coins ?: 0

        return routine.conditions.all { cond ->
            when (cond) {
                is RoutineCondition.TimeWindow ->
                    isWithinTimeWindow(nowMinutes, cond.startTime, cond.endTime)

                is RoutineCondition.DaysOfWeek ->
                    cond.days.isEmpty() || dayOfWeek in cond.days

                is RoutineCondition.CalendarDayRule -> {
                    val isPublic = HolidayCalendarService.isDateInHolidayKind(
                        todayIsoDate,
                        state.holidays,
                        HolidayKind.PUBLIC_HOLIDAY,
                    )
                    val isSchool = HolidayCalendarService.isDateInHolidayKind(
                        todayIsoDate,
                        state.holidays,
                        HolidayKind.SCHOOL_HOLIDAY,
                    )
                    val pubOk = when (cond.publicHolidayRule) {
                        HolidayMatchRule.IGNORE -> true
                        HolidayMatchRule.ONLY_ON -> isPublic
                        HolidayMatchRule.SKIP_ON -> !isPublic
                    }
                    val schOk = when (cond.schoolHolidayRule) {
                        HolidayMatchRule.IGNORE -> true
                        HolidayMatchRule.ONLY_ON -> isSchool
                        HolidayMatchRule.SKIP_ON -> !isSchool
                    }
                    pubOk && schOk
                }

                is RoutineCondition.LocationGeofence -> {
                    val latLng = currentLatLng ?: return@all false
                    val zone = state.geofences.firstOrNull { it.id == cond.zoneId } ?: return@all false
                    val dist = GeofenceEvaluator.haversineMeters(latLng.first, latLng.second, zone.latitude, zone.longitude)
                    val inside = dist <= zone.radiusMeters
                    if (cond.triggerOnEnter) inside else !inside
                }

                is RoutineCondition.QuestOrReward ->
                    completedQuestCount >= cond.requireCompletedQuestCount && coins >= cond.minCoins
            }
        }
    }

    fun evaluate(
        state: FamilyState,
        nowHour: Int,
        nowMinute: Int,
        dayOfWeek: Int,
        currentLatLng: Pair<Double, Double>? = null,
        todayIsoDate: String = todayIsoDate(),
    ): EffectivePolicyResult {
        val activeRoutines = state.routines
            .filter { isRoutineActive(it, state, nowHour, nowMinute, dayOfWeek, currentLatLng, todayIsoDate) }
            .sortedBy { it.priority }

        val blockedCategories = HashSet<AppCategory>()
        var allowOnlyCategories: Set<AppCategory>? = null
        val categoryOverrides = HashMap<AppCategory, Int>()
        val extraBlockedPackages = HashSet<String>()
        var forceSafeWeb = state.webFilter.enabled
        val extraBlockedServices = HashSet<String>()
        val extraBlockedDomains = HashSet<String>()
        var bonusMinutes = 0
        var bonusCoins = 0

        for (routine in activeRoutines) {
            for (action in routine.actions) {
                when (action) {
                    is RoutineAction.BlockCategories -> blockedCategories.addAll(action.categories)
                    is RoutineAction.AllowOnlyCategories -> {
                        val existing = allowOnlyCategories
                        allowOnlyCategories = existing?.intersect(action.categories) ?: action.categories
                    }
                    is RoutineAction.OverrideCategoryLimit -> {
                        categoryOverrides[action.category] = action.limitMinutes
                    }
                    is RoutineAction.BlockPackages -> {
                        extraBlockedPackages.addAll(action.packages.map { it.trim().lowercase() })
                    }
                    RoutineAction.EnableSafeWeb -> forceSafeWeb = true
                    is RoutineAction.BlockWebServices -> {
                        forceSafeWeb = true
                        extraBlockedServices.addAll(action.services.map { it.trim().lowercase() })
                    }
                    is RoutineAction.BlockWebDomains -> {
                        forceSafeWeb = true
                        extraBlockedDomains.addAll(action.domains.map { it.trim().lowercase() })
                    }
                    is RoutineAction.GrantBonusMinutes -> bonusMinutes += action.minutes
                    is RoutineAction.GrantBonusCoins -> bonusCoins += action.coins
                }
            }
        }

        val blockedPackages = HashSet<String>(extraBlockedPackages)
        val perAppLimits = HashMap<String, Int>()
        val perAppUsed = HashMap<String, Int>()

        for (rule in state.appRules) {
            val pkg = rule.packageName.trim().lowercase()
            if (pkg.isEmpty()) continue
            perAppUsed[pkg] = rule.usedMinutesToday

            val overrideLimit = categoryOverrides[rule.appCategory]
            val parentOrOverrideCap = when {
                overrideLimit != null -> overrideLimit
                rule.unlimited -> -1
                else -> rule.dailyCapMinutes
            }
            // Enforce STRICTER of parent/routine cap and child's voluntary self-limit
            val selfCap = rule.childSelfCapMinutes
            val effectiveCap = when {
                parentOrOverrideCap == 0 -> 0
                parentOrOverrideCap < 0 -> if (selfCap != null && selfCap > 0) selfCap else -1
                selfCap != null && selfCap > 0 -> minOf(parentOrOverrideCap, selfCap)
                else -> parentOrOverrideCap
            }
            if (effectiveCap >= 0) {
                perAppLimits[pkg] = effectiveCap
            }

            val currentAllowOnly = allowOnlyCategories
            val blockedByAllowOnly = currentAllowOnly != null && rule.appCategory !in currentAllowOnly
            val blockedByCategory = rule.appCategory in blockedCategories
            val blockedByCap = effectiveCap == 0 || (effectiveCap > 0 && rule.usedMinutesToday >= effectiveCap)

            if (rule.blocked || blockedByAllowOnly || blockedByCategory || blockedByCap || pkg in extraBlockedPackages) {
                blockedPackages.add(pkg)
            }
        }

        val webPolicy = DomainFilterPolicy(
            browserMode = if (forceSafeWeb) BrowserFilterMode.BLOCKLIST_PLUS_SERVICES else BrowserFilterMode.ALLOW_ALL,
            blockedServices = if (forceSafeWeb) state.webFilter.blockedServices + extraBlockedServices else emptySet(),
            blockedDomains = if (forceSafeWeb) state.webFilter.blockedDomains + extraBlockedDomains else emptySet(),
            allowlistDomains = state.webFilter.allowlistDomains,
            blockDoh = forceSafeWeb && state.webFilter.blockDohAndQuic,
            blockQuic = forceSafeWeb && state.webFilter.blockDohAndQuic,
        )

        return EffectivePolicyResult(
            activeRoutines = activeRoutines,
            blockedPackages = blockedPackages,
            perAppLimitsMinutes = perAppLimits,
            perAppUsedMinutes = perAppUsed,
            webPolicy = webPolicy,
            bonusMinutesGranted = bonusMinutes,
            bonusCoinsGranted = bonusCoins,
        )
    }
}

object RoutineTemplates {
    fun all(): List<Routine> = listOf(
        Routine(
            id = "tpl-school",
            name = "Škola",
            icon = "school",
            enabled = true,
            priority = 20,
            conditions = listOf(
                RoutineCondition.TimeWindow("08:00", "14:00"),
                RoutineCondition.DaysOfWeek(setOf(1, 2, 3, 4, 5)),
                RoutineCondition.CalendarDayRule(
                    publicHolidayRule = HolidayMatchRule.SKIP_ON,
                    schoolHolidayRule = HolidayMatchRule.SKIP_ON,
                ),
            ),
            actions = listOf(
                RoutineAction.AllowOnlyCategories(setOf(AppCategory.EDUCATIONAL, AppCategory.TOOLS_CREATIVITY)),
                RoutineAction.EnableSafeWeb,
            ),
        ),
        Routine(
            id = "tpl-bedtime",
            name = "Večierka",
            icon = "bedtime",
            enabled = true,
            priority = 10,
            conditions = listOf(
                RoutineCondition.TimeWindow("21:00", "07:00"),
                RoutineCondition.DaysOfWeek(setOf(1, 2, 3, 4, 5, 6, 7)),
            ),
            actions = listOf(
                RoutineAction.AllowOnlyCategories(setOf(AppCategory.TOOLS_CREATIVITY)),
                RoutineAction.EnableSafeWeb,
            ),
        ),
        Routine(
            id = "tpl-homework",
            name = "Domáce úlohy",
            icon = "menu_book",
            enabled = false,
            priority = 30,
            conditions = listOf(
                RoutineCondition.TimeWindow("15:00", "17:00"),
                RoutineCondition.DaysOfWeek(setOf(1, 2, 3, 4, 5)),
                RoutineCondition.CalendarDayRule(
                    publicHolidayRule = HolidayMatchRule.SKIP_ON,
                    schoolHolidayRule = HolidayMatchRule.SKIP_ON,
                ),
            ),
            actions = listOf(
                RoutineAction.BlockCategories(setOf(AppCategory.VIDEO_GAMES, AppCategory.SOCIAL)),
            ),
        ),
        Routine(
            id = "tpl-holidays",
            name = "Prázdniny",
            icon = "beach",
            enabled = false,
            priority = 35,
            conditions = listOf(
                RoutineCondition.DaysOfWeek(setOf(1, 2, 3, 4, 5, 6, 7)),
                RoutineCondition.CalendarDayRule(
                    publicHolidayRule = HolidayMatchRule.IGNORE,
                    schoolHolidayRule = HolidayMatchRule.ONLY_ON,
                ),
            ),
            actions = listOf(
                RoutineAction.OverrideCategoryLimit(AppCategory.VIDEO_GAMES, 90),
                RoutineAction.GrantBonusMinutes(30),
            ),
        ),
        Routine(
            id = "tpl-weekend",
            name = "Víkendová pohoda",
            icon = "celebration",
            enabled = false,
            priority = 40,
            conditions = listOf(
                RoutineCondition.DaysOfWeek(setOf(6, 7)),
            ),
            actions = listOf(
                RoutineAction.OverrideCategoryLimit(AppCategory.VIDEO_GAMES, 90),
                RoutineAction.GrantBonusMinutes(30),
            ),
        ),
    )
}
