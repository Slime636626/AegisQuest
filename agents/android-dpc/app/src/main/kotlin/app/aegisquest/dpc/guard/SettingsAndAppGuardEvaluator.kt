package app.aegisquest.dpc.guard

enum class ProtectionTier(val displayTitle: String) {
    FORTRESS_DEVICE_OWNER("FORTRESS MODE — Device Owner"),
    STANDARD_GUARD("STANDARD GUARD — funguje s Google účtom"),
    SETUP_INCOMPLETE("SETUP INCOMPLETE — Activate Guard"),
}

data class GuardPolicy(
    val blockInstalls: Boolean = true,
    val blockSettingsTamper: Boolean = true,
    val blockedPackages: Set<String> = emptySet(),
    val blockedServices: Set<String> = emptySet(),
    val perAppLimitsMinutes: Map<String, Int> = emptyMap(),
    val perAppUsedMinutes: Map<String, Int> = emptyMap(),
    val poolExhausted: Boolean = false,
    val protectedPackage: String = "app.aegisquest.dpc",
    val companionLauncherPackage: String = "app.aegisquest.launcher",
    val parentBypassActive: Boolean = false,
)

sealed class GuardAction {
    data object Allow : GuardAction()
    data class BlockTamper(val category: String, val reason: String) : GuardAction()
    data class BlockApp(val reason: String) : GuardAction()
}

/**
 * Pure Kotlin evaluator for AegisQuest STANDARD_GUARD mode (works WITH Google accounts signed in).
 * Intercepts .apk sideloading, Play Store installs (when blocked), blocked apps/pool-exhausted apps,
 * and Settings anti-tamper screens (App Info for AegisQuest, Device Admin, Accessibility,
 * VPN/Private DNS, Date & Time, Multiple Users / Guest / Work Profile / Dual Apps).
 */
object SettingsAndAppGuardEvaluator {

    val PACKAGE_INSTALLERS: Set<String> = setOf(
        "com.android.packageinstaller",
        "com.google.android.packageinstaller",
        "com.miui.packageinstaller",
        "com.samsung.android.packageinstaller",
    )

    const val PLAY_STORE_PACKAGE = "com.android.vending"

    val SETTINGS_PACKAGES: Set<String> = setOf(
        "com.android.settings",
        "com.android.systemui",
        "com.samsung.android.settings",
        "com.miui.securitycenter",
        "com.huawei.systemmanager",
    )

    val EXEMPT_SYSTEM_PACKAGES: Set<String> = setOf(
        "android",
        "com.android.launcher",
        "com.android.launcher3",
        "com.google.android.apps.nexuslauncher",
        "com.sec.android.app.launcher",
        "com.android.phone",
        "com.android.dialer",
        "com.google.android.dialer",
        "com.android.emergency",
    )

    private val APP_INFO_CLASS_TOKENS = listOf(
        "installedappdetails",
        "appinfodashboard",
        "appinfo",
        "appstorage",
        "manageapplications",
        "applicationdetails",
    )

    private val APP_INFO_TEXT_TOKENS = listOf(
        "force stop",
        "uninstall",
        "clear data",
        "clear storage",
        "storage & cache",
        "vynútiť zastavenie",
        "odinštalovať",
        "vymazať údaje",
    )

    private val DEVICE_ADMIN_CLASS_TOKENS = listOf(
        "deviceadminadd",
        "deviceadminsettings",
        "deviceadminlist",
        "specialaccesssettings",
    )

    private val ACCESSIBILITY_CLASS_TOKENS = listOf(
        "accessibilitysettings",
        "toggleaccessibilityservice",
        "installedservice",
        "accessibility",
    )

    private val VPN_DNS_CLASS_TOKENS = listOf(
        "vpnsettings",
        "vpnconfig",
        "privatedns",
        "vpn",
    )

    private val DATE_TIME_CLASS_TOKENS = listOf(
        "datetimesettings",
        "zonepicker",
        "dateandtime",
    )

    private val USER_MULTI_CLASS_TOKENS = listOf(
        "usersettings",
        "multiuser",
        "managedprofile",
        "dualapp",
        "cloneapp",
        "workprofile",
        "guest",
    )

