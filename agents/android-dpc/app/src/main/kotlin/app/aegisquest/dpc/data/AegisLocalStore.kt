package app.aegisquest.dpc.data

import android.content.Context
import app.aegisquest.dpc.domain.AlertSeverity
import app.aegisquest.dpc.domain.AppCategory
import app.aegisquest.dpc.domain.AppMode
import app.aegisquest.dpc.domain.AppRule
import app.aegisquest.dpc.domain.CategoryLimit
import app.aegisquest.dpc.domain.ChildProfile
import app.aegisquest.dpc.domain.CreatedByRole
import app.aegisquest.dpc.domain.DeviceRole
import app.aegisquest.dpc.domain.FamilyAlert
import app.aegisquest.dpc.domain.FamilyState
import app.aegisquest.dpc.domain.GeofenceZone
import app.aegisquest.dpc.domain.GoalMilestone
import app.aegisquest.dpc.domain.HabitGoal
import app.aegisquest.dpc.domain.HabitKind
import app.aegisquest.dpc.domain.HabitTrackingMode
import app.aegisquest.dpc.domain.HeroAvatarConfig
import app.aegisquest.dpc.domain.HeroClass
import app.aegisquest.dpc.domain.HolidayEntry
import app.aegisquest.dpc.domain.HolidayKind
import app.aegisquest.dpc.domain.HolidayMatchRule
import app.aegisquest.dpc.domain.ParentAuditEntry
import app.aegisquest.dpc.domain.ParentMessage
import app.aegisquest.dpc.domain.QuestItem
import app.aegisquest.dpc.domain.QuestStatus
import app.aegisquest.dpc.domain.RewardItem
import app.aegisquest.dpc.domain.Routine
import app.aegisquest.dpc.domain.RoutineAction
import app.aegisquest.dpc.domain.RoutineCondition
import app.aegisquest.dpc.domain.ScheduleRule
import app.aegisquest.dpc.domain.ValuationStatus
import app.aegisquest.dpc.domain.WebFilterPolicy
import app.aegisquest.dpc.ui.theme.ThemePreference
import org.json.JSONArray
import org.json.JSONObject

/**
 * Local SharedPreferences persistence for AegisQuest native UI state.
 * Default state is strictly empty (no mock/example family data).
 */
class AegisLocalStore(context: Context) {
    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun loadAppMode(): AppMode {
        val raw = prefs.getString(KEY_APP_MODE, AppMode.ONBOARDING.name)
        return runCatching { AppMode.valueOf(raw ?: AppMode.ONBOARDING.name) }
            .getOrDefault(AppMode.ONBOARDING)
    }

    fun saveAppMode(mode: AppMode) {
        if (mode == AppMode.SHIELD_WIZARD) return // Transient overlay mode
        prefs.edit().putString(KEY_APP_MODE, mode.name).apply()
    }

    fun loadDeviceRole(): DeviceRole {
        val raw = prefs.getString(KEY_DEVICE_ROLE, DeviceRole.UNCONFIGURED.name)
        return runCatching { DeviceRole.valueOf(raw ?: DeviceRole.UNCONFIGURED.name) }
            .getOrDefault(DeviceRole.UNCONFIGURED)
    }

    fun saveDeviceRole(role: DeviceRole) {
        prefs.edit().putString(KEY_DEVICE_ROLE, role.name).apply()
    }

    fun loadDeveloperMode(): Boolean = prefs.getBoolean(KEY_DEVELOPER_MODE, false)

    fun saveDeveloperMode(enabled: Boolean) {
        prefs.edit().putBoolean(KEY_DEVELOPER_MODE, enabled).apply()
    }

    fun loadThemePreference(): ThemePreference {
        val raw = prefs.getString(KEY_THEME_PREFERENCE, ThemePreference.SYSTEM.name)
        return runCatching { ThemePreference.valueOf(raw ?: ThemePreference.SYSTEM.name) }
            .getOrDefault(ThemePreference.SYSTEM)
    }

    fun saveThemePreference(preference: ThemePreference) {
        prefs.edit().putString(KEY_THEME_PREFERENCE, preference.name).apply()
    }

    fun loadFamilyState(): FamilyState {
        val raw = prefs.getString(KEY_FAMILY_JSON, null) ?: return FamilyState()
        return fromJsonString(raw)
    }

    fun saveFamilyState(state: FamilyState) {
        prefs.edit().putString(KEY_FAMILY_JSON, toJsonString(state)).apply()
    }

