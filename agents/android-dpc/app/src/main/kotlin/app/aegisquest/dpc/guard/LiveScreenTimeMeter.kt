package app.aegisquest.dpc.guard

import android.app.KeyguardManager
import android.content.Context
import android.os.PowerManager
import app.aegisquest.dpc.domain.AppMode
import app.aegisquest.dpc.domain.DeviceRole
import kotlinx.coroutines.flow.MutableStateFlow
import org.json.JSONObject
import java.util.Calendar
import java.util.Locale

/**
 * Pure Kotlin per-second screen time & active foreground app metering engine.
 * - `dailyUsedSeconds` increments +1s when screen is ON & unlocked AND in Child Mode
 *   (INCLUDING AegisQuest itself and the Home screen). Never drains in Parent Mode or locked screen.
 * - `appUsedSeconds[pkg]` increments +1s ONLY for the single actively focused foreground app
 *   (excluding AegisQuest itself and exempt launchers/system UI).
 */
class ScreenTimeMeterEngine(
    initialDateIso: String = currentDateIso(),
) {
    var dateIso: String = initialDateIso
        private set

    var dailyUsedSeconds: Long = 0L
        private set

    private val _appUsedSeconds = HashMap<String, Long>()
    val appUsedSeconds: Map<String, Long>
        get() = _appUsedSeconds.toMap()

    var currentForegroundPackage: String = ""
        private set

    var activeAppMode: AppMode = AppMode.ONBOARDING

    var deviceRole: DeviceRole = DeviceRole.UNCONFIGURED

    var parentBypassActive: Boolean = false

    fun loadSnapshot(dateIso: String, dailySec: Long, appSec: Map<String, Long>) {
        this.dateIso = dateIso
        this.dailyUsedSeconds = dailySec.coerceAtLeast(0L)
        _appUsedSeconds.clear()
        appSec.forEach { (k, v) -> if (v > 0L) _appUsedSeconds[k.lowercase()] = v }
    }

    fun resetIfNewDay(todayIso: String): Boolean {
        if (todayIso == dateIso) return false
        dateIso = todayIso
        dailyUsedSeconds = 0L
        _appUsedSeconds.clear()
        return true
    }

    fun onForegroundPackageChanged(packageName: String) {
        currentForegroundPackage = packageName.trim().lowercase()
    }

    fun tick(
        deltaSeconds: Long = 1L,
        screenInteractiveAndUnlocked: Boolean,
        selfPackage: String,
        exemptPackages: Set<String> = DEFAULT_EXEMPT_FOR_APP_TIMER,
        todayIso: String = currentDateIso(),
    ): Boolean {
        resetIfNewDay(todayIso)
        if (deltaSeconds <= 0L || !screenInteractiveAndUnlocked) return false
        if (deviceRole == DeviceRole.PARENT_ONLY_DEVICE) return false
        if (activeAppMode != AppMode.CHILD_LAUNCHER || parentBypassActive) return false

        dailyUsedSeconds += deltaSeconds

        val fg = currentForegroundPackage
        val selfLower = selfPackage.lowercase()
        val isCountableApp = fg.isNotEmpty() &&
            fg != selfLower &&
            fg !in exemptPackages &&
            fg !in SettingsAndAppGuardEvaluator.SETTINGS_PACKAGES
        if (isCountableApp) {
            _appUsedSeconds[fg] = (_appUsedSeconds[fg] ?: 0L) + deltaSeconds
        }
        return true
    }

    fun appSeconds(packageName: String): Long =
        _appUsedSeconds[packageName.trim().lowercase()] ?: 0L

    fun isDailyLimitReached(dailyLimitMinutes: Int): Boolean =
        dailyLimitMinutes > 0 && dailyUsedSeconds >= dailyLimitMinutes * 60L

    fun isAppLimitReached(packageName: String, capMinutes: Int): Boolean {
        if (capMinutes < 0) return false
        if (capMinutes == 0) return true
        return appSeconds(packageName) >= capMinutes * 60L
    }

    companion object {
        val DEFAULT_EXEMPT_FOR_APP_TIMER: Set<String> =
            SettingsAndAppGuardEvaluator.EXEMPT_SYSTEM_PACKAGES.map { it.lowercase() }.toSet() +
                setOf("com.android.systemui")

        val BROWSER_PACKAGES: Set<String> = setOf(
            "com.android.chrome",
            "com.chrome.beta",
            "com.chrome.dev",
            "org.mozilla.firefox",
            "org.mozilla.focus",
            "com.brave.browser",
            "com.opera.browser",
            "com.opera.mini.native",
            "com.microsoft.emmx",
            "com.sec.android.app.sbrowser",
            "com.duckduckgo.mobile.android",
            "com.vivaldi.browser",
            "com.kiwibrowser.browser",
        )

        fun isBrowserPackage(packageName: String): Boolean {
            val pkg = packageName.trim().lowercase()
            return pkg in BROWSER_PACKAGES ||
                pkg.contains("browser") ||
                pkg.contains("chrome") ||
                pkg.contains("firefox")
        }

        fun currentDateIso(): String {
            val cal = Calendar.getInstance()
            return String.format(
                Locale.US,
                "%04d-%02d-%02d",
                cal.get(Calendar.YEAR),
                cal.get(Calendar.MONTH) + 1,
                cal.get(Calendar.DAY_OF_MONTH),
            )
        }
    }
}

