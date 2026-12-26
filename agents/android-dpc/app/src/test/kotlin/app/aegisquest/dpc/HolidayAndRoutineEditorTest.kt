package app.aegisquest.dpc

import app.aegisquest.dpc.data.AegisLocalStore
import app.aegisquest.dpc.domain.AppCategory
import app.aegisquest.dpc.domain.AppRule
import app.aegisquest.dpc.domain.FamilyState
import app.aegisquest.dpc.domain.HolidayCalendarService
import app.aegisquest.dpc.domain.HolidayEntry
import app.aegisquest.dpc.domain.HolidayKind
import app.aegisquest.dpc.domain.HolidayMatchRule
import app.aegisquest.dpc.domain.Routine
import app.aegisquest.dpc.domain.RoutineAction
import app.aegisquest.dpc.domain.RoutineCondition
import app.aegisquest.dpc.domain.RoutineEvaluator
import app.aegisquest.dpc.domain.RoutineTemplates
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class HolidayAndRoutineEditorTest {

    @Test
    fun `parses OpenHolidays API JSON accurately`() {
        val raw = """
            [
              {"id":"1","startDate":"2026-09-15","endDate":"2026-09-15","name":[{"language":"EN","text":"Day of Our Lady"}]},
              {"id":"2","startDate":"2026-07-01","endDate":"2026-08-31","name":[{"language":"EN","text":"Summer Break"}]}
            ]
        """.trimIndent()
        val parsed = HolidayCalendarService.parseOpenHolidaysJson(raw, HolidayKind.SCHOOL_HOLIDAY, "SK")
        assertEquals(2, parsed.size)
        assertEquals("2026-09-15", parsed[0].startDate)
        assertEquals("Day of Our Lady", parsed[0].name)
        assertEquals("2026-08-31", parsed[1].endDate)
    }

    @Test
    fun `parses Nager Date API JSON accurately`() {
        val raw = """
            [
              {"date":"2026-01-01","localName":"Deň vzniku SR","name":"Day of Establishment"},
              {"date":"2026-11-17","localName":"Deň boja za slobodu","name":"Freedom Day"}
            ]
        """.trimIndent()
        val parsed = HolidayCalendarService.parseNagerDateJson(raw, "SK")
        assertEquals(2, parsed.size)
        assertEquals("Deň vzniku SR", parsed[0].name)
        assertEquals(HolidayKind.PUBLIC_HOLIDAY, parsed[0].kind)
    }

    @Test
    fun `family vacation matches school holiday kind`() {
        val vac = HolidayEntry("v1", "Dovolenka", "2026-05-10", "2026-05-15", HolidayKind.FAMILY_VACATION, "SK")
        assertTrue(HolidayCalendarService.isDateInHolidayKind("2026-05-12", listOf(vac), HolidayKind.SCHOOL_HOLIDAY))
        assertFalse(HolidayCalendarService.isDateInHolidayKind("2026-05-12", listOf(vac), HolidayKind.PUBLIC_HOLIDAY))
    }

    @Test
    fun `school routine skips on public and school holidays`() {
        val holidays = listOf(
            HolidayEntry("h1", "Vianoce", "2026-12-25", "2026-12-25", HolidayKind.PUBLIC_HOLIDAY, "SK"),
            HolidayEntry("h2", "Letné prázdniny", "2026-07-01", "2026-08-31", HolidayKind.SCHOOL_HOLIDAY, "SK"),
        )
        val school = RoutineTemplates.all().first { it.id == "tpl-school" }
        val state = FamilyState(
            familyId = "fam",
            holidays = holidays,
            routines = listOf(school),
        )
        // Normal Wednesday 09:00 -> active
        assertTrue(RoutineEvaluator.isRoutineActive(school, state, 9, 0, dayOfWeek = 3, todayIsoDate = "2026-03-18"))
        // Public holiday 09:00 -> skipped
        assertFalse(RoutineEvaluator.isRoutineActive(school, state, 9, 0, dayOfWeek = 5, todayIsoDate = "2026-12-25"))
        // Summer break 09:00 -> skipped
        assertFalse(RoutineEvaluator.isRoutineActive(school, state, 9, 0, dayOfWeek = 3, todayIsoDate = "2026-07-15"))
    }

    @Test
    fun `exact weekday toggles match only selected days`() {
        val routine = Routine(
            id = "r-mwf",
            name = "Tréning",
            enabled = true,
            conditions = listOf(RoutineCondition.DaysOfWeek(setOf(1, 3, 5))),
            actions = listOf(RoutineAction.BlockPackages(setOf("com.roblox.client"))),
        )
        val state = FamilyState(routines = listOf(routine), appRules = listOf(AppRule("com.roblox.client", "Roblox")))
        assertTrue(RoutineEvaluator.isRoutineActive(routine, state, 16, 0, dayOfWeek = 1))
        assertFalse(RoutineEvaluator.isRoutineActive(routine, state, 16, 0, dayOfWeek = 2))
        assertTrue(RoutineEvaluator.isRoutineActive(routine, state, 16, 0, dayOfWeek = 3))
        val res = RoutineEvaluator.evaluate(state, 16, 0, dayOfWeek = 5)
        assertTrue("com.roblox.client" in res.blockedPackages)
    }

    @Test
    fun `calendar rules, holidays, and deep routine actions survive JSON round-trip`() {
        val state = FamilyState(
            familyId = "fam-cal",
            countryCode = "CZ",
            holidays = listOf(
                HolidayEntry("cz1", "Prázdniny", "2026-07-01", "2026-08-31", HolidayKind.SCHOOL_HOLIDAY, "CZ"),
            ),
            routines = listOf(
                Routine(
                    id = "r-edit",
                    name = "Moja rutina",
                    conditions = listOf(
                        RoutineCondition.DaysOfWeek(setOf(1, 3, 5)),
                        RoutineCondition.CalendarDayRule(HolidayMatchRule.SKIP_ON, HolidayMatchRule.ONLY_ON),
                    ),
                    actions = listOf(
                        RoutineAction.BlockPackages(setOf("com.example.a")),
                        RoutineAction.BlockWebServices(setOf("tiktok")),
                        RoutineAction.GrantBonusCoins(25),
                    ),
                ),
            ),
        )
        val restored = AegisLocalStore.fromJsonString(AegisLocalStore.toJsonString(state))
        assertEquals("CZ", restored.countryCode)
        assertEquals(1, restored.holidays.size)
        assertEquals(1, restored.routines.size)
        val r = restored.routines.first()
        assertTrue(r.conditions.any { it is RoutineCondition.CalendarDayRule })
        assertTrue(r.actions.any { it is RoutineAction.BlockPackages })
        assertTrue(r.actions.any { it is RoutineAction.BlockWebServices })
        assertTrue(r.actions.any { it is RoutineAction.GrantBonusCoins })
    }
}
