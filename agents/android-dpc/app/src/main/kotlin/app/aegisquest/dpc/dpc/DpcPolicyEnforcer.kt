package app.aegisquest.dpc.dpc

import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.UserManager
import app.aegisquest.dpc.vpn.AegisQuestVpnService

/**
 * Pure Kotlin specification of the mandatory Device Owner hardening policy.
 * Separated from Android runtime calls so JVM unit tests can assert every flag.
 */
data class DpcHardeningSpec(
    val uninstallBlockedPackages: Set<String> = setOf(DPC_PACKAGE_NAME, LAUNCHER_PACKAGE_NAME),
    val userRestrictions: Set<String> = MANDATORY_USER_RESTRICTIONS,
    val alwaysOnVpnPackage: String = DPC_PACKAGE_NAME,
    val alwaysOnVpnLockdown: Boolean = true,
    val persistentHomePackage: String = LAUNCHER_PACKAGE_NAME,
    val suspendedPackages: Set<String> = emptySet(),
    val autoTimeRequired: Boolean = true,
    val keepAdbForTest: Boolean = false,
) {
    /**
     * Effective restriction set: when keepAdbForTest is true, DISALLOW_DEBUGGING_FEATURES
     * is omitted so automated emulator harnesses remain connected.
     */
    fun effectiveRestrictions(): Set<String> =
        if (keepAdbForTest) {
            userRestrictions - UserManager.DISALLOW_DEBUGGING_FEATURES
        } else {
            userRestrictions
        }

    companion object {
        const val DPC_PACKAGE_NAME = "app.aegisquest.dpc"
        const val LAUNCHER_PACKAGE_NAME = "app.aegisquest.launcher"
        const val LAUNCHER_HOME_ACTIVITY = "app.aegisquest.launcher.MainActivity"

        val MANDATORY_USER_RESTRICTIONS: Set<String> = setOf(
            UserManager.DISALLOW_INSTALL_APPS,
            UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES_GLOBALLY,
            UserManager.DISALLOW_ADD_USER,
            UserManager.DISALLOW_ADD_MANAGED_PROFILE,
            UserManager.DISALLOW_SAFE_BOOT,
            UserManager.DISALLOW_FACTORY_RESET,
            UserManager.DISALLOW_DEBUGGING_FEATURES,
            UserManager.DISALLOW_CONFIG_VPN,
            UserManager.DISALLOW_CONFIG_PRIVATE_DNS,
            UserManager.DISALLOW_CONFIG_DATE_TIME,
            UserManager.DISALLOW_APPS_CONTROL,
        )

        val PRODUCTION_HARDENED: DpcHardeningSpec = DpcHardeningSpec(keepAdbForTest = false)

        fun forEmulatorTest(suspendedPackages: Set<String> = emptySet()): DpcHardeningSpec =
            DpcHardeningSpec(
                suspendedPackages = suspendedPackages,
                keepAdbForTest = true,
            )
    }
}

data class DpcEnforcementReport(
    val isDeviceOwner: Boolean,
    val appliedRestrictions: Set<String>,
    val uninstallBlocked: Set<String>,
    val alwaysOnVpnSet: Boolean,
    val autoTimeRequiredSet: Boolean,
    val persistentHomeSet: Boolean,
    val suspendedCount: Int,
)

/**
 * Applies Device Owner protections via Android DevicePolicyManager:
 * - Uninstall block for DPC and companion launcher
 * - Full DISALLOW_* restriction matrix (unknown sources, safe boot, factory reset,
 *   debugging, VPN config, private DNS, date/time, multi-user, managed profile, installs, apps control)
 * - Automatic network time enforcement (setAutoTimeRequired)
 * - Always-on VPN with lockdownEnabled = true
 * - Package suspension (app freezing)
 * - Persistent HOME activity targeting app.aegisquest.launcher
 */
