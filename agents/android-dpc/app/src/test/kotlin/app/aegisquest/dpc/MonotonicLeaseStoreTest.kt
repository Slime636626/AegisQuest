package app.aegisquest.dpc

import app.aegisquest.dpc.crypto.Es256Verifier
import app.aegisquest.dpc.engine.ClockSource
import app.aegisquest.dpc.engine.LedgerPersistence
import app.aegisquest.dpc.engine.LimitingFactor
import app.aegisquest.dpc.engine.MonotonicLeaseStore
import app.aegisquest.dpc.engine.PolicyBudgetSnapshot
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.security.KeyPairGenerator
import java.security.Signature
import java.security.spec.ECGenParameterSpec

class MonotonicLeaseStoreTest {

    private class FakeClock(
        var monoMs: Long = 10_000L,
        var wallMs: Long = 1_797_955_200_000L,
        var currentBootId: String = "boot-1",
    ) : ClockSource {
        override fun elapsedRealtimeMs(): Long = monoMs
        override fun wallClockMs(): Long = wallMs
        override fun bootId(): String = currentBootId
    }

    private class InMemoryPersistence(var data: String? = null) : LedgerPersistence {
        override fun load(): String? = data
        override fun save(serializedJson: String) {
            data = serializedJson
        }
    }

    @Test
    fun `evaluateBudget matches golden budget-vectors`() {
        // device-cap-limits-android
        val androidCase = MonotonicLeaseStore.evaluateBudget(
            consumesPool = true,
            globalSharedPoolSec = 10800,
            globalSharedUsedSec = 3000,
            categorySharedPoolSec = 5400,
            categorySharedUsedSec = 3000,
            deviceDailyCapSec = 3600,
            deviceDailyUsedSec = 3000,
            appDailyCapSec = 5400,
            appDailyUsedSec = 3000,
        )
        assertFalse(androidCase.exempt)
        assertTrue(androidCase.allowed)
        assertEquals(600L, androidCase.effectiveRemainingSec)
        assertEquals(LimitingFactor.DEVICE_CAP, androidCase.limitingFactor)

        // category-pool-limits-windows
        val categoryCase = MonotonicLeaseStore.evaluateBudget(
            consumesPool = true,
            globalSharedPoolSec = 10800,
            globalSharedUsedSec = 3000,
            categorySharedPoolSec = 5400,
            categorySharedUsedSec = 3000,
            deviceDailyCapSec = 7200,
            deviceDailyUsedSec = 0,
            appDailyCapSec = 5400,
            appDailyUsedSec = 3000,
        )
        assertFalse(categoryCase.exempt)
        assertTrue(categoryCase.allowed)
        assertEquals(2400L, categoryCase.effectiveRemainingSec)
        assertEquals(LimitingFactor.CATEGORY_POOL, categoryCase.limitingFactor)

        // education-app-exempt-at-zero
        val eduCase = MonotonicLeaseStore.evaluateBudget(
            consumesPool = false,
            globalSharedPoolSec = 5400,
            globalSharedUsedSec = 5400,
            categorySharedPoolSec = 3600,
            categorySharedUsedSec = 3600,
            deviceDailyCapSec = 3600,
            deviceDailyUsedSec = 3600,
            appDailyCapSec = null,
            appDailyUsedSec = 1500,
        )
        assertTrue(eduCase.exempt)
        assertTrue(eduCase.allowed)
        assertEquals(LimitingFactor.EXEMPT, eduCase.limitingFactor)
    }

