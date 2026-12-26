package app.aegisquest.dpc.guard

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import app.aegisquest.dpc.data.AegisLocalStore
import app.aegisquest.dpc.domain.FamilyState
import app.aegisquest.dpc.engine.AndroidSystemClockSource
import app.aegisquest.dpc.engine.MonotonicLeaseStore
import app.aegisquest.dpc.engine.SharedPrefsLedgerPersistence
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong

/**
 * Live AccessibilityService powering AegisQuest STANDARD_GUARD mode (works WITH Google accounts).
 * Monitors window state & content changes, delegates to SettingsAndAppGuardEvaluator,
 * logs BLOCKED_TAMPER, returns user HOME, records a TamperEvent, and shows LockOverlayActivity.
 */
class AegisQuestAccessibilityService : AccessibilityService() {

    private var lastTriggerKey: String = ""
    private var lastTriggerAtMs: Long = 0L
    private val meterHandler = Handler(Looper.getMainLooper())
    private val meterTickRunnable = object : Runnable {
        override fun run() {
            if (!isServiceConnected.get()) return
            runCatching {
                val bypassActive = SystemClock.elapsedRealtime() < parentBypassUntilMs.get()
                LiveScreenTimeMeter.setParentBypassActive(bypassActive)
                LiveScreenTimeMeter.tick(applicationContext, deltaSeconds = 1L)

                val state = AegisLocalStore(applicationContext).loadFamilyState()
                val child = state.selectedChild
                val liveDailySec = LiveScreenTimeMeter.dailyUsedSecondsFlow.value
                val liveAppSec = LiveScreenTimeMeter.appUsedSecondsFlow.value

                val dailyExhausted = child != null && liveDailySec >= child.effectiveDailyLimitMinutes * 60L
                val usedMinMap = HashMap(currentPolicy.perAppUsedMinutes)
                liveAppSec.forEach { (pkg, sec) -> usedMinMap[pkg] = (sec / 60L).toInt() }
                currentPolicy = currentPolicy.copy(
                    poolExhausted = dailyExhausted,
                    perAppUsedMinutes = usedMinMap,
                )

                val fg = LiveScreenTimeMeter.currentForegroundPackageFlow.value
                if (!bypassActive && fg.isNotEmpty() && fg != packageName) {
                    val fgCap = currentPolicy.perAppLimitsMinutes[fg]
                    val fgUsedSec = liveAppSec[fg] ?: 0L
                    if (dailyExhausted && fg !in SettingsAndAppGuardEvaluator.SETTINGS_PACKAGES &&
                        fg !in ScreenTimeMeterEngine.DEFAULT_EXEMPT_FOR_APP_TIMER
                    ) {
                        if (!shouldDebounce("DAILY_LIMIT:$fg")) {
                            enforceBlock(
                                category = "DAILY_LIMIT_REACHED",
                                reason = "Dnešný čas vypršal.",
                                targetPackage = fg,
                            )
                        }
                    } else if (fgCap != null && fgCap > 0 && fgUsedSec >= fgCap * 60L) {
                        if (!shouldDebounce("APP_CAP:$fg")) {
                            enforceBlock(
                                category = "APP_BLOCKED",
                                reason = "Denný limit pre aplikáciu vypršal.",
                                targetPackage = fg,
                            )
                        }
                    }
                }
            }
            meterHandler.postDelayed(this, 1_000L)
        }
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        isServiceConnected.set(true)
        runCatching {
            LiveScreenTimeMeter.ensureLoaded(applicationContext)
            val state = AegisLocalStore(applicationContext).loadFamilyState()
            syncPolicyFromFamilyState(applicationContext, state)
        }
        meterHandler.removeCallbacks(meterTickRunnable)
        meterHandler.postDelayed(meterTickRunnable, 1_000L)
        Log.i(TAG, "AegisQuestAccessibilityService connected (STANDARD_GUARD + live 1s meter active)")
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return
        val eventType = event.eventType
        if (eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED &&
            eventType != AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED
        ) {
            return
        }

        val pkg = event.packageName?.toString().orEmpty()
        if (pkg.isEmpty()) return

        // Always update foreground tracker on window state changes (including self & launchers so leaving stops counting)
        if (eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            LiveScreenTimeMeter.onForegroundPackageChanged(pkg)
        }

        if (pkg == packageName) return

        val cls = event.className?.toString().orEmpty()
        refreshPerAppUsageIfDue(applicationContext)
        val bypassActive = SystemClock.elapsedRealtime() < parentBypassUntilMs.get()
        val texts = if (pkg in SettingsAndAppGuardEvaluator.SETTINGS_PACKAGES) {
            val collected = ArrayList<String>(24)
            event.text?.forEach { cs ->
                val t = cs?.toString()?.trim()
                if (!t.isNullOrEmpty()) collected.add(t)
            }
            val root = rootInActiveWindow ?: event.source
            collected.addAll(collectWindowTexts(root, maxNodes = 80, maxDepth = 8))
            collected
        } else {
            emptyList()
        }

        val action = SettingsAndAppGuardEvaluator.evaluate(
            packageName = pkg,
            className = cls,
            windowTexts = texts,
            policy = currentPolicy.copy(parentBypassActive = bypassActive),
        )

        when (action) {
            GuardAction.Allow -> return
            is GuardAction.BlockTamper -> {
                if (shouldDebounce("${action.category}:$pkg")) return
                Log.w(TAG, "BLOCKED_TAMPER ${action.category} $pkg cls=$cls")
                recordTamper(action.category, pkg)
                enforceBlock(category = action.category, reason = action.reason, targetPackage = pkg)
            }
            is GuardAction.BlockApp -> {
                if (shouldDebounce("APP:$pkg")) return
                Log.w(TAG, "BLOCKED_APP $pkg reason=${action.reason}")
                enforceBlock(category = "APP_BLOCKED", reason = action.reason, targetPackage = pkg)
            }
        }
    }

