package app.aegisquest.dpc

import app.aegisquest.dpc.guard.GuardAction
import app.aegisquest.dpc.guard.GuardPolicy
import app.aegisquest.dpc.guard.SettingsAndAppGuardEvaluator
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SettingsAndAppGuardEvaluatorTest {

    @Test
    fun `blocks apk installers and play store when blockInstalls is true`() {
        val policy = GuardPolicy(blockInstalls = true)
        val installer = SettingsAndAppGuardEvaluator.evaluate(
            packageName = "com.google.android.packageinstaller",
            className = "com.android.packageinstaller.InstallStart",
            policy = policy,
        )
        assertTrue(installer is GuardAction.BlockTamper)
        assertEquals("PACKAGE_INSTALLER", (installer as GuardAction.BlockTamper).category)

        val playStore = SettingsAndAppGuardEvaluator.evaluate(
            packageName = "com.android.vending",
            className = "com.android.vending.AssetBrowserActivity",
            policy = policy,
        )
        assertTrue(playStore is GuardAction.BlockTamper)
        assertEquals("PLAY_STORE_BLOCKED", (playStore as GuardAction.BlockTamper).category)
    }

    @Test
    fun `intercepts all critical Settings anti-tamper screens`() {
        val policy = GuardPolicy(blockSettingsTamper = true)

        val appInfo = SettingsAndAppGuardEvaluator.evaluate(
            packageName = "com.android.settings",
            className = "com.android.settings.applications.InstalledAppDetails",
            windowTexts = listOf("AegisQuest DPC", "Force stop", "Uninstall"),
            policy = policy,
        )
        assertTrue(appInfo is GuardAction.BlockTamper)
        assertEquals("APP_INFO_SELF", (appInfo as GuardAction.BlockTamper).category)

        val spaAppInfo = SettingsAndAppGuardEvaluator.evaluate(
            packageName = "com.android.settings",
            className = "com.android.settings.spa.SpaActivity",
            windowTexts = listOf("App info", "AegisQuest DPC", "Force stop"),
            policy = policy,
        )
        assertTrue(spaAppInfo is GuardAction.BlockTamper)
        assertEquals("APP_INFO_SELF", (spaAppInfo as GuardAction.BlockTamper).category)

        val deviceAdmin = SettingsAndAppGuardEvaluator.evaluate(
            packageName = "com.android.settings",
            className = "com.android.settings.applications.specialaccess.deviceadmin.DeviceAdminAdd",
            policy = policy,
        )
        assertTrue(deviceAdmin is GuardAction.BlockTamper)
        assertEquals("DEVICE_ADMIN_SETTINGS", (deviceAdmin as GuardAction.BlockTamper).category)

        val accessibility = SettingsAndAppGuardEvaluator.evaluate(
            packageName = "com.android.settings",
            className = "com.android.settings.accessibility.AccessibilitySettings",
            policy = policy,
        )
        assertTrue(accessibility is GuardAction.BlockTamper)
        assertEquals("ACCESSIBILITY_SETTINGS", (accessibility as GuardAction.BlockTamper).category)

        val vpn = SettingsAndAppGuardEvaluator.evaluate(
            packageName = "com.android.settings",
            className = "com.android.settings.vpn2.VpnSettings",
            policy = policy,
        )
        assertTrue(vpn is GuardAction.BlockTamper)
        assertEquals("VPN_DNS_SETTINGS", (vpn as GuardAction.BlockTamper).category)

        val dateTime = SettingsAndAppGuardEvaluator.evaluate(
            packageName = "com.android.settings",
            className = "com.android.settings.datetime.DateTimeSettings",
            policy = policy,
        )
        assertTrue(dateTime is GuardAction.BlockTamper)
        assertEquals("DATE_TIME_SETTINGS", (dateTime as GuardAction.BlockTamper).category)

        val users = SettingsAndAppGuardEvaluator.evaluate(
            packageName = "com.android.settings",
            className = "com.android.settings.users.UserSettings",
            policy = policy,
        )
        assertTrue(users is GuardAction.BlockTamper)
        assertEquals("USER_SETTINGS", (users as GuardAction.BlockTamper).category)
    }

    @Test
    fun `blocks explicit blocked packages and exhausted pool but allows parent bypass`() {
        val blockedPkg = SettingsAndAppGuardEvaluator.evaluate(
            packageName = "com.zhiliaoapp.musically",
            className = "MainActivity",
            policy = GuardPolicy(blockedPackages = setOf("com.zhiliaoapp.musically")),
        )
        assertTrue(blockedPkg is GuardAction.BlockApp)

        val exhausted = SettingsAndAppGuardEvaluator.evaluate(
            packageName = "com.supercell.brawlstars",
            className = "GameActivity",
            policy = GuardPolicy(poolExhausted = true),
        )
        assertTrue(exhausted is GuardAction.BlockApp)

        val bypass = SettingsAndAppGuardEvaluator.evaluate(
            packageName = "com.android.settings",
            className = "com.android.settings.users.UserSettings",
            policy = GuardPolicy(parentBypassActive = true),
        )
        assertEquals(GuardAction.Allow, bypass)
    }

    @Test
    fun `never blocks self, companion launcher, or critical phone apps`() {
        val policy = GuardPolicy(poolExhausted = true, blockSettingsTamper = true, blockInstalls = true)
        assertEquals(
            GuardAction.Allow,
            SettingsAndAppGuardEvaluator.evaluate("app.aegisquest.dpc", "MainActivity", policy = policy),
        )
        assertEquals(
            GuardAction.Allow,
            SettingsAndAppGuardEvaluator.evaluate("app.aegisquest.launcher", "MainActivity", policy = policy),
        )
        assertEquals(
            GuardAction.Allow,
            SettingsAndAppGuardEvaluator.evaluate("com.android.dialer", "DialerActivity", policy = policy),
        )
    }
}
