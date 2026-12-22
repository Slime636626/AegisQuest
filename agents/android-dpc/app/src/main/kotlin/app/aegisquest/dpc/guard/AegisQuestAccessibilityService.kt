package app.aegisquest.dpc.guard

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.os.SystemClock
import android.util.Log
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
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

    override fun onServiceConnected() {
        super.onServiceConnected()
        isServiceConnected.set(true)
        Log.i(TAG, "AegisQuestAccessibilityService connected (STANDARD_GUARD active)")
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
        if (pkg.isEmpty() || pkg == packageName) return

        val cls = event.className?.toString().orEmpty()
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
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            putExtra(LockOverlayActivity.EXTRA_CATEGORY, category)
            putExtra(LockOverlayActivity.EXTRA_REASON, reason)
            putExtra(LockOverlayActivity.EXTRA_TARGET_PACKAGE, targetPackage)
        }
        runCatching { startActivity(overlayIntent) }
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

        val isServiceConnected = AtomicBoolean(false)
        private val parentBypassUntilMs = AtomicLong(0L)

        @Volatile
        var currentPolicy: GuardPolicy = GuardPolicy()

        fun grantParentBypass(durationMs: Long = 120_000L) {
            parentBypassUntilMs.set(SystemClock.elapsedRealtime() + durationMs)
            Log.i(TAG, "Parent bypass granted for ${durationMs / 1000L}s")
        }
    }
}