/**
 * Process-wide live meter backed by SharedPreferences (`aegisquest_live_meter_v1`)
 * and exposing Compose-friendly `StateFlow`s.
 */
object LiveScreenTimeMeter {
    private const val PREFS_NAME = "aegisquest_live_meter_v1"
    private const val KEY_DATE = "date_iso"
    private const val KEY_DAILY_SEC = "daily_used_sec"
    private const val KEY_APP_SEC_JSON = "app_used_sec_json"

    private val engine = ScreenTimeMeterEngine()
    @Volatile
    private var loaded = false

    val dailyUsedSecondsFlow = MutableStateFlow(0L)
    val appUsedSecondsFlow = MutableStateFlow<Map<String, Long>>(emptyMap())
    val currentForegroundPackageFlow = MutableStateFlow("")

    @Synchronized
    fun ensureLoaded(context: Context) {
        if (loaded) return
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val today = ScreenTimeMeterEngine.currentDateIso()
        val storedDate = prefs.getString(KEY_DATE, today) ?: today
        if (storedDate != today) {
            engine.loadSnapshot(today, 0L, emptyMap())
            persist(context)
        } else {
            val dailySec = prefs.getLong(KEY_DAILY_SEC, 0L)
            val appMap = HashMap<String, Long>()
            runCatching {
                val json = JSONObject(prefs.getString(KEY_APP_SEC_JSON, "{}") ?: "{}")
                val keys = json.keys()
                while (keys.hasNext()) {
                    val k = keys.next()
                    appMap[k] = json.optLong(k, 0L)
                }
            }
            engine.loadSnapshot(today, dailySec, appMap)
        }
        publishFlows()
        loaded = true
    }

    @Synchronized
    fun setActiveAppMode(mode: AppMode) {
        engine.activeAppMode = mode
    }

    @Synchronized
    fun setDeviceRole(role: DeviceRole) {
        engine.deviceRole = role
    }

    @Synchronized
    fun setParentBypassActive(active: Boolean) {
        engine.parentBypassActive = active
    }

    @Synchronized
    fun onForegroundPackageChanged(packageName: String) {
        engine.onForegroundPackageChanged(packageName)
        currentForegroundPackageFlow.value = engine.currentForegroundPackage
    }

    @Synchronized
    fun tick(context: Context, deltaSeconds: Long = 1L): Boolean {
        ensureLoaded(context)
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
        val km = context.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        val screenReady = (pm?.isInteractive ?: true) && !(km?.isKeyguardLocked ?: false)

        val changed = engine.tick(
            deltaSeconds = deltaSeconds,
            screenInteractiveAndUnlocked = screenReady,
            selfPackage = context.packageName,
        )
        if (changed) {
            persist(context)
            publishFlows()
        }
        return changed
    }

    @Synchronized
    fun resetForNewFamily(context: Context) {
        engine.loadSnapshot(ScreenTimeMeterEngine.currentDateIso(), 0L, emptyMap())
        persist(context)
        publishFlows()
    }

    fun formatSecondsMmSs(totalSeconds: Long): String {
        val safe = totalSeconds.coerceAtLeast(0L)
        val h = safe / 3600L
        val m = (safe % 3600L) / 60L
        val s = safe % 60L
        return if (h > 0L) "${h}h ${m}m ${s}s" else "${m}m ${s.toString().padStart(2, '0')}s"
    }

    private fun publishFlows() {
        dailyUsedSecondsFlow.value = engine.dailyUsedSeconds
        appUsedSecondsFlow.value = engine.appUsedSeconds
    }

    private fun persist(context: Context) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val json = JSONObject().apply {
            engine.appUsedSeconds.forEach { (k, v) -> put(k, v) }
        }
        prefs.edit()
            .putString(KEY_DATE, engine.dateIso)
            .putLong(KEY_DAILY_SEC, engine.dailyUsedSeconds)
            .putString(KEY_APP_SEC_JSON, json.toString())
            .apply()
    }
}
