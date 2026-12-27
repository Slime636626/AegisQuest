package app.aegisquest.dpc

import app.aegisquest.dpc.crypto.DeveloperModeGate
import app.aegisquest.dpc.crypto.TapUnlockDetector
import app.aegisquest.dpc.crypto.UnlockAttemptGuard
import app.aegisquest.dpc.crypto.UnlockResult
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DeveloperModeGateTest {

    private val syntheticPasskey = "synthetic-test-key"
    private val syntheticHash = DeveloperModeGate.hashPasskey(syntheticPasskey)

    @Test
    fun `TapUnlockDetector requires 7 taps within 5 seconds`() {
        val detector = TapUnlockDetector(requiredTaps = 7, windowMs = 5_000L)
        val t0 = 1_000_000L
        for (i in 0 until 6) {
            assertFalse("Tap ${i + 1} should not unlock", detector.registerTap(t0 + i * 500L))
        }
        assertTrue("Tap 7 within 5s should unlock", detector.registerTap(t0 + 3_000L))
        // Resets after triggering
        assertFalse(detector.registerTap(t0 + 3_100L))
    }

    @Test
    fun `TapUnlockDetector resets when window exceeds 5 seconds`() {
        val detector = TapUnlockDetector(requiredTaps = 7, windowMs = 5_000L)
        val t0 = 2_000_000L
        for (i in 0 until 6) {
            assertFalse(detector.registerTap(t0 + i * 200L))
        }
        // Jump past 5s window
        assertFalse(detector.registerTap(t0 + 6_000L))
        for (i in 1 until 6) {
            assertFalse(detector.registerTap(t0 + 6_000L + i * 200L))
        }
        assertTrue(detector.registerTap(t0 + 7_200L))
    }

    @Test
    fun `hashPasskey uses salt and constantTimeEquals matches case-insensitively`() {
        assertEquals(64, syntheticHash.length)
        assertEquals(syntheticHash, DeveloperModeGate.hashPasskey("  $syntheticPasskey  "))
        assertTrue(DeveloperModeGate.constantTimeEquals(syntheticHash, syntheticHash.uppercase()))
        assertFalse(DeveloperModeGate.constantTimeEquals(syntheticHash, "0".repeat(64)))
    }

    @Test
    fun `UnlockAttemptGuard unlocks with valid key and locks out for 60s after 5 failures`() {
        val guard = UnlockAttemptGuard(maxAttempts = 5, lockoutMs = 60_000L)
        val t0 = 5_000_000L

        assertEquals(UnlockResult.Invalid(4), guard.verify("wrong-1", syntheticHash, t0))
        assertEquals(UnlockResult.Invalid(3), guard.verify("wrong-2", syntheticHash, t0 + 1_000L))
        assertEquals(UnlockResult.Invalid(2), guard.verify("wrong-3", syntheticHash, t0 + 2_000L))
        assertEquals(UnlockResult.Invalid(1), guard.verify("wrong-4", syntheticHash, t0 + 3_000L))

        val fifth = guard.verify("wrong-5", syntheticHash, t0 + 4_000L)
        assertTrue(fifth is UnlockResult.LockedOut)
        assertEquals(60L, (fifth as UnlockResult.LockedOut).remainingSeconds)

        // Even the correct passkey is rejected during lockout
        val duringLockout = guard.verify(syntheticPasskey, syntheticHash, t0 + 34_000L)
        assertTrue(duringLockout is UnlockResult.LockedOut)
        assertEquals(30L, (duringLockout as UnlockResult.LockedOut).remainingSeconds)

        // After 60s lockout expires, valid passkey succeeds
        val afterExpiry = guard.verify(syntheticPasskey, syntheticHash, t0 + 65_000L)
        assertEquals(UnlockResult.Unlocked, afterExpiry)
    }
}