    override fun onInterrupt() {
        Log.w(TAG, "AegisQuestAccessibilityService interrupted")
    }

    override fun onDestroy() {
        isServiceConnected.set(false)
        meterHandler.removeCallbacks(meterTickRunnable)
        super.onDestroy()
    }

    private fun shouldDebounce(key: String): Boolean {
        val now = SystemClock.elapsedRealtime()
        if (key == lastTriggerKey && (now - lastTriggerAtMs) < DEBOUNCE_MS) {
            return true
        }
        lastTriggerKey = key
        lastTriggerAtMs = now
        return false
    }

    private fun enforceBlock(category: String, reason: String, targetPackage: String) {
        performGlobalAction(GLOBAL_ACTION_HOME)
        val overlayIntent = Intent(this, LockOverlayActivity::class.java).apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP or
                    Intent.FLAG_ACTIVITY_REORDER_TO_FRONT,
            )
            putExtra(LockOverlayActivity.EXTRA_CATEGORY, category)
            putExtra(LockOverlayActivity.EXTRA_REASON, reason)
            putExtra(LockOverlayActivity.EXTRA_TARGET_PACKAGE, targetPackage)
        }
        Handler(Looper.getMainLooper()).postDelayed(
            {
                runCatching { startActivity(overlayIntent) }
                    .onFailure { Log.w(TAG, "Failed to start LockOverlayActivity", it) }
            },
            250L,
        )
    }

    private fun recordTamper(category: String, targetPackage: String) {
        runCatching {
            val store = MonotonicLeaseStore(
                clock = AndroidSystemClockSource(),
                persistence = SharedPrefsLedgerPersistence(applicationContext),
            )
            store.recordTamperEvent("GUARD_${category}:$targetPackage")
        }
    }

    private fun collectWindowTexts(
        root: AccessibilityNodeInfo?,
        maxNodes: Int,
        maxDepth: Int,
    ): List<String> {
        if (root == null) return emptyList()
        val result = ArrayList<String>(16)
        val queue = ArrayDeque<Pair<AccessibilityNodeInfo, Int>>()
        queue.add(root to 0)
        var visited = 0

        while (queue.isNotEmpty() && visited < maxNodes) {
            val (node, depth) = queue.removeFirst()
            visited++
            val text = node.text?.toString()?.trim()
            if (!text.isNullOrEmpty()) {
                result.add(text)
            }
            val desc = node.contentDescription?.toString()?.trim()
            if (!desc.isNullOrEmpty()) {
                result.add(desc)
            }
            if (depth < maxDepth) {
                for (i in 0 until node.childCount) {
                    val child = node.getChild(i) ?: continue
                    queue.add(child to (depth + 1))
                }
            }
        }
        return result
    }

    companion object {
        const val TAG = "AegisQuestGuard"
        private const val DEBOUNCE_MS = 800L
        private const val USAGE_REFRESH_INTERVAL_MS = 10_000L

        val isServiceConnected = AtomicBoolean(false)
        private val parentBypassUntilMs = AtomicLong(0L)
        private val lastUsageRefreshMs = AtomicLong(0L)

        @Volatile
        var currentPolicy: GuardPolicy = GuardPolicy()

        @Volatile
        private var externalBlockedPackages: Set<String> = emptySet()

        fun grantParentBypass(durationMs: Long = 120_000L) {
            parentBypassUntilMs.set(SystemClock.elapsedRealtime() + durationMs)
            Log.i(TAG, "Parent bypass granted for ${durationMs / 1000L}s")
        }

        fun mergeExternalBlockedPackages(packages: Set<String>) {
            val normalized = packages.map { it.trim().lowercase() }.filter { it.isNotEmpty() }.toSet()
            externalBlockedPackages = externalBlockedPackages + normalized
            currentPolicy = currentPolicy.copy(
                blockedPackages = currentPolicy.blockedPackages + normalized,
            )
        }

        fun syncPolicyFromFamilyState(context: Context, state: FamilyState) {
            val usageMap = runCatching {
                UsageStatsTracker.queryTodayUsage(context).associate {
                    it.packageName.lowercase() to (it.totalForegroundSec / 60L).toInt().coerceAtLeast(0)
                }
            }.getOrDefault(emptyMap())

            val perAppLimits = HashMap<String, Int>(state.appRules.size)
            val perAppUsed = HashMap<String, Int>(state.appRules.size + usageMap.size)
            val blockedFromRules = HashSet<String>()

            for ((pkgLower, used) in usageMap) {
                perAppUsed[pkgLower] = used
            }

            for (rule in state.appRules) {
                val pkgLower = rule.packageName.trim().lowercase()
                if (pkgLower.isEmpty()) continue
                val used = usageMap[pkgLower] ?: rule.usedMinutesToday
                perAppLimits[pkgLower] = rule.dailyCapMinutes
                perAppUsed[pkgLower] = used
                if (rule.blocked || rule.dailyCapMinutes <= 0 || used >= rule.dailyCapMinutes) {
                    blockedFromRules.add(pkgLower)
                }
            }

            currentPolicy = currentPolicy.copy(
                blockedPackages = blockedFromRules + externalBlockedPackages,
                perAppLimitsMinutes = perAppLimits,
                perAppUsedMinutes = perAppUsed,
            )
            Log.i(
                TAG,
                "Synced guard policy: blocked=${currentPolicy.blockedPackages.size} limits=${perAppLimits.size}",
            )
        }

        private fun refreshPerAppUsageIfDue(context: Context) {
            val now = SystemClock.elapsedRealtime()
            val last = lastUsageRefreshMs.get()
            if (now - last < USAGE_REFRESH_INTERVAL_MS) return
            if (!lastUsageRefreshMs.compareAndSet(last, now)) return

            runCatching {
                val usageMap = UsageStatsTracker.queryTodayUsage(context).associate {
                    it.packageName.lowercase() to (it.totalForegroundSec / 60L).toInt().coerceAtLeast(0)
                }
                if (usageMap.isNotEmpty()) {
                    val mergedUsed = HashMap(currentPolicy.perAppUsedMinutes)
                    mergedUsed.putAll(usageMap)
                    currentPolicy = currentPolicy.copy(perAppUsedMinutes = mergedUsed)
                }
            }
        }
    }
}