class DpcPolicyEnforcer(
    private val context: Context,
    private val adminComponent: ComponentName = AegisQuestDeviceAdminReceiver.getComponentName(context),
    private val dpm: DevicePolicyManager = context.getSystemService(DevicePolicyManager::class.java),
) {

    fun isDeviceOwner(): Boolean =
        runCatching { dpm.isDeviceOwnerApp(context.packageName) }.getOrDefault(false)

    fun activeRestrictionCount(): Int {
        if (!isDeviceOwner()) return 0
        return runCatching {
            val bundle = dpm.getUserRestrictions(adminComponent)
            bundle.keySet().count { bundle.getBoolean(it, false) }
        }.getOrDefault(0)
    }

    fun applyFullHardening(spec: DpcHardeningSpec = DpcHardeningSpec.PRODUCTION_HARDENED): DpcEnforcementReport {
        if (!isDeviceOwner()) {
            return DpcEnforcementReport(
                isDeviceOwner = false,
                appliedRestrictions = emptySet(),
                uninstallBlocked = emptySet(),
                alwaysOnVpnSet = false,
                autoTimeRequiredSet = false,
                persistentHomeSet = false,
                suspendedCount = 0,
            )
        }

        val blockedPackages = mutableSetOf<String>()
        for (pkg in spec.uninstallBlockedPackages) {
            runCatching {
                dpm.setUninstallBlocked(adminComponent, pkg, true)
                blockedPackages.add(pkg)
            }
        }

        val appliedRestrictions = mutableSetOf<String>()
        for (restriction in spec.effectiveRestrictions()) {
            runCatching {
                dpm.addUserRestriction(adminComponent, restriction)
                appliedRestrictions.add(restriction)
            }
        }

        // Explicitly clear DISALLOW_DEBUGGING_FEATURES only when keepAdbForTest is true
        if (spec.keepAdbForTest) {
            runCatching { dpm.clearUserRestriction(adminComponent, UserManager.DISALLOW_DEBUGGING_FEATURES) }
        }

        @Suppress("DEPRECATION")
        val autoTimeSet = if (spec.autoTimeRequired) {
            runCatching {
                dpm.setAutoTimeRequired(adminComponent, true)
                true
            }.getOrDefault(false)
        } else {
            false
        }

        val vpnSet = runCatching {
            dpm.setAlwaysOnVpnPackage(
                adminComponent,
                spec.alwaysOnVpnPackage,
                spec.alwaysOnVpnLockdown,
            )
            true
        }.getOrDefault(false)

        val homeSet = configurePersistentHome(spec.persistentHomePackage)

        val suspendedCount = if (spec.suspendedPackages.isNotEmpty()) {
            setPackagesSuspended(spec.suspendedPackages, suspended = true)
        } else {
            0
        }

        return DpcEnforcementReport(
            isDeviceOwner = true,
            appliedRestrictions = appliedRestrictions,
            uninstallBlocked = blockedPackages,
            alwaysOnVpnSet = vpnSet,
            autoTimeRequiredSet = autoTimeSet,
            persistentHomeSet = homeSet,
            suspendedCount = suspendedCount,
        )
    }

    fun setPackagesSuspended(packages: Set<String>, suspended: Boolean): Int {
        if (!isDeviceOwner() || packages.isEmpty()) return 0
        val targets = packages.filter { it != context.packageName && it != DpcHardeningSpec.LAUNCHER_PACKAGE_NAME }.toTypedArray()
        if (targets.isEmpty()) return 0
        return runCatching {
            val failed = dpm.setPackagesSuspended(adminComponent, targets, suspended)
            targets.size - failed.size
        }.getOrDefault(0)
    }

    fun configurePersistentHome(launcherPackage: String = DpcHardeningSpec.LAUNCHER_PACKAGE_NAME): Boolean {
        if (!isDeviceOwner()) return false
        val homeFilter = IntentFilter(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_HOME)
            addCategory(Intent.CATEGORY_DEFAULT)
        }
        val homeActivity = ComponentName(launcherPackage, DpcHardeningSpec.LAUNCHER_HOME_ACTIVITY)
        return runCatching {
            dpm.addPersistentPreferredActivity(adminComponent, homeFilter, homeActivity)
            true
        }.getOrDefault(false)
    }

    fun releaseForBreakGlassUnenroll(spec: DpcHardeningSpec = DpcHardeningSpec.PRODUCTION_HARDENED): Boolean {
        if (!isDeviceOwner()) return false
        return runCatching {
            for (pkg in spec.uninstallBlockedPackages) {
                runCatching { dpm.setUninstallBlocked(adminComponent, pkg, false) }
            }
            for (restriction in spec.userRestrictions) {
                runCatching { dpm.clearUserRestriction(adminComponent, restriction) }
            }
            @Suppress("DEPRECATION")
            runCatching { dpm.setAutoTimeRequired(adminComponent, false) }
            runCatching { dpm.setAlwaysOnVpnPackage(adminComponent, null, false) }
            runCatching { dpm.clearPackagePersistentPreferredActivities(adminComponent, context.packageName) }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                dpm.clearDeviceOwnerApp(context.packageName)
            }
            true
        }.getOrDefault(false)
    }

    fun ensureVpnStarted() {
        runCatching {
            val intent = Intent(context, AegisQuestVpnService::class.java).apply {
                action = AegisQuestVpnService.ACTION_START
            }
            context.startForegroundService(intent)
        }
    }
}