    fun clearAll() {
        prefs.edit().clear().apply()
    }

    companion object {
        private const val PREFS_NAME = "aegisquest_native_store"
        private const val KEY_APP_MODE = "app_mode"
        private const val KEY_DEVICE_ROLE = "device_role"
        private const val KEY_DEVELOPER_MODE = "developer_mode"
        private const val KEY_THEME_PREFERENCE = "theme_preference"
        private const val KEY_FAMILY_JSON = "family_state_json"

        fun toJsonString(state: FamilyState): String {
            val root = JSONObject().apply {
                put("familyId", state.familyId)
                put("familyName", state.familyName)
                put("parentEmail", state.parentEmail)
                put("coParentEmails", JSONArray(state.coParentEmails))
                put("totpSecret", state.totpSecret)
                put("auditLog", JSONArray().apply {
                    state.auditLog.take(100).forEach { e ->
                        put(JSONObject().apply {
                            put("id", e.id)
                            put("actorEmail", e.actorEmail)
                            put("childId", e.childId)
                            put("childName", e.childName)
                            put("actionType", e.actionType)
                            put("summarySk", e.summarySk)
                            put("authMethod", e.authMethod)
                            put("timestampMs", e.timestampMs)
                        })
                    }
                })
                put("parentPin", state.parentPin)
                put("selectedChildId", state.selectedChildId)
                put("countryCode", state.countryCode)
                put("preferredLang", state.preferredLang)
                put("holidays", JSONArray().apply {
                    state.holidays.forEach { h ->
                        put(JSONObject().apply {
                            put("id", h.id)
                            put("name", h.name)
                            put("startDate", h.startDate)
                            put("endDate", h.endDate)
                            put("kind", h.kind.name)
                            put("countryCode", h.countryCode)
                        })
                    }
                })

                put("children", JSONArray().apply {
                    state.children.forEach { c ->
                        put(JSONObject().apply {
                            put("id", c.id)
                            put("name", c.name)
                            put("age", c.age)
                            put("xp", c.xp)
                            put("coins", c.coins)
                            put("cosmeticGems", c.cosmeticGems)
                            put("level", c.level)
                            put("streakDays", c.streakDays)
                            put("dailyLimitMinutes", c.dailyLimitMinutes)
                            put("usedMinutesToday", c.usedMinutesToday)
                            put("usedSecondsToday", c.usedSecondsToday)
                            put("pairingCode", c.pairingCode)
                            put("heroEnergy", c.heroEnergy)
                            put("miniGamePlaysToday", c.miniGamePlaysToday)
                            put("lastMiniGameDate", c.lastMiniGameDate)
                            if (c.childSelfDailyLimitMinutes != null) {
                                put("childSelfDailyLimitMinutes", c.childSelfDailyLimitMinutes)
                            }
                            put("avatar", JSONObject().apply {
                                put("baseClass", c.avatar.baseClass.name)
                                if (c.avatar.equippedHat != null) put("equippedHat", c.avatar.equippedHat)
                                if (c.avatar.equippedOutfit != null) put("equippedOutfit", c.avatar.equippedOutfit)
                                if (c.avatar.equippedPet != null) put("equippedPet", c.avatar.equippedPet)
                                if (c.avatar.equippedAura != null) put("equippedAura", c.avatar.equippedAura)
                                put("ownedCosmeticIds", JSONArray(c.avatar.ownedCosmeticIds.toList()))
                            })
                        })
                    }
                })

                put("quests", JSONArray().apply {
                    state.quests.forEach { q ->
                        put(JSONObject().apply {
                            put("id", q.id)
                            put("childId", q.childId)
                            put("title", q.title)
                            put("description", q.description)
                            put("rewardXp", q.rewardXp)
                            put("rewardCoins", q.rewardCoins)
                            put("rewardMinutes", q.rewardMinutes)
                            put("requiresPhotoProof", q.requiresPhotoProof)
                            put("status", q.status.name)
                            if (q.photoUri != null) put("photoUri", q.photoUri)
                            put("submittedAtMs", q.submittedAtMs)
                            if (q.rejectionNote != null) put("rejectionNote", q.rejectionNote)
                        })
                    }
                })

                put("rewards", JSONArray().apply {
                    state.rewards.forEach { r ->
                        put(JSONObject().apply {
                            put("id", r.id)
                            put("title", r.title)
                            put("description", r.description)
                            put("costCoins", r.costCoins)
                            put("bonusMinutes", r.bonusMinutes)
                            put("redeemedCount", r.redeemedCount)
                        })
                    }
                })

                put("appRules", JSONArray().apply {
                    state.appRules.forEach { a ->
                        put(JSONObject().apply {
                            put("packageName", a.packageName)
                            put("label", a.label)
                            put("category", a.category)
                            put("blocked", a.blocked)
                            put("dailyCapMinutes", a.dailyCapMinutes)
                            put("usedMinutesToday", a.usedMinutesToday)
                            put("isSystemApp", a.isSystemApp)
                            put("isInstalled", a.isInstalled)
                            put("appCategory", a.appCategory.name)
                            put("tags", JSONArray(a.tags))
                            put("unlimited", a.unlimited)
                            if (a.childSelfCapMinutes != null) put("childSelfCapMinutes", a.childSelfCapMinutes)
                        })
                    }
                })

                put("categoryLimits", JSONArray().apply {
                    state.categoryLimits.forEach { cl ->
                        put(JSONObject().apply {
                            put("category", cl.category.name)
                            put("dailyLimitMinutes", cl.dailyLimitMinutes)
                            put("blocked", cl.blocked)
                        })
                    }
                })

                put("webFilter", JSONObject().apply {
                    put("enabled", state.webFilter.enabled)
                    put("safeSearch", state.webFilter.safeSearch)
                    put("blockDohAndQuic", state.webFilter.blockDohAndQuic)
                    put("blockedServices", JSONArray(state.webFilter.blockedServices.toList()))
                    put("blockedDomains", JSONArray(state.webFilter.blockedDomains.toList()))
                    put("allowlistDomains", JSONArray(state.webFilter.allowlistDomains.toList()))
                })

                put("routines", JSONArray().apply {
                    state.routines.forEach { r ->
                        put(encodeRoutine(r))
                    }
                })

                put("schedules", JSONArray().apply {
                    state.schedules.forEach { s ->
                        put(JSONObject().apply {
                            put("id", s.id)
                            put("label", s.label)
                            put("startTime", s.startTime)
                            put("endTime", s.endTime)
                            put("daysLabel", s.daysLabel)
                            put("active", s.active)
                        })
                    }
                })

                put("geofences", JSONArray().apply {
                    state.geofences.forEach { g ->
                        put(JSONObject().apply {
                            put("id", g.id)
                            put("name", g.name)
                            put("latitude", g.latitude)
                            put("longitude", g.longitude)
                            put("radiusMeters", g.radiusMeters)
                            put("kind", g.kind)
                        })
                    }
                })

                put("alerts", JSONArray().apply {
                    state.alerts.forEach { a ->
                        put(JSONObject().apply {
                            put("id", a.id)
                            put("title", a.title)
                            put("message", a.message)
                            put("timestampMs", a.timestampMs)
                            put("severity", a.severity.name)
                            put("resolved", a.resolved)
                            put("kind", a.kind)
                            put("childId", a.childId)
                            if (a.targetPackageName != null) put("targetPackageName", a.targetPackageName)
                            if (a.targetAppLabel != null) put("targetAppLabel", a.targetAppLabel)
                            put("requestedMinutes", a.requestedMinutes)
                        })
                    }
                })

                put("habits", JSONArray().apply {
                    state.habits.forEach { h ->
                        put(JSONObject().apply {
                            put("id", h.id)
                            put("childId", h.childId)
                            put("title", h.title)
                            put("icon", h.icon)
                            put("kind", h.kind.name)
                            put("trackingMode", h.trackingMode.name)
                            put("targetCount", h.targetCount)
                            put("progressToday", h.progressToday)
                            put("unitLabel", h.unitLabel)
                            put("targetPerWeek", h.targetPerWeek)
                            put("completedDates", JSONArray(h.completedDates.toList()))
                            put("milestones", JSONArray().apply {
                                h.milestones.forEach { ms ->
                                    put(JSONObject().apply {
                                        put("id", ms.id)
                                        put("title", ms.title)
                                        put("done", ms.done)
                                    })
                                }
                            })
                            put("currentValue", h.currentValue)
                            put("targetValue", h.targetValue)
                            if (h.deadlineIso != null) put("deadlineIso", h.deadlineIso)
                            put("streakDays", h.streakDays)
                            put("createdBy", h.createdBy.name)
                            put("valuationStatus", h.valuationStatus.name)
                            if (h.parentNote != null) put("parentNote", h.parentNote)
                            put("rewardXp", h.rewardXp)
                            put("rewardCoins", h.rewardCoins)
                            put("active", h.active)
                        })
                    }
                })

                put("parentMessages", JSONArray().apply {
                    state.parentMessages.forEach { m ->
                        put(JSONObject().apply {
                            put("id", m.id)
                            put("childId", m.childId)
                            put("text", m.text)
                            put("createdAtMs", m.createdAtMs)
                            if (m.acknowledgedAtMs != null) put("acknowledgedAtMs", m.acknowledgedAtMs)
                        })
                    }
                })
            }
            return root.toString()
        }

        fun fromJsonString(raw: String): FamilyState = runCatching {
            val root = JSONObject(raw)
            val children = mutableListOf<ChildProfile>()
            root.optJSONArray("children")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val avatarObj = o.optJSONObject("avatar")
                    val avatar = if (avatarObj != null) {
                        val cls = runCatching { HeroClass.valueOf(avatarObj.optString("baseClass", "EXPLORER")) }
                            .getOrDefault(HeroClass.EXPLORER)
                        val owned = readStringList(avatarObj.optJSONArray("ownedCosmeticIds")).toSet()
                            .ifEmpty { setOf("outfit_explorer", "pet_fox") }
                        HeroAvatarConfig(
                            baseClass = cls,
                            equippedHat = avatarObj.optString("equippedHat", "").takeIf { it.isNotBlank() },
                            equippedOutfit = avatarObj.optString("equippedOutfit", "").takeIf { it.isNotBlank() },
                            equippedPet = avatarObj.optString("equippedPet", "").takeIf { it.isNotBlank() },
                            equippedAura = avatarObj.optString("equippedAura", "").takeIf { it.isNotBlank() },
                            ownedCosmeticIds = owned,
                        )
                    } else HeroAvatarConfig()
                    children.add(
                        ChildProfile(
                            id = o.optString("id"),
                            name = o.optString("name"),
                            age = o.optInt("age", 10),
                            xp = o.optInt("xp", 0),
                            coins = o.optInt("coins", 0),
                            cosmeticGems = o.optInt("cosmeticGems", 50),
                            level = o.optInt("level", 1),
                            streakDays = o.optInt("streakDays", 0),
                            dailyLimitMinutes = o.optInt("dailyLimitMinutes", 120),
                            usedMinutesToday = o.optInt("usedMinutesToday", 0),
                            usedSecondsToday = o.optLong("usedSecondsToday", 0L),
                            pairingCode = o.optString("pairingCode", ""),
                            avatar = avatar,
                            childSelfDailyLimitMinutes = if (o.has("childSelfDailyLimitMinutes")) o.optInt("childSelfDailyLimitMinutes") else null,
                            heroEnergy = o.optInt("heroEnergy", 2),
                            miniGamePlaysToday = o.optInt("miniGamePlaysToday", 0),
                            lastMiniGameDate = o.optString("lastMiniGameDate", ""),
                        ),
                    )
                }
            }

