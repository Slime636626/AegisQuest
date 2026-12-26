package app.aegisquest.dpc.domain

enum class AppMode {
    ONBOARDING,
    PARENT_DASHBOARD,
    CHILD_LAUNCHER,
    SHIELD_WIZARD,
}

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
    val coins: Int = 0,
    val level: Int = 1,
    val streakDays: Int = 0,
    val dailyLimitMinutes: Int = 120,
    val usedMinutesToday: Int = 0,
    val pairingCode: String = "",
) {
    val remainingMinutes: Int
        get() = (dailyLimitMinutes - usedMinutesToday).coerceAtLeast(0)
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

data class AppRule(
    val packageName: String,
    val label: String,
    val category: String = "App",
    val blocked: Boolean = false,
    val dailyCapMinutes: Int = 60,
    val usedMinutesToday: Int = 0,
    val isSystemApp: Boolean = false,
    val isInstalled: Boolean = true,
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

data class FamilyAlert(
    val id: String,
    val title: String,
    val message: String,
    val timestampMs: Long = 0L,
    val severity: AlertSeverity = AlertSeverity.INFO,
    val resolved: Boolean = false,
)

/**
 * Root production family state.
 * Starts completely empty — ZERO mock or example family data!
 */
data class FamilyState(
    val familyId: String = "",
    val familyName: String = "",
    val parentEmail: String = "",
    val parentPin: String = "2580",
    val children: List<ChildProfile> = emptyList(),
    val selectedChildId: String = "",
    val quests: List<QuestItem> = emptyList(),
    val rewards: List<RewardItem> = emptyList(),
    val appRules: List<AppRule> = emptyList(),
    val schedules: List<ScheduleRule> = emptyList(),
    val geofences: List<GeofenceZone> = emptyList(),
    val alerts: List<FamilyAlert> = emptyList(),
    val preferredLang: String = "sk",
) {
    val selectedChild: ChildProfile?
        get() = children.firstOrNull { it.id == selectedChildId } ?: children.firstOrNull()

    val isConfigured: Boolean
        get() = familyId.isNotBlank() || children.isNotEmpty()
}
