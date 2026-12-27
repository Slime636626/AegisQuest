package app.aegisquest.dpc.domain

enum class DeviceRole {
    UNCONFIGURED,
    PARENT_ONLY_DEVICE,
    CHILD_DEVICE,
}

enum class AppMode {
    ONBOARDING,
    PARENT_DASHBOARD,
    CHILD_LAUNCHER,
    SHIELD_WIZARD,
}

data class ParentAuditEntry(
    val id: String,
    val actorEmail: String,
    val childId: String = "",
    val childName: String = "",
    val actionType: String,
    val summarySk: String,
    val authMethod: String = "PASSWORD", // PASSWORD, GOOGLE, OFFLINE_TOTP
    val timestampMs: Long = 0L,
)

enum class QuestStatus {
    ACTIVE,
    PENDING_APPROVAL,
    APPROVED,
    REJECTED,
}

enum class AlertSeverity {
    INFO,
    WARNING,
    CRITICAL,
}

data class ChildProfile(
    val id: String,
    val name: String,
    val age: Int = 10,
    val xp: Int = 0,
    val coins: Int = 0,            // 💎 Time Gems — Parent-only currency (quests, valued habits, direct parent grant)
    val cosmeticGems: Int = 50,    // 🪙 Coins — Cosmetic currency (habits, goals, streaks, mini-game)
    val level: Int = 1,
    val streakDays: Int = 0,
    val dailyLimitMinutes: Int = 120,
    val usedMinutesToday: Int = 0,
    val usedSecondsToday: Long = 0L,
    val pairingCode: String = "",
    val avatar: HeroAvatarConfig = HeroAvatarConfig(),
    val childSelfDailyLimitMinutes: Int? = null,
    val heroEnergy: Int = 2,
    val miniGamePlaysToday: Int = 0,
    val lastMiniGameDate: String = "",
) {
    val effectiveDailyLimitMinutes: Int
        get() = ChildSelfLimitGuard.effectiveChildDailyLimit(this)

    val remainingSeconds: Long
        get() {
            val used = maxOf(usedSecondsToday, usedMinutesToday * 60L)
            return (effectiveDailyLimitMinutes * 60L - used).coerceAtLeast(0L)
        }

    val remainingMinutes: Int
        get() = (remainingSeconds / 60L).toInt().coerceAtLeast(0)
}

data class QuestItem(
    val id: String,
    val childId: String = "",
    val title: String,
    val description: String = "",
    val rewardXp: Int = 25,
    val rewardCoins: Int = 15,
    val rewardMinutes: Int = 15,
    val requiresPhotoProof: Boolean = false,
    val status: QuestStatus = QuestStatus.ACTIVE,
    val photoUri: String? = null,
    val submittedAtMs: Long = 0L,
    val rejectionNote: String? = null,
)

data class RewardItem(
    val id: String,
    val title: String,
    val description: String = "",
    val costCoins: Int = 30,
    val bonusMinutes: Int = 15,
    val redeemedCount: Int = 0,
)

object ShopStarterPack {
    fun defaultItems(): List<RewardItem> = listOf(
        RewardItem(
            id = "starter_15m",
            title = "+15 min času navyše",
            description = "Okamžitý bonus k dnešnému času.",
            costCoins = 20,
            bonusMinutes = 15,
        ),
        RewardItem(
            id = "starter_30m_weekend",
            title = "+30 min víkendový bonus",
            description = "Extra čas na víkendové hranie.",
            costCoins = 35,
            bonusMinutes = 30,
        ),
        RewardItem(
            id = "starter_movie",
            title = "Výber filmu na rodinný večer",
            description = "Dnes vyberáš film pre celú rodinu.",
            costCoins = 50,
            bonusMinutes = 0,
        ),
        RewardItem(
            id = "starter_dinner",
            title = "Obľúbená večera podľa výberu",
            description = "Rodič pripraví alebo objedná tvoju obľúbenú večeru.",
            costCoins = 60,
            bonusMinutes = 0,
        ),
        RewardItem(
            id = "starter_1h_game",
            title = "1 hodina bez limitu na obľúbenú hru",
            description = "60 minút navyše na vybranú hru.",
            costCoins = 75,
            bonusMinutes = 60,
        ),
    )

    fun addStarterPack(existing: List<RewardItem>): List<RewardItem> {
        val existingTitles = existing.map { it.title.trim().lowercase() }.toSet()
        val toAdd = defaultItems().filter { it.title.trim().lowercase() !in existingTitles }
        return existing + toAdd
    }

    fun upsertReward(existing: List<RewardItem>, reward: RewardItem): List<RewardItem> {
        val idx = existing.indexOfFirst { it.id == reward.id }
        return if (idx >= 0) {
            existing.toMutableList().apply { set(idx, reward) }
        } else {
            existing + reward
        }
    }

    fun deleteReward(existing: List<RewardItem>, rewardId: String): List<RewardItem> =
        existing.filterNot { it.id == rewardId }
}

