package app.aegisquest.dpc

import app.aegisquest.dpc.domain.AppMode
import app.aegisquest.dpc.domain.CosmeticCatalog
import app.aegisquest.dpc.domain.CreatedByRole
import app.aegisquest.dpc.domain.GoalMilestone
import app.aegisquest.dpc.domain.HabitGoal
import app.aegisquest.dpc.domain.HabitKind
import app.aegisquest.dpc.domain.HabitTrackingMode
import app.aegisquest.dpc.domain.HeroAvatarConfig
import app.aegisquest.dpc.domain.ValuationStatus
import app.aegisquest.dpc.guard.ScreenTimeMeterEngine
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LiveMeterAndHabitValuationTest {

    @Test
    fun `meter counts daily time on self and home but app time ONLY for active foreground app`() {
        val meter = ScreenTimeMeterEngine(initialDateIso = "2026-12-26")
        meter.activeAppMode = AppMode.CHILD_LAUNCHER

        // 1. Inside AegisQuest itself: daily ticks, app does NOT tick
        meter.onForegroundPackageChanged("app.aegisquest.dpc")
        assertTrue(meter.tick(deltaSeconds = 10, screenInteractiveAndUnlocked = true, selfPackage = "app.aegisquest.dpc", todayIso = "2026-12-26"))
        assertEquals(10L, meter.dailyUsedSeconds)
        assertEquals(0L, meter.appSeconds("app.aegisquest.dpc"))

        // 2. Inside Roblox: both daily AND Roblox tick
        meter.onForegroundPackageChanged("com.roblox.client")
        meter.tick(deltaSeconds = 30, screenInteractiveAndUnlocked = true, selfPackage = "app.aegisquest.dpc", todayIso = "2026-12-26")
        assertEquals(40L, meter.dailyUsedSeconds)
        assertEquals(30L, meter.appSeconds("com.roblox.client"))

        // 3. Switch to Home screen: daily ticks, Roblox STOPS ticking!
        meter.onForegroundPackageChanged("com.google.android.apps.nexuslauncher")
        meter.tick(deltaSeconds = 20, screenInteractiveAndUnlocked = true, selfPackage = "app.aegisquest.dpc", todayIso = "2026-12-26")
        assertEquals(60L, meter.dailyUsedSeconds)
        assertEquals(30L, meter.appSeconds("com.roblox.client"))

        // 4. Parent Dashboard mode: pauses everything
        meter.activeAppMode = AppMode.PARENT_DASHBOARD
        assertFalse(meter.tick(deltaSeconds = 60, screenInteractiveAndUnlocked = true, selfPackage = "app.aegisquest.dpc", todayIso = "2026-12-26"))
        assertEquals(60L, meter.dailyUsedSeconds)

        // 5. Screen OFF / locked: pauses everything
        meter.activeAppMode = AppMode.CHILD_LAUNCHER
        assertFalse(meter.tick(deltaSeconds = 60, screenInteractiveAndUnlocked = false, selfPackage = "app.aegisquest.dpc", todayIso = "2026-12-26"))
        assertEquals(60L, meter.dailyUsedSeconds)

        // 6. Midnight reset clears counters
        assertTrue(meter.resetIfNewDay("2026-12-27"))
        assertEquals(0L, meter.dailyUsedSeconds)
        assertEquals(0L, meter.appSeconds("com.roblox.client"))
    }

    @Test
    fun `meter detects daily and per-app exhaustion accurately`() {
        val meter = ScreenTimeMeterEngine(initialDateIso = "2026-12-26")
        meter.activeAppMode = AppMode.CHILD_LAUNCHER
        meter.onForegroundPackageChanged("com.google.android.youtube")
        meter.tick(deltaSeconds = 60, screenInteractiveAndUnlocked = true, selfPackage = "app.aegisquest.dpc", todayIso = "2026-12-26")
        assertTrue(meter.isAppLimitReached("com.google.android.youtube", 1))
        assertFalse(meter.isAppLimitReached("com.google.android.youtube", 2))
        assertTrue(meter.isDailyLimitReached(1))
        assertFalse(meter.isDailyLimitReached(2))
    }

    @Test
    fun `cosmetic perks boost coins and xp accurately`() {
        val avatar = HeroAvatarConfig(
            equippedHat = "hat_crown",      // +15% coins
            equippedOutfit = "outfit_star", // +20% xp
            equippedPet = "pet_dragon",     // +15% coins, +15% xp
            equippedAura = "aura_gold",     // +10% coins
        )
        val bonuses = CosmeticCatalog.computeBonusMultipliers(avatar)
        assertEquals(40, bonuses.totalCoinBonusPct)
        assertEquals(35, bonuses.totalXpBonusPct)
        assertEquals(14, bonuses.boostCoins(10))
        assertEquals(27, bonuses.boostXp(20))
    }

    @Test
    fun `child-created habit defaults to PENDING_PARENT_VALUATION with zero effective coins`() {
        val childHabit = HabitGoal(
            id = "h-child",
            title = "Vypiť vodu",
            kind = HabitKind.HABIT,
            trackingMode = HabitTrackingMode.COUNTER,
            targetCount = 6,
            createdBy = CreatedByRole.CHILD,
        )
        assertEquals(ValuationStatus.PENDING_PARENT_VALUATION, childHabit.valuationStatus)
        assertEquals(0, childHabit.effectiveRewardCoins)

        val valued = childHabit.copy(valuationStatus = ValuationStatus.VALUED_WITH_COINS, rewardCoins = 20)
        assertEquals(20, valued.effectiveRewardCoins)

        val trackingOnly = childHabit.copy(valuationStatus = ValuationStatus.TRACKING_ONLY, rewardCoins = 0)
        assertEquals(0, trackingOnly.effectiveRewardCoins)

        val goal = HabitGoal(
            id = "g1",
            title = "Prečítať knihu",
            kind = HabitKind.GOAL,
            milestones = listOf(GoalMilestone("m1", "Kapitola 1", true), GoalMilestone("m2", "Kapitola 2", false)),
            createdBy = CreatedByRole.PARENT,
            rewardCoins = 40,
        )
        assertEquals(ValuationStatus.VALUED_WITH_COINS, goal.valuationStatus)
        assertEquals(40, goal.effectiveRewardCoins)
    }

    @Test
    fun `browser package helper identifies Chrome and Firefox`() {
        assertTrue(ScreenTimeMeterEngine.isBrowserPackage("com.android.chrome"))
        assertTrue(ScreenTimeMeterEngine.isBrowserPackage("org.mozilla.firefox"))
        assertFalse(ScreenTimeMeterEngine.isBrowserPackage("com.roblox.client"))
    }
}
