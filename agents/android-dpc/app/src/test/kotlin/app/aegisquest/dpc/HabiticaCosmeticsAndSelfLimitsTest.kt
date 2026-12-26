package app.aegisquest.dpc

import app.aegisquest.dpc.data.AegisLocalStore
import app.aegisquest.dpc.domain.AppCategory
import app.aegisquest.dpc.domain.AppRule
import app.aegisquest.dpc.domain.ChildProfile
import app.aegisquest.dpc.domain.ChildSelfLimitGuard
import app.aegisquest.dpc.domain.CosmeticCatalog
import app.aegisquest.dpc.domain.CreatedByRole
import app.aegisquest.dpc.domain.FamilyState
import app.aegisquest.dpc.domain.HabitGoal
import app.aegisquest.dpc.domain.HabitKind
import app.aegisquest.dpc.domain.HeroAvatarConfig
import app.aegisquest.dpc.domain.HeroClass
import app.aegisquest.dpc.domain.ParentMessage
import app.aegisquest.dpc.domain.RoutineEvaluator
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HabiticaCosmeticsAndSelfLimitsTest {

    @Test
    fun `cosmetic catalog contains 14 items including 2 free starters`() {
        assertEquals(14, CosmeticCatalog.ALL.size)
        val free = CosmeticCatalog.ALL.filter { it.costCoins == 0 }
        assertEquals(2, free.size)
        assertTrue(free.any { it.id == "outfit_explorer" })
        assertTrue(free.any { it.id == "pet_fox" })
    }

    @Test
    fun `strict child self-limit guard never exceeds parent limit or unblocks parent-blocked app`() {
        // Cannot set self-limit on parent-blocked app
        assertNull(ChildSelfLimitGuard.clampChildSelfCap(parentBlocked = true, parentUnlimited = false, parentCapMinutes = 60, requestedChildCap = 30))
        // Cannot exceed parent cap of 45m
        assertEquals(45, ChildSelfLimitGuard.clampChildSelfCap(parentBlocked = false, parentUnlimited = false, parentCapMinutes = 45, requestedChildCap = 90))
        // Allowed to set stricter limit
        assertEquals(20, ChildSelfLimitGuard.clampChildSelfCap(parentBlocked = false, parentUnlimited = false, parentCapMinutes = 45, requestedChildCap = 20))
        // On unlimited app, child may set voluntary cap
        assertEquals(30, ChildSelfLimitGuard.clampChildSelfCap(parentBlocked = false, parentUnlimited = true, parentCapMinutes = 0, requestedChildCap = 30))

        val stricterRule = AppRule("com.roblox.client", "Roblox", dailyCapMinutes = 60, childSelfCapMinutes = 25)
        assertEquals(25, ChildSelfLimitGuard.effectiveCapMinutes(stricterRule))

        val looserRule = AppRule("com.roblox.client", "Roblox", dailyCapMinutes = 30, childSelfCapMinutes = 90)
        assertEquals(30, ChildSelfLimitGuard.effectiveCapMinutes(looserRule))

        val blockedRule = AppRule("com.tiktok.app", "TikTok", blocked = true, dailyCapMinutes = 60, childSelfCapMinutes = 30)
        assertEquals(0, ChildSelfLimitGuard.effectiveCapMinutes(blockedRule))
    }

    @Test
    fun `routine evaluator enforces stricter child self-limit`() {
        val state = FamilyState(
            appRules = listOf(
                AppRule(
                    packageName = "com.roblox.client",
                    label = "Roblox",
                    appCategory = AppCategory.VIDEO_GAMES,
                    dailyCapMinutes = 60,
                    usedMinutesToday = 25,
                    childSelfCapMinutes = 20,
                ),
            ),
        )
        val res = RoutineEvaluator.evaluate(state, nowHour = 14, nowMinute = 0, dayOfWeek = 3)
        assertEquals(20, res.perAppLimitsMinutes["com.roblox.client"])
        assertTrue("com.roblox.client" in res.blockedPackages)
    }

    @Test
    fun `child can delete own habit but cannot delete parent habit`() {
        val childHabit = HabitGoal(id = "h1", title = "Čítať", createdBy = CreatedByRole.CHILD)
        val parentHabit = HabitGoal(id = "h2", title = "Upratať izbu", createdBy = CreatedByRole.PARENT)
        assertTrue(ChildSelfLimitGuard.canChildDeleteHabit(childHabit))
        assertFalse(ChildSelfLimitGuard.canChildDeleteHabit(parentHabit))
    }

    @Test
    fun `avatar, self-limits, habits, and parent messages survive JSON round-trip`() {
        val state = FamilyState(
            familyId = "fam-hab",
            children = listOf(
                ChildProfile(
                    id = "c1",
                    name = "Leo",
                    coins = 100,
                    dailyLimitMinutes = 120,
                    childSelfDailyLimitMinutes = 90,
                    avatar = HeroAvatarConfig(
                        baseClass = HeroClass.MAGE,
                        equippedHat = "hat_wizard",
                        equippedPet = "pet_dragon",
                        ownedCosmeticIds = setOf("outfit_explorer", "pet_fox", "hat_wizard", "pet_dragon"),
                    ),
                ),
            ),
            appRules = listOf(
                AppRule("com.roblox.client", "Roblox", dailyCapMinutes = 60, childSelfCapMinutes = 30),
            ),
            habits = listOf(
                HabitGoal("h1", "c1", "Matematika", kind = HabitKind.GOAL, createdBy = CreatedByRole.PARENT, parentNote = "Po škole", streakDays = 4),
            ),
            parentMessages = listOf(
                ParentMessage("m1", "c1", "Super práca dnes!", createdAtMs = 123456L),
            ),
        )
        val restored = AegisLocalStore.fromJsonString(AegisLocalStore.toJsonString(state))
        val c = restored.children.first()
        assertEquals(HeroClass.MAGE, c.avatar.baseClass)
        assertEquals("hat_wizard", c.avatar.equippedHat)
        assertEquals("pet_dragon", c.avatar.equippedPet)
        assertEquals(90, c.childSelfDailyLimitMinutes)
        assertEquals(30, restored.appRules.first().childSelfCapMinutes)
        assertEquals(1, restored.habits.size)
        assertEquals(CreatedByRole.PARENT, restored.habits.first().createdBy)
        assertEquals("Super práca dnes!", restored.parentMessages.first().text)
    }
}
