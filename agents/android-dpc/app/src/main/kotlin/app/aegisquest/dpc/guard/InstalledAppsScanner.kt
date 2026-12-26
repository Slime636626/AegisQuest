package app.aegisquest.dpc.guard

import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.os.Build
import app.aegisquest.dpc.domain.AppCategorizer
import app.aegisquest.dpc.domain.AppRule

data class InstalledAppInfo(
    val packageName: String,
    val label: String,
    val category: String,
    val isSystemApp: Boolean,
    val usedMinutesToday: Int = 0,
)

/**
 * Real PackageManager scanner for launchable Android apps + pure Kotlin rule merger.
 */
object InstalledAppsScanner {

    const val DEFAULT_DAILY_CAP_MINUTES = 60

    fun scanInstalledApps(context: Context): List<InstalledAppInfo> {
        val pm = context.packageManager
        val launcherIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val resolveInfos = runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.queryIntentActivities(
                    launcherIntent,
                    PackageManager.ResolveInfoFlags.of(PackageManager.MATCH_ALL.toLong()),
                )
            } else {
                @Suppress("DEPRECATION")
                pm.queryIntentActivities(launcherIntent, PackageManager.MATCH_ALL)
            }
        }.getOrDefault(emptyList())

        val usageByPackage = runCatching {
            UsageStatsTracker.queryTodayUsage(context).associate {
                it.packageName.lowercase() to (it.totalForegroundSec / 60L).toInt().coerceAtLeast(0)
            }
        }.getOrDefault(emptyMap())

        val exemptLower = SettingsAndAppGuardEvaluator.EXEMPT_SYSTEM_PACKAGES.map { it.lowercase() }.toSet()
        val selfLower = context.packageName.lowercase()

        val seen = HashSet<String>()
        val result = ArrayList<InstalledAppInfo>()

        for (ri in resolveInfos) {
            val activityInfo = ri.activityInfo ?: continue
            val pkg = activityInfo.packageName?.trim().orEmpty()
            val pkgLower = pkg.lowercase()
            if (pkg.isEmpty() || !seen.add(pkgLower)) continue
            if (pkgLower == selfLower || pkgLower == "com.android.settings" || pkgLower in exemptLower) {
                continue
            }

            val appInfo = activityInfo.applicationInfo
            val isSystemApp = appInfo != null &&
                (appInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0 &&
                (appInfo.flags and ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) == 0

            val label = runCatching {
                ri.loadLabel(pm).toString().trim()
            }.getOrDefault("").ifBlank { pkg }

            val category = mapCategory(appInfo)
            val usedMinutes = usageByPackage[pkgLower] ?: 0

            result.add(
                InstalledAppInfo(
                    packageName = pkg,
                    label = label,
                    category = category,
                    isSystemApp = isSystemApp,
                    usedMinutesToday = usedMinutes,
                ),
            )
        }

        return result.sortedWith(
            compareBy<InstalledAppInfo> { it.isSystemApp }
                .thenBy { it.label.lowercase() },
        )
    }

    private fun mapCategory(appInfo: ApplicationInfo?): String {
        if (appInfo == null) return "Aplikácia"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return when (appInfo.category) {
                ApplicationInfo.CATEGORY_GAME -> "Hry"
                ApplicationInfo.CATEGORY_SOCIAL -> "Sociálne"
                ApplicationInfo.CATEGORY_VIDEO -> "Video"
                ApplicationInfo.CATEGORY_AUDIO -> "Hudba"
                ApplicationInfo.CATEGORY_MAPS -> "Mapy"
                ApplicationInfo.CATEGORY_PRODUCTIVITY,
                ApplicationInfo.CATEGORY_NEWS,
                -> "Nástroje"
                else -> inferCategoryByPackage(appInfo.packageName)
            }
        }
        return inferCategoryByPackage(appInfo.packageName)
    }

    internal fun inferCategoryByPackage(packageName: String?): String {
        val pkg = packageName.orEmpty().lowercase()
        return when {
            pkg.contains("browser") || pkg.contains("chrome") || pkg.contains("firefox") || pkg.contains("edge") -> "Prehliadač"
            pkg.contains("youtube") || pkg.contains("netflix") || pkg.contains("video") || pkg.contains("tiktok") -> "Video"
            pkg.contains("spotify") || pkg.contains("music") || pkg.contains("audio") -> "Hudba"
            pkg.contains("maps") || pkg.contains("waze") -> "Mapy"
            pkg.contains("instagram") || pkg.contains("snapchat") || pkg.contains("facebook") || pkg.contains("whatsapp") || pkg.contains("discord") -> "Sociálne"
            pkg.contains("game") || pkg.contains("roblox") || pkg.contains("minecraft") || pkg.contains("supercell") -> "Hry"
            else -> "Aplikácia"
        }
    }

    /**
     * Pure Kotlin merger: preserves parent-configured `blocked` & `dailyCapMinutes`,
     * updates live usage/system/installed flags, and adds newly detected apps with
     * `blocked = false` and `dailyCapMinutes = 60`.
     */
    fun mergeDetectedAppsWithRules(
        detected: List<InstalledAppInfo>,
        existingRules: List<AppRule>,
    ): List<AppRule> {
        val existingByPkg = existingRules.associateBy { it.packageName.lowercase() }
        val merged = ArrayList<AppRule>(detected.size + existingRules.size)
        val seenLower = HashSet<String>()

        for (app in detected) {
            val key = app.packageName.lowercase()
            if (!seenLower.add(key)) continue
            val existing = existingByPkg[key]
            val classified = AppCategorizer.classify(app.packageName, app.label, app.category)
            if (existing != null) {
                merged.add(
                    existing.copy(
                        label = app.label.ifBlank { existing.label },
                        category = existing.appCategory.labelSk.ifBlank { classified.category.labelSk },
                        usedMinutesToday = app.usedMinutesToday,
                        isSystemApp = app.isSystemApp,
                        isInstalled = true,
                        tags = existing.tags.ifEmpty { classified.tags },
                    ),
                )
            } else {
                val isUnlimited = classified.category.defaultDailyMinutes < 0
                merged.add(
                    AppRule(
                        packageName = app.packageName,
                        label = app.label,
                        category = classified.category.labelSk,
                        blocked = false,
                        dailyCapMinutes = if (isUnlimited) 0 else classified.category.defaultDailyMinutes,
                        usedMinutesToday = app.usedMinutesToday,
                        isSystemApp = app.isSystemApp,
                        isInstalled = true,
                        appCategory = classified.category,
                        tags = classified.tags,
                        unlimited = isUnlimited,
                    ),
                )
            }
        }

        // Preserve any parent-configured rules for apps not currently detected
        for (rule in existingRules) {
            val key = rule.packageName.lowercase()
            if (seenLower.add(key)) {
                merged.add(rule.copy(isInstalled = false))
            }
        }

        return merged.sortedWith(
            compareByDescending<AppRule> { it.blocked }
                .thenBy { it.isSystemApp }
                .thenBy { it.label.lowercase() },
        )
    }
}
