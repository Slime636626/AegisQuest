package app.aegisquest.dpc

import app.aegisquest.dpc.crypto.TotpAuthenticator
import app.aegisquest.dpc.data.AegisLocalStore
import app.aegisquest.dpc.domain.AppMode
import app.aegisquest.dpc.domain.ChildProfile
import app.aegisquest.dpc.domain.DeviceRole
import app.aegisquest.dpc.domain.FamilyState
import app.aegisquest.dpc.domain.ParentAuditEntry
import app.aegisquest.dpc.guard.ScreenTimeMeterEngine
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TotpDualCurrencyAndAuditTest {

    @Test
    fun `5-minute RFC 6238 TOTP verifies current and adjacent window and rejects expired code`() {
        val secret = TotpAuthenticator.generateSecretBase32()
        assertTrue(secret.length >= 32)

        val baseMs = 1_760_000_000_000L
        val currentCode = TotpAuthenticator.generateCode(secret, timeMillis = baseMs)
        assertEquals(6, currentCode.length)
        assertTrue(currentCode.all(Char::isDigit))

        // Valid now
        assertTrue(TotpAuthenticator.verifyCode(secret, currentCode, timeMillis = baseMs))
        // Valid in adjacent +1 window (+5 min)
        assertTrue(TotpAuthenticator.verifyCode(secret, currentCode, timeMillis = baseMs + 300_000L, window = 1))
        // Invalid after 2 windows (+10 min)
        assertFalse(TotpAuthenticator.verifyCode(secret, currentCode, timeMillis = baseMs + 600_000L, window = 1))
        // Wrong code rejected
        assertFalse(TotpAuthenticator.verifyCode(secret, "000001", timeMillis = baseMs).takeIf { currentCode != "000001" } ?: false)

        val uri = TotpAuthenticator.buildOtpAuthUri(secret, "rodic@example.com")
        assertTrue(uri.startsWith("otpauth://totp/AegisQuest:"))
        assertTrue(uri.contains("period=300"))
        assertTrue(uri.contains("digits=6"))
    }

    @Test
    fun `PARENT_ONLY_DEVICE completely disables ScreenTimeMeterEngine`() {
        val meter = ScreenTimeMeterEngine(initialDateIso = "2026-12-27")
        meter.deviceRole = DeviceRole.PARENT_ONLY_DEVICE
        meter.activeAppMode = AppMode.CHILD_LAUNCHER
        meter.onForegroundPackageChanged("com.roblox.client")

        assertFalse(meter.tick(deltaSeconds = 60, screenInteractiveAndUnlocked = true, selfPackage = "app.aegisquest.dpc", todayIso = "2026-12-27"))
        assertEquals(0L, meter.dailyUsedSeconds)
        assertEquals(0L, meter.appSeconds("com.roblox.client"))
    }

    @Test
    fun `dual currencies, co-parents, totpSecret, and auditLog survive JSON round-trip`() {
        val secret = TotpAuthenticator.generateSecretBase32()
        val state = FamilyState(
            familyId = "fam-fb",
            familyName = "Naša rodina",
            parentEmail = "mama@example.com",
            coParentEmails = listOf("tata@example.com"),
            totpSecret = secret,
            children = listOf(
                ChildProfile(id = "c1", name = "Sofia", coins = 25, cosmeticGems = 90),
            ),
            auditLog = listOf(
                ParentAuditEntry(
                    id = "a1",
                    actorEmail = "tata@example.com",
                    childId = "c1",
                    childName = "Sofia",
                    actionType = "GRANT_COINS",
                    summarySk = "Pridaných +25 mincí",
                    authMethod = "GOOGLE",
                    timestampMs = 1_760_000_000_000L,
                ),
            ),
        )

        val restored = AegisLocalStore.fromJsonString(AegisLocalStore.toJsonString(state))
        assertEquals(secret, restored.totpSecret)
        assertEquals(listOf("tata@example.com"), restored.coParentEmails)
        assertEquals(25, restored.children.first().coins)
        assertEquals(90, restored.children.first().cosmeticGems)
        assertEquals(1, restored.auditLog.size)
        assertEquals("tata@example.com", restored.auditLog.first().actorEmail)
        assertEquals("GOOGLE", restored.auditLog.first().authMethod)
    }
}