data class AppRule(
    val packageName: String,
    val label: String,
    val category: String = "Ostatné",
    val blocked: Boolean = false,
    val dailyCapMinutes: Int = 60,
    val usedMinutesToday: Int = 0,
    val usedSecondsToday: Long = 0L,
    val isSystemApp: Boolean = false,
    val isInstalled: Boolean = true,
    val appCategory: AppCategory = AppCategory.OTHER,
    val tags: List<String> = emptyList(),
    val unlimited: Boolean = false,
    val childSelfCapMinutes: Int? = null,
) {
    val effectiveCapMinutes: Int
        get() = ChildSelfLimitGuard.effectiveCapMinutes(this)

    val remainingSeconds: Long
        get() {
            val cap = effectiveCapMinutes
            if (cap < 0) return Long.MAX_VALUE
            val used = maxOf(usedSecondsToday, usedMinutesToday * 60L)
            return (cap * 60L - used).coerceAtLeast(0L)
        }

    val remainingMinutes: Int
        get() {
            val cap = effectiveCapMinutes
            return if (cap < 0) Int.MAX_VALUE else (remainingSeconds / 60L).toInt().coerceAtLeast(0)
        }
}

data class CategoryLimit(
    val category: AppCategory,
    val dailyLimitMinutes: Int = category.defaultDailyMinutes, // -1 = unlimited, 0 = blocked
    val blocked: Boolean = false,
)

data class WebFilterPolicy(
    val enabled: Boolean = false,
    val safeSearch: Boolean = true,
    val blockDohAndQuic: Boolean = true,
    val blockedServices: Set<String> = emptySet(),
    val blockedDomains: Set<String> = emptySet(),
    val allowlistDomains: Set<String> = emptySet(),
)

data class ScheduleRule(
    val id: String,
    val label: String,
    val startTime: String = "21:00",
    val endTime: String = "07:00",
    val daysLabel: String = "Po–Pi",
    val active: Boolean = true,
)

data class GeofenceZone(
    val id: String,
    val name: String,
    val latitude: Double = 48.1486,
    val longitude: Double = 17.1077,
    val radiusMeters: Double = 250.0,
    val kind: String = "HOME",
)

sealed interface RoutineCondition {
    data class TimeWindow(val startTime: String, val endTime: String) : RoutineCondition
    data class DaysOfWeek(val days: Set<Int>) : RoutineCondition // 1=Mon .. 7=Sun
    data class CalendarDayRule(
        val publicHolidayRule: HolidayMatchRule = HolidayMatchRule.IGNORE,
        val schoolHolidayRule: HolidayMatchRule = HolidayMatchRule.IGNORE,
    ) : RoutineCondition
    data class LocationGeofence(val zoneId: String, val zoneName: String, val triggerOnEnter: Boolean = true) : RoutineCondition
    data class QuestOrReward(val requireCompletedQuestCount: Int = 0, val minCoins: Int = 0) : RoutineCondition
}

sealed interface RoutineAction {
    data class BlockCategories(val categories: Set<AppCategory>) : RoutineAction
    data class AllowOnlyCategories(val categories: Set<AppCategory>) : RoutineAction
    data class OverrideCategoryLimit(val category: AppCategory, val limitMinutes: Int) : RoutineAction
    data class BlockPackages(val packages: Set<String>) : RoutineAction
    data object EnableSafeWeb : RoutineAction
    data class BlockWebServices(val services: Set<String>) : RoutineAction
    data class BlockWebDomains(val domains: Set<String>) : RoutineAction
    data class GrantBonusMinutes(val minutes: Int) : RoutineAction
    data class GrantBonusCoins(val coins: Int) : RoutineAction
}

data class Routine(
    val id: String,
    val name: String,
    val icon: String = "clock",
    val enabled: Boolean = true,
    val priority: Int = 10,
    val conditions: List<RoutineCondition> = emptyList(),
    val actions: List<RoutineAction> = emptyList(),
)

data class FamilyAlert(
    val id: String,
    val title: String,
    val message: String,
    val timestampMs: Long = 0L,
    val severity: AlertSeverity = AlertSeverity.INFO,
    val resolved: Boolean = false,
    val kind: String = "GENERAL", // "GENERAL" | "TIME_REQUEST"
    val childId: String = "",
    val targetPackageName: String? = null, // null = Denný limit
    val targetAppLabel: String? = null,
    val requestedMinutes: Int = 0,
)

/**
 * Root production family state.
 * Starts completely empty — ZERO mock or example family data!
 */
data class FamilyState(
    val familyId: String = "",
    val familyName: String = "",
    val parentEmail: String = "",
    val coParentEmails: List<String> = emptyList(),
    val totpSecret: String = "",
    val auditLog: List<ParentAuditEntry> = emptyList(),
    val parentPin: String = "2580", // Deprecated legacy field; replaced by Parent Account Auth + 5-min TOTP
    val children: List<ChildProfile> = emptyList(),
    val selectedChildId: String = "",
    val quests: List<QuestItem> = emptyList(),
    val rewards: List<RewardItem> = emptyList(),
    val appRules: List<AppRule> = emptyList(),
    val categoryLimits: List<CategoryLimit> = emptyList(),
    val webFilter: WebFilterPolicy = WebFilterPolicy(),
    val routines: List<Routine> = emptyList(),
    val schedules: List<ScheduleRule> = emptyList(),
    val geofences: List<GeofenceZone> = emptyList(),
    val alerts: List<FamilyAlert> = emptyList(),
    val habits: List<HabitGoal> = emptyList(),
    val parentMessages: List<ParentMessage> = emptyList(),
    val countryCode: String = "SK",
    val holidays: List<HolidayEntry> = emptyList(),
    val preferredLang: String = "sk",
) {
    val selectedChild: ChildProfile?
        get() = children.firstOrNull { it.id == selectedChildId } ?: children.firstOrNull()

    val isConfigured: Boolean
        get() = familyId.isNotBlank() || children.isNotEmpty()
}
