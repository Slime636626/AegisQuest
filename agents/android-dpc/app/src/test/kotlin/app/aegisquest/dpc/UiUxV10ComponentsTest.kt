package app.aegisquest.dpc

import app.aegisquest.dpc.domain.AppCategory
import app.aegisquest.dpc.domain.AppRule
import app.aegisquest.dpc.domain.Routine
import app.aegisquest.dpc.domain.RoutineCondition
import app.aegisquest.dpc.ui.components.computeRingSweepAngle
import app.aegisquest.dpc.ui.components.computeRoutineTimelineSegments
import app.aegisquest.dpc.ui.components.filterAppRules
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class UiUxV10ComponentsTest {

    @Test
    fun `computeRingSweepAngle maps remaining time safely to 0-360 degrees`() {
        assertEquals(180f, computeRingSweepAngle(remainingMinutes = 60, limitMinutes = 120), 0.01f)
        assertEquals(360f, computeRingSweepAngle(remainingMinutes = 200, limitMinutes = 120), 0.01f)
        assertEquals(0f, computeRingSweepAngle(remainingMinutes = -10, limitMinutes = 120), 0.01f)
        assertEquals(0f, computeRingSweepAngle(remainingMinutes = 0, limitMinutes = 0), 0.01f)
    }

    @Test
    fun `computeRoutineTimelineSegments handles daytime and overnight windows`() {
        val routines = listOf(
            Routine(
                id = "r1",
                name = "Škola",
                enabled = true,
                conditions = listOf(RoutineCondition.TimeWindow("08:00", "14:00")),
            ),
            Routine(
                id = "r2",
                name = "Spánok",
                enabled = true,
                conditions = listOf(RoutineCondition.TimeWindow("21:00", "07:00")),
            ),
        )
        val segments = computeRoutineTimelineSegments(routines)
        assertEquals(3, segments.size)
        assertEquals("r1", segments[0].routineId)
        assertEquals(8f / 24f, segments[0].startFraction, 0.001f)
        assertEquals(14f / 24f, segments[0].endFraction, 0.001f)
        // Overnight split: 21:00–24:00 and 00:00–07:00
        assertEquals(21f / 24f, segments[1].startFraction, 0.001f)
        assertEquals(1f, segments[1].endFraction, 0.001f)
        assertEquals(0f, segments[2].startFraction, 0.001f)
        assertEquals(7f / 24f, segments[2].endFraction, 0.001f)
    }

    @Test
    fun `filterAppRules filters by query and category pills`() {
        val rules = listOf(
            AppRule("com.roblox.client", "Roblox", category = "Hry", appCategory = AppCategory.VIDEO_GAMES, blocked = false),
            AppRule("com.tiktok.app", "TikTok", category = "Sociálne", appCategory = AppCategory.SOCIAL, blocked = true),
            AppRule("org.duolingo", "Duolingo", category = "Edukatívne", appCategory = AppCategory.EDUCATIONAL, blocked = false),
        )
        assertEquals(3, filterAppRules(rules, "", "Všetky").size)
        assertEquals(listOf("TikTok"), filterAppRules(rules, "", "Zablokované").map { it.label })
        assertEquals(listOf("Roblox"), filterAppRules(rules, "rob", "Hry").map { it.label })
        assertEquals(listOf("Duolingo"), filterAppRules(rules, "", "Vzdelávanie").map { it.label })
        assertTrue(filterAppRules(rules, "nonexistent", "Všetky").isEmpty())
    }
}