            val quests = mutableListOf<QuestItem>()
            root.optJSONArray("quests")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val status = runCatching { QuestStatus.valueOf(o.optString("status", "ACTIVE")) }
                        .getOrDefault(QuestStatus.ACTIVE)
                    quests.add(
                        QuestItem(
                            id = o.optString("id"),
                            childId = o.optString("childId", ""),
                            title = o.optString("title"),
                            description = o.optString("description", ""),
                            rewardXp = o.optInt("rewardXp", 25),
                            rewardCoins = o.optInt("rewardCoins", 15),
                            rewardMinutes = o.optInt("rewardMinutes", 15),
                            requiresPhotoProof = o.optBoolean("requiresPhotoProof", false),
                            status = status,
                            photoUri = o.optString("photoUri", "").takeIf { it.isNotBlank() },
                            submittedAtMs = o.optLong("submittedAtMs", 0L),
                            rejectionNote = o.optString("rejectionNote", "").takeIf { it.isNotBlank() },
                        ),
                    )
                }
            }

            val rewards = mutableListOf<RewardItem>()
            root.optJSONArray("rewards")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    rewards.add(
                        RewardItem(
                            id = o.optString("id"),
                            title = o.optString("title"),
                            description = o.optString("description", ""),
                            costCoins = o.optInt("costCoins", 30),
                            bonusMinutes = o.optInt("bonusMinutes", 15),
                            redeemedCount = o.optInt("redeemedCount", 0),
                        ),
                    )
                }
            }

            val appRules = mutableListOf<AppRule>()
            root.optJSONArray("appRules")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val appCat = runCatching {
                        AppCategory.valueOf(o.optString("appCategory", AppCategory.OTHER.name))
                    }.getOrDefault(AppCategory.OTHER)
                    appRules.add(
                        AppRule(
                            packageName = o.optString("packageName"),
                            label = o.optString("label"),
                            category = o.optString("category", appCat.labelSk),
                            blocked = o.optBoolean("blocked", false),
                            dailyCapMinutes = o.optInt("dailyCapMinutes", 60),
                            usedMinutesToday = o.optInt("usedMinutesToday", 0),
                            isSystemApp = o.optBoolean("isSystemApp", false),
                            isInstalled = o.optBoolean("isInstalled", true),
                            appCategory = appCat,
                            tags = readStringList(o.optJSONArray("tags")),
                            unlimited = o.optBoolean("unlimited", false),
                            childSelfCapMinutes = if (o.has("childSelfCapMinutes")) o.optInt("childSelfCapMinutes") else null,
                        ),
                    )
                }
            }

            val categoryLimits = mutableListOf<CategoryLimit>()
            root.optJSONArray("categoryLimits")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val cat = runCatching { AppCategory.valueOf(o.optString("category")) }.getOrNull() ?: continue
                    categoryLimits.add(
                        CategoryLimit(
                            category = cat,
                            dailyLimitMinutes = o.optInt("dailyLimitMinutes", cat.defaultDailyMinutes),
                            blocked = o.optBoolean("blocked", false),
                        ),
                    )
                }
            }

            val webFilter = root.optJSONObject("webFilter")?.let { wf ->
                WebFilterPolicy(
                    enabled = wf.optBoolean("enabled", false),
                    safeSearch = wf.optBoolean("safeSearch", true),
                    blockDohAndQuic = wf.optBoolean("blockDohAndQuic", true),
                    blockedServices = readStringList(wf.optJSONArray("blockedServices")).toSet(),
                    blockedDomains = readStringList(wf.optJSONArray("blockedDomains")).toSet(),
                    allowlistDomains = readStringList(wf.optJSONArray("allowlistDomains")).toSet(),
                )
            } ?: WebFilterPolicy()

            val routines = mutableListOf<Routine>()
            root.optJSONArray("routines")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    decodeRoutine(o)?.let { routines.add(it) }
                }
            }

            val schedules = mutableListOf<ScheduleRule>()
            root.optJSONArray("schedules")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    schedules.add(
                        ScheduleRule(
                            id = o.optString("id"),
                            label = o.optString("label"),
                            startTime = o.optString("startTime", "21:00"),
                            endTime = o.optString("endTime", "07:00"),
                            daysLabel = o.optString("daysLabel", "Po–Pi"),
                            active = o.optBoolean("active", true),
                        ),
                    )
                }
            }

            val geofences = mutableListOf<GeofenceZone>()
            root.optJSONArray("geofences")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    geofences.add(
                        GeofenceZone(
                            id = o.optString("id"),
                            name = o.optString("name"),
                            latitude = o.optDouble("latitude", 48.1486),
                            longitude = o.optDouble("longitude", 17.1077),
                            radiusMeters = o.optDouble("radiusMeters", 250.0),
                            kind = o.optString("kind", "HOME"),
                        ),
                    )
                }
            }

            val alerts = mutableListOf<FamilyAlert>()
            root.optJSONArray("alerts")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val sev = runCatching { AlertSeverity.valueOf(o.optString("severity", "INFO")) }
                        .getOrDefault(AlertSeverity.INFO)
                    alerts.add(
                        FamilyAlert(
                            id = o.optString("id"),
                            title = o.optString("title"),
                            message = o.optString("message"),
                            timestampMs = o.optLong("timestampMs", 0L),
                            severity = sev,
                            resolved = o.optBoolean("resolved", false),
                            kind = o.optString("kind", "GENERAL"),
                            childId = o.optString("childId", ""),
                            targetPackageName = o.optString("targetPackageName", "").takeIf { it.isNotBlank() },
                            targetAppLabel = o.optString("targetAppLabel", "").takeIf { it.isNotBlank() },
                            requestedMinutes = o.optInt("requestedMinutes", 0),
                        ),
                    )
                }
            }

            val holidays = mutableListOf<HolidayEntry>()
            root.optJSONArray("holidays")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val kind = runCatching { HolidayKind.valueOf(o.optString("kind", HolidayKind.PUBLIC_HOLIDAY.name)) }
                        .getOrDefault(HolidayKind.PUBLIC_HOLIDAY)
                    val start = o.optString("startDate", "").trim()
                    if (start.isEmpty()) continue
                    holidays.add(
                        HolidayEntry(
                            id = o.optString("id", "h_$i"),
                            name = o.optString("name", "Sviatok"),
                            startDate = start,
                            endDate = o.optString("endDate", start).ifBlank { start },
                            kind = kind,
                            countryCode = o.optString("countryCode", root.optString("countryCode", "SK")),
                        ),
                    )
                }
            }

            val habits = mutableListOf<HabitGoal>()
            root.optJSONArray("habits")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val kind = runCatching { HabitKind.valueOf(o.optString("kind", "HABIT")) }.getOrDefault(HabitKind.HABIT)
                    val mode = runCatching { HabitTrackingMode.valueOf(o.optString("trackingMode", "SIMPLE_CHECK")) }.getOrDefault(HabitTrackingMode.SIMPLE_CHECK)
                    val by = runCatching { CreatedByRole.valueOf(o.optString("createdBy", "CHILD")) }.getOrDefault(CreatedByRole.CHILD)
                    val defaultValStatus = if (by == CreatedByRole.PARENT) ValuationStatus.VALUED_WITH_COINS else ValuationStatus.PENDING_PARENT_VALUATION
                    val valStatus = runCatching { ValuationStatus.valueOf(o.optString("valuationStatus", defaultValStatus.name)) }.getOrDefault(defaultValStatus)
                    val milestones = mutableListOf<GoalMilestone>()
                    o.optJSONArray("milestones")?.let { ma ->
                        for (j in 0 until ma.length()) {
                            val mo = ma.optJSONObject(j) ?: continue
                            milestones.add(GoalMilestone(mo.optString("id"), mo.optString("title"), mo.optBoolean("done", false)))
                        }
                    }
                    habits.add(
                        HabitGoal(
                            id = o.optString("id"),
                            childId = o.optString("childId", ""),
                            title = o.optString("title"),
                            icon = o.optString("icon", "star"),
                            kind = kind,
                            trackingMode = mode,
                            targetCount = o.optInt("targetCount", 1),
                            progressToday = o.optInt("progressToday", 0),
                            unitLabel = o.optString("unitLabel", ""),
                            targetPerWeek = o.optInt("targetPerWeek", 5),
                            completedDates = readStringList(o.optJSONArray("completedDates")).toSet(),
                            milestones = milestones,
                            currentValue = o.optInt("currentValue", 0),
                            targetValue = o.optInt("targetValue", 0),
                            deadlineIso = o.optString("deadlineIso", "").takeIf { it.isNotBlank() },
                            streakDays = o.optInt("streakDays", 0),
                            createdBy = by,
                            valuationStatus = valStatus,
                            parentNote = o.optString("parentNote", "").takeIf { it.isNotBlank() },
                            rewardXp = o.optInt("rewardXp", 15),
                            rewardCoins = o.optInt("rewardCoins", if (by == CreatedByRole.PARENT) 10 else 0),
                            active = o.optBoolean("active", true),
                        ),
                    )
                }
            }

            val parentMessages = mutableListOf<ParentMessage>()
            root.optJSONArray("parentMessages")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    parentMessages.add(
                        ParentMessage(
                            id = o.optString("id"),
                            childId = o.optString("childId", ""),
                            text = o.optString("text"),
                            createdAtMs = o.optLong("createdAtMs", 0L),
                            acknowledgedAtMs = if (o.has("acknowledgedAtMs")) o.optLong("acknowledgedAtMs") else null,
                        ),
                    )
                }
            }

            val auditLog = mutableListOf<ParentAuditEntry>()
            root.optJSONArray("auditLog")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    auditLog.add(
                        ParentAuditEntry(
                            id = o.optString("id"),
                            actorEmail = o.optString("actorEmail"),
                            childId = o.optString("childId", ""),
                            childName = o.optString("childName", ""),
                            actionType = o.optString("actionType"),
                            summarySk = o.optString("summarySk"),
                            authMethod = o.optString("authMethod", "PASSWORD"),
                            timestampMs = o.optLong("timestampMs", 0L),
                        ),
                    )
                }
            }

            FamilyState(
                familyId = root.optString("familyId", ""),
                familyName = root.optString("familyName", ""),
                parentEmail = root.optString("parentEmail", ""),
                coParentEmails = readStringList(root.optJSONArray("coParentEmails")),
                totpSecret = root.optString("totpSecret", ""),
                auditLog = auditLog,
                parentPin = root.optString("parentPin", "2580"),
                children = children,
                selectedChildId = root.optString("selectedChildId", ""),
                quests = quests,
                rewards = rewards,
                appRules = appRules,
                categoryLimits = categoryLimits,
                webFilter = webFilter,
                routines = routines,
                schedules = schedules,
                geofences = geofences,
                alerts = alerts,
                habits = habits,
                parentMessages = parentMessages,
                countryCode = root.optString("countryCode", "SK"),
                holidays = holidays,
                preferredLang = root.optString("preferredLang", "sk"),
            )
        }.getOrDefault(FamilyState())

        private fun readStringList(arr: JSONArray?): List<String> {
            if (arr == null) return emptyList()
            val out = ArrayList<String>(arr.length())
            for (i in 0 until arr.length()) {
                val s = arr.optString(i, "").trim()
                if (s.isNotEmpty()) out.add(s)
            }
            return out
        }

        private fun encodeRoutine(r: Routine): JSONObject = JSONObject().apply {
            put("id", r.id)
            put("name", r.name)
            put("icon", r.icon)
            put("enabled", r.enabled)
            put("priority", r.priority)
            put("conditions", JSONArray().apply {
                r.conditions.forEach { c ->
                    when (c) {
                        is RoutineCondition.TimeWindow -> put(JSONObject().apply {
                            put("type", "TIME_WINDOW")
                            put("startTime", c.startTime)
                            put("endTime", c.endTime)
                        })
                        is RoutineCondition.DaysOfWeek -> put(JSONObject().apply {
                            put("type", "DAYS_OF_WEEK")
                            put("days", JSONArray(c.days.toList()))
                        })
                        is RoutineCondition.CalendarDayRule -> put(JSONObject().apply {
                            put("type", "CALENDAR_DAY")
                            put("publicHolidayRule", c.publicHolidayRule.name)
                            put("schoolHolidayRule", c.schoolHolidayRule.name)
                        })
                        is RoutineCondition.LocationGeofence -> put(JSONObject().apply {
                            put("type", "LOCATION_GEOFENCE")
                            put("zoneId", c.zoneId)
                            put("zoneName", c.zoneName)
                            put("triggerOnEnter", c.triggerOnEnter)
                        })
                        is RoutineCondition.QuestOrReward -> put(JSONObject().apply {
                            put("type", "QUEST_OR_REWARD")
                            put("requireCompletedQuestCount", c.requireCompletedQuestCount)
                            put("minCoins", c.minCoins)
                        })
                    }
                }
            })
            put("actions", JSONArray().apply {
                r.actions.forEach { a ->
                    when (a) {
                        is RoutineAction.BlockCategories -> put(JSONObject().apply {
                            put("type", "BLOCK_CATEGORIES")
                            put("categories", JSONArray(a.categories.map { it.name }))
                        })
                        is RoutineAction.AllowOnlyCategories -> put(JSONObject().apply {
                            put("type", "ALLOW_ONLY_CATEGORIES")
                            put("categories", JSONArray(a.categories.map { it.name }))
                        })
                        is RoutineAction.OverrideCategoryLimit -> put(JSONObject().apply {
                            put("type", "OVERRIDE_CATEGORY_LIMIT")
                            put("category", a.category.name)
                            put("limitMinutes", a.limitMinutes)
                        })
                        is RoutineAction.BlockPackages -> put(JSONObject().apply {
                            put("type", "BLOCK_PACKAGES")
                            put("packages", JSONArray(a.packages.toList()))
                        })
                        RoutineAction.EnableSafeWeb -> put(JSONObject().apply {
                            put("type", "ENABLE_SAFE_WEB")
                        })
                        is RoutineAction.BlockWebServices -> put(JSONObject().apply {
                            put("type", "BLOCK_WEB_SERVICES")
                            put("services", JSONArray(a.services.toList()))
                        })
                        is RoutineAction.BlockWebDomains -> put(JSONObject().apply {
                            put("type", "BLOCK_WEB_DOMAINS")
                            put("domains", JSONArray(a.domains.toList()))
                        })
                        is RoutineAction.GrantBonusMinutes -> put(JSONObject().apply {
                            put("type", "GRANT_BONUS_MINUTES")
                            put("minutes", a.minutes)
                        })
                        is RoutineAction.GrantBonusCoins -> put(JSONObject().apply {
                            put("type", "GRANT_BONUS_COINS")
                            put("coins", a.coins)
                        })
                    }
                }
            })
        }

        private fun decodeRoutine(o: JSONObject): Routine? {
            val id = o.optString("id", "").ifBlank { return null }
            val name = o.optString("name", "").ifBlank { return null }
            val conditions = mutableListOf<RoutineCondition>()
            o.optJSONArray("conditions")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val c = arr.optJSONObject(i) ?: continue
                    when (c.optString("type")) {
                        "TIME_WINDOW" -> conditions.add(
                            RoutineCondition.TimeWindow(c.optString("startTime", "08:00"), c.optString("endTime", "14:00")),
                        )
                        "DAYS_OF_WEEK" -> {
                            val days = mutableSetOf<Int>()
                            c.optJSONArray("days")?.let { da ->
                                for (j in 0 until da.length()) days.add(da.optInt(j))
                            }
                            conditions.add(RoutineCondition.DaysOfWeek(days))
                        }
                        "CALENDAR_DAY" -> {
                            val pub = runCatching { HolidayMatchRule.valueOf(c.optString("publicHolidayRule", "IGNORE")) }
                                .getOrDefault(HolidayMatchRule.IGNORE)
                            val sch = runCatching { HolidayMatchRule.valueOf(c.optString("schoolHolidayRule", "IGNORE")) }
                                .getOrDefault(HolidayMatchRule.IGNORE)
                            conditions.add(RoutineCondition.CalendarDayRule(pub, sch))
                        }
                        "LOCATION_GEOFENCE" -> conditions.add(
                            RoutineCondition.LocationGeofence(
                                zoneId = c.optString("zoneId"),
                                zoneName = c.optString("zoneName"),
                                triggerOnEnter = c.optBoolean("triggerOnEnter", true),
                            ),
                        )
                        "QUEST_OR_REWARD" -> conditions.add(
                            RoutineCondition.QuestOrReward(
                                requireCompletedQuestCount = c.optInt("requireCompletedQuestCount", 0),
                                minCoins = c.optInt("minCoins", 0),
                            ),
                        )
                    }
                }
            }
            val actions = mutableListOf<RoutineAction>()
            o.optJSONArray("actions")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val a = arr.optJSONObject(i) ?: continue
                    when (a.optString("type")) {
                        "BLOCK_CATEGORIES" -> {
                            val cats = readStringList(a.optJSONArray("categories"))
                                .mapNotNull { runCatching { AppCategory.valueOf(it) }.getOrNull() }
                                .toSet()
                            actions.add(RoutineAction.BlockCategories(cats))
                        }
                        "ALLOW_ONLY_CATEGORIES" -> {
                            val cats = readStringList(a.optJSONArray("categories"))
                                .mapNotNull { runCatching { AppCategory.valueOf(it) }.getOrNull() }
                                .toSet()
                            actions.add(RoutineAction.AllowOnlyCategories(cats))
                        }
                        "OVERRIDE_CATEGORY_LIMIT" -> {
                            val cat = runCatching { AppCategory.valueOf(a.optString("category")) }.getOrNull()
                            if (cat != null) {
                                actions.add(RoutineAction.OverrideCategoryLimit(cat, a.optInt("limitMinutes", 60)))
                            }
                        }
                        "BLOCK_PACKAGES" -> actions.add(
                            RoutineAction.BlockPackages(readStringList(a.optJSONArray("packages")).toSet()),
                        )
                        "ENABLE_SAFE_WEB" -> actions.add(RoutineAction.EnableSafeWeb)
                        "BLOCK_WEB_SERVICES" -> actions.add(
                            RoutineAction.BlockWebServices(readStringList(a.optJSONArray("services")).toSet()),
                        )
                        "BLOCK_WEB_DOMAINS" -> actions.add(
                            RoutineAction.BlockWebDomains(readStringList(a.optJSONArray("domains")).toSet()),
                        )
                        "GRANT_BONUS_MINUTES" -> actions.add(
                            RoutineAction.GrantBonusMinutes(a.optInt("minutes", 15)),
                        )
                        "GRANT_BONUS_COINS" -> actions.add(
                            RoutineAction.GrantBonusCoins(a.optInt("coins", 10)),
                        )
                    }
                }
            }
            return Routine(
                id = id,
                name = name,
                icon = o.optString("icon", "clock"),
                enabled = o.optBoolean("enabled", true),
                priority = o.optInt("priority", 10),
                conditions = conditions,
                actions = actions,
            )
        }
    }
}