    fun evaluate(
        packageName: String,
        className: String,
        windowTexts: List<String> = emptyList(),
        policy: GuardPolicy = GuardPolicy(),
    ): GuardAction {
        if (policy.parentBypassActive) return GuardAction.Allow

        val pkg = packageName.trim().lowercase()
        val cls = className.trim().lowercase()
        if (pkg.isEmpty()) return GuardAction.Allow

        // Never block ourselves, companion launcher, or critical phone/home packages
        if (pkg == policy.protectedPackage.lowercase() ||
            pkg == policy.companionLauncherPackage.lowercase() ||
            pkg in EXEMPT_SYSTEM_PACKAGES
        ) {
            return GuardAction.Allow
        }

        // 1. Block sideloading (.apk installers) and Play Store when installs are restricted
        if (policy.blockInstalls) {
            if (pkg in PACKAGE_INSTALLERS) {
                return GuardAction.BlockTamper(
                    category = "PACKAGE_INSTALLER",
                    reason = "APK sideloading is blocked by AegisQuest Guard",
                )
            }
            if (pkg == PLAY_STORE_PACKAGE) {
                return GuardAction.BlockTamper(
                    category = "PLAY_STORE_BLOCKED",
                    reason = "App Store installs require parent approval",
                )
            }
        }

        // 2. Settings Anti-Tamper Guard
        if (policy.blockSettingsTamper && pkg in SETTINGS_PACKAGES) {
            val joinedTexts = windowTexts.joinToString(" ").lowercase()
            val mentionsSelf = joinedTexts.contains("aegisquest") ||
                joinedTexts.contains(policy.protectedPackage.lowercase())

            // Device Admin deactivation
            if (DEVICE_ADMIN_CLASS_TOKENS.any { cls.contains(it) }) {
                return GuardAction.BlockTamper(
                    category = "DEVICE_ADMIN_SETTINGS",
                    reason = "Device Admin settings are locked by parent",
                )
            }

            // Accessibility Guard deactivation
            if (ACCESSIBILITY_CLASS_TOKENS.any { cls.contains(it) }) {
                return GuardAction.BlockTamper(
                    category = "ACCESSIBILITY_SETTINGS",
                    reason = "Accessibility Guard settings are locked by parent",
                )
            }

            // Multiple Users / Guest / Dual Apps / Work Profile
            if (USER_MULTI_CLASS_TOKENS.any { cls.contains(it) }) {
                return GuardAction.BlockTamper(
                    category = "USER_SETTINGS",
                    reason = "Multiple users, Guest mode, and Dual Apps are blocked",
                )
            }

            // Date & Time tampering
            if (DATE_TIME_CLASS_TOKENS.any { cls.contains(it) }) {
                return GuardAction.BlockTamper(
                    category = "DATE_TIME_SETTINGS",
                    reason = "Date & Time settings are locked to prevent clock bypass",
                )
            }

            // VPN / Private DNS tampering
            if (VPN_DNS_CLASS_TOKENS.any { cls.contains(it) } ||
                joinedTexts.contains("private dns") ||
                joinedTexts.contains("súkromné dns")
            ) {
                return GuardAction.BlockTamper(
                    category = "VPN_DNS_SETTINGS",
                    reason = "VPN and Private DNS settings are locked",
                )
            }

            // App Info for AegisQuest DPC (legacy Views + API 34-36 Compose SpaActivity)
            val isAppInfoScreen = APP_INFO_CLASS_TOKENS.any { cls.contains(it) }
            val isSpaSettings = cls.contains("spaactivity")
            val hasDestructiveAction = APP_INFO_TEXT_TOKENS.any { joinedTexts.contains(it) }
            val hasAppInfoHeader = joinedTexts.contains("app info") || joinedTexts.contains("informácie o aplikácii")
            if (isAppInfoScreen && (mentionsSelf || windowTexts.isEmpty())) {
                return GuardAction.BlockTamper(
                    category = "APP_INFO_SELF",
                    reason = "AegisQuest App Info (Force Stop / Clear Data / Uninstall) is locked",
                )
            }
            if (isSpaSettings && (mentionsSelf || hasAppInfoHeader || hasDestructiveAction)) {
                return GuardAction.BlockTamper(
                    category = "APP_INFO_SELF",
                    reason = "AegisQuest App Info (Force Stop / Clear Data / Uninstall) is locked",
                )
            }
            if (mentionsSelf && (hasDestructiveAction || hasAppInfoHeader)) {
                return GuardAction.BlockTamper(
                    category = "APP_INFO_SELF",
                    reason = "Modifying AegisQuest app data or force-stopping it is locked",
                )
            }

            // Text fallbacks for Settings screens whose className is generic (e.g. SubSettings)
            if (joinedTexts.contains("multiple users") ||
                joinedTexts.contains("viacero používateľov") ||
                joinedTexts.contains("add user")
            ) {
                return GuardAction.BlockTamper(
                    category = "USER_SETTINGS",
                    reason = "Multiple users settings are blocked",
                )
            }
            if (joinedTexts.contains("device admin apps") ||
                joinedTexts.contains("správca zariadenia")
            ) {
                return GuardAction.BlockTamper(
                    category = "DEVICE_ADMIN_SETTINGS",
                    reason = "Device Admin settings are locked by parent",
                )
            }
            if (joinedTexts.contains("set time automatically") ||
                joinedTexts.contains("nastaviť čas automaticky")
            ) {
                return GuardAction.BlockTamper(
                    category = "DATE_TIME_SETTINGS",
                    reason = "Date & Time settings are locked to prevent clock bypass",
                )
            }
            if (joinedTexts.contains("downloaded apps") && joinedTexts.contains("accessibility")) {
                return GuardAction.BlockTamper(
                    category = "ACCESSIBILITY_SETTINGS",
                    reason = "Accessibility Guard settings are locked by parent",
                )
            }
        }

        // 3. Explicit blocked packages
        if (policy.blockedPackages.any { it.equals(pkg, ignoreCase = true) }) {
            return GuardAction.BlockApp(reason = "App is blocked by parent policy")
        }

        // 3b. Per-app daily time limits
        val matchingLimitEntry = policy.perAppLimitsMinutes.entries
            .firstOrNull { it.key.equals(pkg, ignoreCase = true) }
        if (matchingLimitEntry != null) {
            val cap = matchingLimitEntry.value
            val used = policy.perAppUsedMinutes.entries
                .firstOrNull { it.key.equals(pkg, ignoreCase = true) }?.value ?: 0
            if (cap <= 0 || used >= cap) {
                return GuardAction.BlockApp(
                    reason = "Denný limit pre aplikáciu vypršal ($used/$cap min)",
                )
            }
        }

        // 4. Shared pool exhausted (block non-settings, non-system apps)
        if (policy.poolExhausted && pkg !in SETTINGS_PACKAGES) {
            return GuardAction.BlockApp(reason = "Daily screen time pool is exhausted")
        }

        return GuardAction.Allow
    }
}
