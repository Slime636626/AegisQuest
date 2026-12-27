package app.aegisquest.dpc

import app.aegisquest.dpc.crypto.TotpAuthenticator
import app.aegisquest.dpc.data.AegisLocalStore
import app.aegisquest.dpc.domain.AlertSeverity
import app.aegisquest.dpc.domain.DeviceRole
import app.aegisquest.dpc.domain.FamilyAlert
import app.aegisquest.dpc.domain.FamilyState
import app.aegisquest.dpc.guard.ParentNotificationDispatcher
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TimeRequestAndNotificationTest {

    @Test
    fun `FamilyAlert time request fields survive JSON round-trip`() {
        val state = FamilyState(
            familyId = "fam-1",
            alerts = listOf(
                FamilyAlert(
                    id = "req-app",
                    title = "Sofia",
                    message = "Chcem dokončiť úlohu",
                    timestampMs = 1_760_000_000_000L,
                    severity = AlertSeverity.WARNING,
                    resolved = false,
                    kind = "TIME_REQUEST",
                    childId = "c1",
                    targetPackageName = "com.roblox.client",
                    targetAppLabel = "Roblox",
                    requestedMinutes = 30,
                ),
                FamilyAlert(
                    id = "req-daily",
                    title = "Sofia",
                    message = "Prosím +15 min",
                    timestampMs = 1_760_000_001_000L,
                    severity = AlertSeverity.WARNING,
                    resolved = true,
                    kind = "TIME_REQUEST",
                    childId = "c1",
                    targetPackageName = null,
                    targetAppLabel = "Denný limit",
                    requestedMinutes = 15,
                ),
            ),
        )

        val restored = AegisLocalStore.fromJsonString(AegisLocalStore.toJsonString(state))
        assertEquals(2, restored.alerts.size)

        val appReq = restored.alerts[0]
        assertEquals("TIME_REQUEST", appReq.kind)
        assertEquals("c1", appReq.childId)
        assertEquals("com.roblox.client", appReq.targetPackageName)
        assertEquals("Roblox", appReq.targetAppLabel)
        assertEquals(30, appReq.requestedMinutes)
        assertFalse(appReq.resolved)

        val dailyReq = restored.alerts[1]
        assertEquals("TIME_REQUEST", dailyReq.kind)
        assertNull(dailyReq.targetPackageName)
        assertEquals("Denný limit", dailyReq.targetAppLabel)
        assertEquals(15, dailyReq.requestedMinutes)
        assertTrue(dailyReq.resolved)
    }

    @Test
    fun `ParentNotificationDispatcher notifies ONLY on PARENT_ONLY_DEVICE for unresolved TIME_REQUEST`() {
        val alert = FamilyAlert(
            id = "req-1",
            title = "Adam",
            message = "Prosím +15 min",
            kind = "TIME_REQUEST",
            requestedMinutes = 15,
            resolved = false,
        )

        assertTrue(ParentNotificationDispatcher.shouldNotifyParent(DeviceRole.PARENT_ONLY_DEVICE, alert, emptySet()))
        assertFalse(ParentNotificationDispatcher.shouldNotifyParent(DeviceRole.CHILD_DEVICE, alert, emptySet()))
        assertFalse(ParentNotificationDispatcher.shouldNotifyParent(DeviceRole.UNCONFIGURED, alert, emptySet()))
        assertFalse(ParentNotificationDispatcher.shouldNotifyParent(DeviceRole.PARENT_ONLY_DEVICE, alert, setOf("req-1")))
        assertFalse(
            ParentNotificationDispatcher.shouldNotifyParent(
                DeviceRole.PARENT_ONLY_DEVICE,
                alert.copy(resolved = true),
                emptySet(),
            ),
        )
        assertFalse(
            ParentNotificationDispatcher.shouldNotifyParent(
                DeviceRole.PARENT_ONLY_DEVICE,
                alert.copy(kind = "GENERAL"),
                emptySet(),
            ),
        )
    }

    @Test
    fun `TotpAuthenticator secondsRemainingInWindow ticks down every second`() {
        val windowStartMs = 1_760_000_100_000L // multiple of 300_000
        val t0 = TotpAuthenticator.secondsRemainingInWindow(timeMillis = windowStartMs)
        val t1 = TotpAuthenticator.secondsRemainingInWindow(timeMillis = windowStartMs + 1_000L)
        val t5 = TotpAuthenticator.secondsRemainingInWindow(timeMillis = windowStartMs + 5_000L)

        assertEquals(300, t0)
        assertEquals(299, t1)
        assertEquals(295, t5)
    }
}
