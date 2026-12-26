package app.aegisquest.dpc.domain

import app.aegisquest.dpc.location.GeofenceEvaluator
import app.aegisquest.dpc.vpn.BrowserFilterMode
import app.aegisquest.dpc.vpn.DomainFilterPolicy

enum class RemainingTimeTier {
    HEALTHY_GREEN,   // >50% or unlimited
    CAUTION_GOLD,    // 20%..50%
    CRITICAL_RED,    // <20% or blocked
}

/**
 * Dynamic color-coded remaining-time helper for Child app cards & detail sheet.
 */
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
)

/**
 * Pure Kotlin Unified Routines Engine combining Time, Days, Geofencing, and Quests/Coins
 * into a single effective policy fed into BOTH AccessibilityService and VpnService.
 */
object RoutineEvaluator {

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
            // Overnight wrap (e.g. 21:00 -> 07:00)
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
    ): EffectivePolicyResult {
        val activeRoutines = state.routines
            .filter { isRoutineActive(it, state, nowHour, nowMinute, dayOfWeek, currentLatLng) }
            .sortedBy { it.priority }

        val blockedCategories = HashSet<AppCategory>()
        var allowOnlyCategories: Set<AppCategory>? = null
        val categoryOverrides = HashMap<AppCategory, Int>()
        var forceSafeWeb = state.webFilter.enabled
        val extraBlockedDomains = HashSet<String>()
        var bonusMinutes = 0

        for (routine in activeRoutines) {
            for (action in routine.actions) {
                when (action) {
                    is RoutineAction.BlockCategories -> blockedCategories.addAll(action.categories)
                    is RoutineAction.AllowOnlyCategories -> {
                        allowOnlyCategories = if (allowOnlyCategories == null) {
                            action.categories
                        } else {
                            allowOnlyCategories!!.intersect(action.categories)
                        }
                    }
                    is RoutineAction.OverrideCategoryLimit -> {
                        categoryOverrides[action.category] = action.limitMinutes
                    }
                    RoutineAction.EnableSafeWeb -> forceSafeWeb = true
                    is RoutineAction.BlockWebDomains -> extraBlockedDomains.addAll(action.domains)
                    is RoutineAction.GrantBonusMinutes -> bonusMinutes += action.minutes
                }
            }
        }

        val blockedPackages = HashSet<String>()
        val perAppLimits = HashMap<String, Int>()
        val perAppUsed = HashMap<String, Int>()

        for (rule in state.appRules) {
            val pkg = rule.packageName.trim().lowercase()
            if (pkg.isEmpty()) continue
            perAppUsed[pkg] = rule.usedMinutesToday

            val overrideLimit = categoryOverrides[rule.appCategory]
            val effectiveCap = when {
                overrideLimit != null -> overrideLimit
                rule.unlimited -> -1
                else -> rule.dailyCapMinutes
            }
            if (effectiveCap >= 0) {
                perAppLimits[pkg] = effectiveCap
            }

            val blockedByAllowOnly = allowOnlyCategories != null && rule.appCategory !in allowOnlyCategories!!
            val blockedByCategory = rule.appCategory in blockedCategories
            val blockedByCap = effectiveCap == 0 || (effectiveCap > 0 && rule.usedMinutesToday >= effectiveCap)

            if (rule.blocked || blockedByAllowOnly || blockedByCategory || blockedByCap) {
                blockedPackages.add(pkg)
            }
        }

        val webPolicy = DomainFilterPolicy(
            browserMode = if (forceSafeWeb) BrowserFilterMode.BLOCKLIST_PLUS_SERVICES else BrowserFilterMode.ALLOW_ALL,
            blockedServices = if (forceSafeWeb) state.webFilter.blockedServices else emptySet(),
            blockedDomains = if (forceSafeWeb) {
                state.webFilter.blockedDomains + extraBlockedDomains
            } else {
                emptySet()
            },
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
            ),
            actions = listOf(
                RoutineAction.BlockCategories(setOf(AppCategory.VIDEO_GAMES, AppCategory.SOCIAL)),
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
