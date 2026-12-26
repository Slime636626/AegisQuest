package app.aegisquest.dpc.data

import android.content.Context
import app.aegisquest.dpc.domain.AlertSeverity
import app.aegisquest.dpc.domain.AppMode
import app.aegisquest.dpc.domain.AppRule
import app.aegisquest.dpc.domain.ChildProfile
import app.aegisquest.dpc.domain.FamilyAlert
import app.aegisquest.dpc.domain.FamilyState
import app.aegisquest.dpc.domain.GeofenceZone
import app.aegisquest.dpc.domain.QuestItem
import app.aegisquest.dpc.domain.QuestStatus
import app.aegisquest.dpc.domain.RewardItem
import app.aegisquest.dpc.domain.ScheduleRule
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
        private const val KEY_FAMILY_JSON = "family_state_json"

        fun toJsonString(state: FamilyState): String {
            val root = JSONObject().apply {
                put("familyId", state.familyId)
                put("familyName", state.familyName)
                put("parentEmail", state.parentEmail)
                put("parentPin", state.parentPin)
                put("selectedChildId", state.selectedChildId)
                put("preferredLang", state.preferredLang)

                put("children", JSONArray().apply {
                    state.children.forEach { c ->
                        put(JSONObject().apply {
                            put("id", c.id)
                            put("name", c.name)
                            put("age", c.age)
                            put("xp", c.xp)
                            put("coins", c.coins)
                            put("level", c.level)
                            put("streakDays", c.streakDays)
                            put("dailyLimitMinutes", c.dailyLimitMinutes)
                            put("usedMinutesToday", c.usedMinutesToday)
                            put("pairingCode", c.pairingCode)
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
                        })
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
                    children.add(
                        ChildProfile(
                            id = o.optString("id"),
                            name = o.optString("name"),
                            age = o.optInt("age", 10),
                            xp = o.optInt("xp", 0),
                            coins = o.optInt("coins", 0),
                            level = o.optInt("level", 1),
                            streakDays = o.optInt("streakDays", 0),
                            dailyLimitMinutes = o.optInt("dailyLimitMinutes", 120),
                            usedMinutesToday = o.optInt("usedMinutesToday", 0),
                            pairingCode = o.optString("pairingCode", ""),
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
                    appRules.add(
                        AppRule(
                            packageName = o.optString("packageName"),
                            label = o.optString("label"),
                            category = o.optString("category", "App"),
                            blocked = o.optBoolean("blocked", false),
                            dailyCapMinutes = o.optInt("dailyCapMinutes", 60),
                            usedMinutesToday = o.optInt("usedMinutesToday", 0),
                            isSystemApp = o.optBoolean("isSystemApp", false),
                            isInstalled = o.optBoolean("isInstalled", true),
                        ),
                    )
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
                        ),
                    )
                }
            }

            FamilyState(
                familyId = root.optString("familyId", ""),
                familyName = root.optString("familyName", ""),
                parentEmail = root.optString("parentEmail", ""),
                parentPin = root.optString("parentPin", "2580"),
                children = children,
                selectedChildId = root.optString("selectedChildId", ""),
                quests = quests,
                rewards = rewards,
                appRules = appRules,
                schedules = schedules,
                geofences = geofences,
                alerts = alerts,
                preferredLang = root.optString("preferredLang", "sk"),
            )
        }.getOrDefault(FamilyState())
    }
}
