package app.aegisquest.dpc.guard

import android.app.AppOpsManager
import android.app.usage.UsageStatsManager
import android.content.Context
import android.os.Build
import android.os.Process
import app.aegisquest.dpc.engine.MonotonicLeaseStore
import java.util.Calendar

data class AppUsageEntry(
    val packageName: String,
    val totalForegroundSec: Long,
)

/**
 * Reads UsageStatsManager (PACKAGE_USAGE_STATS) for STANDARD_GUARD metering
 * and feeds elapsed foreground deltas into MonotonicLeaseStore.
 */
object UsageStatsTracker {

    fun hasUsageAccess(context: Context): Boolean {
        val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
        val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            appOps.unsafeCheckOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                context.packageName,
            )
        } else {
            @Suppress("DEPRECATION")
            appOps.checkOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                context.packageName,
            )
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    fun queryTodayUsage(context: Context): List<AppUsageEntry> {
        if (!hasUsageAccess(context)) return emptyList()
        val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return emptyList()

        val cal = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val startMs = cal.timeInMillis
        val nowMs = System.currentTimeMillis()
        if (nowMs <= startMs) return emptyList()

        val stats = runCatching {
            usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, startMs, nowMs)
        }.getOrNull().orEmpty()

        return stats
            .filter { it.totalTimeInForeground >= 1_000L }
            .groupBy { it.packageName }
            .map { (pkg, items) ->
                AppUsageEntry(
                    packageName = pkg,
                    totalForegroundSec = items.sumOf { it.totalTimeInForeground } / 1_000L,
                )
            }
            .sortedByDescending { it.totalForegroundSec }
    }

    fun recordDeltaIntoLeaseStore(
        context: Context,
        leaseStore: MonotonicLeaseStore,
        exemptPackages: Set<String> = SettingsAndAppGuardEvaluator.EXEMPT_SYSTEM_PACKAGES,
    ): Long {
        val entries = queryTodayUsage(context)
        val prefs = context.getSharedPreferences(PREFS_USAGE, Context.MODE_PRIVATE)
        var addedSec = 0L

        for (entry in entries) {
            if (entry.packageName == context.packageName || entry.packageName in exemptPackages) continue
            val lastRecorded = prefs.getLong("pkg_${entry.packageName}", 0L)
            val delta = entry.totalForegroundSec - lastRecorded
            if (delta > 0L) {
                leaseStore.recordUsage(
                    deltaSec = delta,
                    category = "app",
                    appId = entry.packageName,
                    consumesPool = true,
                )
                prefs.edit().putLong("pkg_${entry.packageName}", entry.totalForegroundSec).apply()
                addedSec += delta
            }
        }
        return addedSec
    }

    private const val PREFS_USAGE = "aegisquest_usage_stats_cursor"
}
