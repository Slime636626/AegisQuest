package app.aegisquest.dpc

import app.aegisquest.dpc.data.AegisLocalStore
import app.aegisquest.dpc.domain.AppRule
import app.aegisquest.dpc.domain.FamilyState
import app.aegisquest.dpc.guard.GuardAction
import app.aegisquest.dpc.guard.GuardPolicy
import app.aegisquest.dpc.guard.InstalledAppInfo
import app.aegisquest.dpc.guard.InstalledAppsScanner
import app.aegisquest.dpc.guard.SettingsAndAppGuardEvaluator
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class InstalledAppsAndBlockingTest {

    @Test
    fun `mergeDetectedAppsWithRules preserves parent limits and blocks while adding new apps`() {
        val existing = listOf(
            AppRule(
                packageName = "com.google.android.youtube",
                label = "Old YouTube Label",
                category = "Video",
                blocked = true,
                dailyCapMinutes = 15,
                usedMinutesToday = 2,
                isSystemApp = false,
                isInstalled = true,
            ),
            AppRule(
                packageName = "com.removed.game",
                label = "Removed Game",
                category = "Hry",
                blocked = true,
                dailyCapMinutes = 0,
            ),
        )
        val detected = listOf(
            InstalledAppInfo(
                packageName = "com.google.android.youtube",
                label = "YouTube",
                category = "Video",
                isSystemApp = false,
                usedMinutesToday = 12,
            ),
            InstalledAppInfo(
                packageName = "com.android.chrome",
                label = "Chrome",
                category = "Prehliadač",
                isSystemApp = true,
                usedMinutesToday = 5,
            ),
        )

        val merged = InstalledAppsScanner.mergeDetectedAppsWithRules(detected, existing)
        assertEquals(3, merged.size)

        val yt = merged.first { it.packageName == "com.google.android.youtube" }
        assertTrue(yt.blocked)
        assertEquals(15, yt.dailyCapMinutes)
        assertEquals(12, yt.usedMinutesToday)
        assertEquals("YouTube", yt.label)
        assertTrue(yt.isInstalled)

        val chrome = merged.first { it.packageName == "com.android.chrome" }
        assertFalse(chrome.blocked)
        assertTrue(chrome.unlimited)
        assertEquals(0, chrome.dailyCapMinutes)
        assertEquals(5, chrome.usedMinutesToday)
        assertTrue(chrome.isSystemApp)
        assertTrue(chrome.isInstalled)

        val removed = merged.first { it.packageName == "com.removed.game" }
        assertTrue(removed.blocked)
        assertFalse(removed.isInstalled)
    }

    @Test
    fun `newly scanned game or social apps start allowed and unlimited`() {
        val detected = listOf(
            InstalledAppInfo(packageName = "com.roblox.client", label = "Roblox", category = "Hry", isSystemApp = false),
            InstalledAppInfo(packageName = "com.zhiliaoapp.musically", label = "TikTok", category = "Sociálne", isSystemApp = false),
        )
        val merged = InstalledAppsScanner.mergeDetectedAppsWithRules(detected, emptyList())
        assertEquals(2, merged.size)
        merged.forEach { rule ->
            assertFalse("App ${rule.label} must start allowed", rule.blocked)
            assertTrue("App ${rule.label} must start unlimited", rule.unlimited)
            assertEquals(0, rule.dailyCapMinutes)
        }
    }

    @Test
    fun `evaluator blocks app when daily limit is zero`() {
        val policy = GuardPolicy(
            perAppLimitsMinutes = mapOf("com.example.game" to 0),
            perAppUsedMinutes = mapOf("com.example.game" to 0),
        )
        val action = SettingsAndAppGuardEvaluator.evaluate(
            packageName = "com.example.game",
            className = "com.example.game.MainActivity",
            policy = policy,
        )
        assertTrue(action is GuardAction.BlockApp)
    }

    @Test
    fun `evaluator blocks app when usedMinutes meets or exceeds daily cap`() {
        val policy = GuardPolicy(
            perAppLimitsMinutes = mapOf("com.example.video" to 30),
            perAppUsedMinutes = mapOf("com.example.video" to 30),
        )
        val action = SettingsAndAppGuardEvaluator.evaluate(
            packageName = "com.example.video",
            className = "com.example.video.PlayerActivity",
            policy = policy,
        )
        assertTrue(action is GuardAction.BlockApp)
        assertTrue((action as GuardAction.BlockApp).reason.contains("30/30"))
    }

    @Test
    fun `evaluator blocks explicitly blocked package`() {
        val policy = GuardPolicy(
            blockedPackages = setOf("com.android.chrome"),
        )
        val action = SettingsAndAppGuardEvaluator.evaluate(
            packageName = "com.android.chrome",
            className = "com.google.android.apps.chrome.Main",
            policy = policy,
        )
        assertTrue(action is GuardAction.BlockApp)
    }

    @Test
    fun `evaluator allows app when usedMinutes is below daily cap`() {
        val policy = GuardPolicy(
            perAppLimitsMinutes = mapOf("com.example.reader" to 60),
            perAppUsedMinutes = mapOf("com.example.reader" to 25),
        )
        val action = SettingsAndAppGuardEvaluator.evaluate(
            packageName = "com.example.reader",
            className = "com.example.reader.MainActivity",
            policy = policy,
        )
        assertEquals(GuardAction.Allow, action)
    }

    @Test
    fun `AppRule new fields survive JSON round-trip`() {
        val state = FamilyState(
            familyId = "fam-1",
            familyName = "Test",
            appRules = listOf(
                AppRule(
                    packageName = "com.example.app",
                    label = "Example",
                    category = "Hry",
                    blocked = true,
                    dailyCapMinutes = 20,
                    usedMinutesToday = 14,
                    isSystemApp = true,
                    isInstalled = false,
                ),
            ),
        )

        val json = AegisLocalStore.toJsonString(state)
        val restored = AegisLocalStore.fromJsonString(json)

        assertEquals(1, restored.appRules.size)
        val rule = restored.appRules.first()
        assertEquals("com.example.app", rule.packageName)
        assertTrue(rule.blocked)
        assertEquals(20, rule.dailyCapMinutes)
        assertEquals(14, rule.usedMinutesToday)
        assertTrue(rule.isSystemApp)
        assertFalse(rule.isInstalled)
    }
}
