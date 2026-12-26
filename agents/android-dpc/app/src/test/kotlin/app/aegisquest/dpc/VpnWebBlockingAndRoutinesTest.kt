package app.aegisquest.dpc

import app.aegisquest.dpc.data.AegisLocalStore
import app.aegisquest.dpc.domain.AppCategorizer
import app.aegisquest.dpc.domain.AppCategory
import app.aegisquest.dpc.domain.AppRule
import app.aegisquest.dpc.domain.ChildProfile
import app.aegisquest.dpc.domain.FamilyState
import app.aegisquest.dpc.domain.GeofenceZone
import app.aegisquest.dpc.domain.QuestItem
import app.aegisquest.dpc.domain.QuestStatus
import app.aegisquest.dpc.domain.RemainingTimeTier
import app.aegisquest.dpc.domain.Routine
import app.aegisquest.dpc.domain.RoutineAction
import app.aegisquest.dpc.domain.RoutineCondition
import app.aegisquest.dpc.domain.RoutineEvaluator
import app.aegisquest.dpc.domain.WebFilterPolicy
import app.aegisquest.dpc.domain.computeRemainingTimeTier
import app.aegisquest.dpc.vpn.BrowserFilterMode
import app.aegisquest.dpc.vpn.DnsSniPacketInspector
import app.aegisquest.dpc.vpn.DomainFilterPolicy
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class VpnWebBlockingAndRoutinesTest {

    @Test
    fun `dns web filter blocks tiktok, poki gaming web, and dns google while allowing wikipedia`() {
        val policy = DomainFilterPolicy(
            browserMode = BrowserFilterMode.BLOCKLIST_PLUS_SERVICES,
            blockedServices = setOf("tiktok", "gaming_web", "adult_18"),
            blockedDomains = setOf("example-bad.sk"),
            blockDoh = true,
            blockQuic = true,
        )

        assertTrue(DnsSniPacketInspector.evaluateDomain("www.tiktok.com", policy).blocked)
        assertTrue(DnsSniPacketInspector.evaluateDomain("poki.com", policy).blocked)
        assertTrue(DnsSniPacketInspector.evaluateDomain("crazygames.com", policy).blocked)
        assertTrue(DnsSniPacketInspector.evaluateDomain("dns.google", policy).blocked)
        assertTrue(DnsSniPacketInspector.evaluateDomain("example-bad.sk", policy).blocked)
        assertFalse(DnsSniPacketInspector.evaluateDomain("sk.wikipedia.org", policy).blocked)
    }

    @Test
    fun `app categorizer distinguishes video games from educational apps`() {
        val roblox = AppCategorizer.classify("com.roblox.client", "Roblox")
        assertEquals(AppCategory.VIDEO_GAMES, roblox.category)

        val minecraft = AppCategorizer.classify("com.mojang.minecraftpe", "Minecraft")
        assertEquals(AppCategory.VIDEO_GAMES, minecraft.category)

        val duolingo = AppCategorizer.classify("com.duolingo", "Duolingo")
        assertEquals(AppCategory.EDUCATIONAL, duolingo.category)

        val khan = AppCategorizer.classify("org.khanacademy.android", "Khan Academy")
        assertEquals(AppCategory.EDUCATIONAL, khan.category)

        val (updated, limits) = AppCategorizer.autoCategorizeAndApplyPreset(
            rules = listOf(
                AppRule("com.roblox.client", "Roblox"),
                AppRule("com.duolingo", "Duolingo"),
            ),
            existingCategoryLimits = emptyList(),
            applyDefaultLimits = true,
        )
        assertTrue(limits.isNotEmpty())
        val robloxRule = updated.first { it.packageName == "com.roblox.client" }
        assertEquals(45, robloxRule.dailyCapMinutes)
        assertFalse(robloxRule.unlimited)

        val duoRule = updated.first { it.packageName == "com.duolingo" }
        assertTrue(duoRule.unlimited)
    }

    @Test
    fun `routine evaluator enforces overnight time window, days, geofence, and quest gates`() {
        val schoolZone = GeofenceZone(id = "z-school", name = "Škola", latitude = 48.1486, longitude = 17.1077, radiusMeters = 250.0)
        val state = FamilyState(
            familyId = "f1",
            children = listOf(ChildProfile(id = "c1", name = "Nina", coins = 50)),
            quests = listOf(QuestItem(id = "q1", title = "Úloha", status = QuestStatus.APPROVED)),
            geofences = listOf(schoolZone),
            appRules = listOf(
                AppRule("com.roblox.client", "Roblox", appCategory = AppCategory.VIDEO_GAMES, dailyCapMinutes = 60),
                AppRule("com.duolingo", "Duolingo", appCategory = AppCategory.EDUCATIONAL, unlimited = true),
            ),
            routines = listOf(
                Routine(
                    id = "r-bedtime",
                    name = "Večierka",
                    enabled = true,
                    conditions = listOf(RoutineCondition.TimeWindow("21:00", "07:00")),
                    actions = listOf(RoutineAction.BlockCategories(setOf(AppCategory.VIDEO_GAMES)), RoutineAction.EnableSafeWeb),
                ),
                Routine(
                    id = "r-school",
                    name = "Škola",
                    enabled = true,
                    conditions = listOf(
                        RoutineCondition.DaysOfWeek(setOf(1, 2, 3, 4, 5)),
                        RoutineCondition.LocationGeofence("z-school", "Škola"),
                    ),
                    actions = listOf(RoutineAction.AllowOnlyCategories(setOf(AppCategory.EDUCATIONAL))),
                ),
                Routine(
                    id = "r-bonus",
                    name = "Odmena",
                    enabled = true,
                    conditions = listOf(RoutineCondition.QuestOrReward(requireCompletedQuestCount = 1, minCoins = 30)),
                    actions = listOf(RoutineAction.GrantBonusMinutes(20)),
                ),
            ),
        )

        // 22:30 at school on Tuesday -> all 3 routines active
        val nightResult = RoutineEvaluator.evaluate(state, nowHour = 22, nowMinute = 30, dayOfWeek = 2, currentLatLng = 48.1486 to 17.1077)
        assertEquals(3, nightResult.activeRoutines.size)
        assertTrue("com.roblox.client" in nightResult.blockedPackages)
        assertFalse("com.duolingo" in nightResult.blockedPackages)
        assertEquals(20, nightResult.bonusMinutesGranted)
        assertEquals(BrowserFilterMode.BLOCKLIST_PLUS_SERVICES, nightResult.webPolicy.browserMode)

        // 15:00 far away on Sunday -> only quest bonus active
        val weekendResult = RoutineEvaluator.evaluate(state, nowHour = 15, nowMinute = 0, dayOfWeek = 7, currentLatLng = 49.0 to 18.0)
        assertEquals(1, weekendResult.activeRoutines.size)
        assertFalse("com.roblox.client" in weekendResult.blockedPackages)
    }

    @Test
    fun `remaining time tier returns green, gold, and red accurately`() {
        assertEquals(RemainingTimeTier.HEALTHY_GREEN, computeRemainingTimeTier(AppRule("a", "A", dailyCapMinutes = 60, usedMinutesToday = 10)))
        assertEquals(RemainingTimeTier.CAUTION_GOLD, computeRemainingTimeTier(AppRule("b", "B", dailyCapMinutes = 60, usedMinutesToday = 40)))
        assertEquals(RemainingTimeTier.CRITICAL_RED, computeRemainingTimeTier(AppRule("c", "C", dailyCapMinutes = 60, usedMinutesToday = 55)))
        assertEquals(RemainingTimeTier.CRITICAL_RED, computeRemainingTimeTier(AppRule("d", "D", blocked = true, dailyCapMinutes = 60, usedMinutesToday = 0)))
        assertEquals(RemainingTimeTier.HEALTHY_GREEN, computeRemainingTimeTier(AppRule("e", "E", unlimited = true)))
    }

    @Test
    fun `routines, category limits, and web filter survive JSON round-trip`() {
        val state = FamilyState(
            familyId = "fam-rt",
            categoryLimits = AppCategorizer.defaultCategoryLimits(),
            webFilter = WebFilterPolicy(
                enabled = true,
                blockedServices = setOf("tiktok", "gaming_web"),
                blockedDomains = setOf("poki.com"),
            ),
            routines = listOf(
                Routine(
                    id = "r1",
                    name = "Škola",
                    enabled = true,
                    conditions = listOf(RoutineCondition.TimeWindow("08:00", "14:00")),
                    actions = listOf(RoutineAction.AllowOnlyCategories(setOf(AppCategory.EDUCATIONAL)), RoutineAction.EnableSafeWeb),
                ),
            ),
        )
        val restored = AegisLocalStore.fromJsonString(AegisLocalStore.toJsonString(state))
        assertTrue(restored.webFilter.enabled)
        assertEquals(setOf("tiktok", "gaming_web"), restored.webFilter.blockedServices)
        assertEquals(setOf("poki.com"), restored.webFilter.blockedDomains)
        assertEquals(1, restored.routines.size)
        assertEquals(AppCategory.entries.size, restored.categoryLimits.size)
    }
}