    @Test
    fun `offline metering survives reboot without resetting limit and without false lockout`() {
        val persistence = InMemoryPersistence()
        val clockBefore = FakeClock(monoMs = 100_000L, wallMs = 1_797_955_200_000L, currentBootId = "boot-A")
        val storeBefore = MonotonicLeaseStore(clockBefore, persistence)

        storeBefore.applySnapshot(
            PolicyBudgetSnapshot(
                childId = "child-alex",
                deviceId = "dev-android-1",
                policyVersion = 3,
                issuedAtServerMs = 1_797_955_200_000L,
                globalSharedPoolSec = 3600,
                globalSharedUsedSec = 0,
                categorySharedPoolSec = 3600,
                categorySharedUsedSec = 0,
                deviceDailyCapSec = 1800,
                deviceDailyUsedSec = 0,
                appDailyCapSec = 1800,
                appDailyUsedSec = 0,
            ),
        )

        // Consume 600s offline
        clockBefore.monoMs += 600_000L
        clockBefore.wallMs += 600_000L
        val beforeDecision = storeBefore.recordUsage(600, "entertainment", "com.roblox.client", consumesPool = true)
        assertEquals(1200L, beforeDecision.effectiveRemainingSec)
        assertTrue(beforeDecision.allowed)

        // Simulate reboot: elapsedRealtime resets to 5000ms and bootId changes to boot-B
        val clockAfter = FakeClock(monoMs = 5_000L, wallMs = 1_797_955_900_000L, currentBootId = "boot-B")
        val storeAfter = MonotonicLeaseStore(clockAfter, persistence)

        // No false lockout, no clock-drift tamper, and usage NOT reset
        assertTrue(storeAfter.checkClockDrift())
        assertTrue(storeAfter.currentState().tamperEvents.isEmpty())
        val afterDecision = storeAfter.evaluateCurrentBudget(consumesPool = true)
        assertTrue(afterDecision.allowed)
        assertEquals(1200L, afterDecision.effectiveRemainingSec)
        assertEquals(600L, storeAfter.currentState().deviceDailyUsedSec)

        // Consume remaining 1200s -> allowed becomes false
        clockAfter.monoMs += 1_200_000L
        clockAfter.wallMs += 1_200_000L
        val exhausted = storeAfter.recordUsage(1200, "entertainment", "com.roblox.client", consumesPool = true)
        assertFalse(exhausted.allowed)
        assertEquals(0L, exhausted.effectiveRemainingSec)

        // Verify reconnect sync payload has both deltas
        val syncPayload = storeAfter.buildReconnectSyncPayload(batteryPct = 82.0)
        assertEquals("dev-android-1", syncPayload.getString("deviceId"))
        assertEquals("boot-B", syncPayload.getString("bootId"))
        assertEquals(2, syncPayload.getJSONArray("usageDeltas").length())
    }

    @Test
    fun `clock drift exceeding 60 seconds triggers tamper event`() {
        val clock = FakeClock(monoMs = 10_000L, wallMs = 1_797_955_200_000L, currentBootId = "boot-1")
        val store = MonotonicLeaseStore(clock, InMemoryPersistence())
        store.applySnapshot(
            PolicyBudgetSnapshot(
                childId = "child-alex",
                deviceId = "dev-android-1",
                policyVersion = 1,
                issuedAtServerMs = 1_797_955_200_000L,
                globalSharedPoolSec = 3600,
                globalSharedUsedSec = 0,
                categorySharedPoolSec = 3600,
                categorySharedUsedSec = 0,
                deviceDailyCapSec = 3600,
                deviceDailyUsedSec = 0,
                appDailyCapSec = null,
                appDailyUsedSec = 0,
            ),
        )

        // Advance wall clock by 5 minutes without advancing monotonic clock
        clock.wallMs += 300_000L
        assertFalse(store.checkClockDrift())
        assertTrue(store.currentState().tamperEvents.any { it.startsWith("CLOCK_DRIFT_TAMPER") })
    }

    @Test
    fun `break-glass challenge response unenroll verifies ES256 and clears enrolled state`() {
        val kp = KeyPairGenerator.getInstance("EC").apply {
            initialize(ECGenParameterSpec("secp256r1"))
        }.generateKeyPair()

        val clock = FakeClock()
        val store = MonotonicLeaseStore(clock, InMemoryPersistence())
        store.applySnapshot(
            PolicyBudgetSnapshot(
                childId = "child-alex",
                deviceId = "dev-android-1",
                policyVersion = 1,
                issuedAtServerMs = clock.wallMs,
                globalSharedPoolSec = 3600,
                globalSharedUsedSec = 0,
                categorySharedPoolSec = 3600,
                categorySharedUsedSec = 0,
                deviceDailyCapSec = 3600,
                deviceDailyUsedSec = 0,
                appDailyCapSec = null,
                appDailyUsedSec = 0,
            ),
        )
        assertTrue(store.currentState().enrolled)

        val nonce = store.issueBreakGlassNonce()
        val msg = Es256Verifier.buildBreakGlassMessage("dev-android-1", nonce)
        val sigB64 = Es256Verifier.encodeBase64Url(
            Signature.getInstance("SHA256withECDSA").apply {
                initSign(kp.private)
                update(msg.toByteArray(Charsets.UTF_8))
            }.sign(),
        )

        assertTrue(store.verifyAndConsumeBreakGlass("dev-android-1", nonce, sigB64, kp.public))
        assertFalse(store.currentState().enrolled)
        // Replay of same nonce must fail
        assertFalse(store.verifyAndConsumeBreakGlass("dev-android-1", nonce, sigB64, kp.public))
    }
}
