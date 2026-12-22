package app.aegisquest.dpc.engine

import android.content.Context
import android.os.SystemClock
import app.aegisquest.dpc.crypto.Es256Verifier
import org.json.JSONArray
import org.json.JSONObject
import java.security.PublicKey
import java.security.SecureRandom
import java.time.Instant
import java.util.UUID
import kotlin.math.abs

/**
 * Abstracted clock so JVM unit tests can deterministically simulate time progression,
 * wall-clock tampering, and device reboots.
 */
interface ClockSource {
    /** Monotonic time since boot (maps to SystemClock.elapsedRealtime() on Android). */
    fun elapsedRealtimeMs(): Long

    /** Current wall-clock epoch time in ms (System.currentTimeMillis()). */
    fun wallClockMs(): Long

    /** Identifier representing the current boot session. */
    fun bootId(): String
}

class AndroidSystemClockSource(
    private val currentBootId: String = UUID.randomUUID().toString(),
) : ClockSource {
    override fun elapsedRealtimeMs(): Long = SystemClock.elapsedRealtime()
    override fun wallClockMs(): Long = System.currentTimeMillis()
    override fun bootId(): String = currentBootId
}

/**
 * Persistence backend for the sealed monotonic ledger so it survives process restarts
 * and full device reboots WITHOUT resetting limits or causing false lockouts.
 */
interface LedgerPersistence {
    fun load(): String?
    fun save(serializedJson: String)
}

class SharedPrefsLedgerPersistence(context: Context) : LedgerPersistence {
    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    override fun load(): String? = prefs.getString(KEY_LEDGER, null)

    override fun save(serializedJson: String) {
        // commit() guarantees synchronous flush to disk before reboot/power-loss
        prefs.edit().putString(KEY_LEDGER, serializedJson).commit()
    }

    companion object {
        private const val PREFS_NAME = "aegisquest_monotonic_ledger"
        private const val KEY_LEDGER = "sealed_ledger_v1"
    }
}

data class UsageDelta(
    val seq: Long,
    val deltaSec: Long,
    val category: String,
    val appId: String,
    val consumesPool: Boolean,
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("seq", seq)
        put("deltaSec", deltaSec)
        put("category", category)
        put("appId", appId)
        put("consumesPool", consumesPool)
    }

    companion object {
        fun fromJson(obj: JSONObject): UsageDelta = UsageDelta(
            seq = obj.getLong("seq"),
            deltaSec = obj.getLong("deltaSec"),
            category = obj.getString("category"),
            appId = obj.getString("appId"),
            consumesPool = obj.getBoolean("consumesPool"),
        )
    }
}

data class PolicyBudgetSnapshot(
    val childId: String,
    val deviceId: String,
    val policyVersion: Long,
    val issuedAtServerMs: Long,
    val globalSharedPoolSec: Long,
    val globalSharedUsedSec: Long,
    val categorySharedPoolSec: Long,
    val categorySharedUsedSec: Long,
    val deviceDailyCapSec: Long,
    val deviceDailyUsedSec: Long,
    val appDailyCapSec: Long?,
    val appDailyUsedSec: Long,
    val activeOverrides: Set<String> = emptySet(),
)

enum class LimitingFactor {
    EXEMPT,
    GLOBAL_POOL,
    CATEGORY_POOL,
    DEVICE_CAP,
    APP_CAP,
}

data class BudgetDecision(
    val exempt: Boolean,
    val allowed: Boolean,
    val effectiveRemainingSec: Long,
    val limitingFactor: LimitingFactor,
)

data class SealedLedgerState(
    val deviceId: String = "",
    val childId: String = "",
    val policyVersion: Long = 0L,
    val lastServerMs: Long = 0L,
    val lastWallClockMs: Long = 0L,
    val lastBootId: String = "",
    val lastMonotonicMs: Long = 0L,
    val globalSharedPoolSec: Long = 0L,
    val globalSharedUsedSec: Long = 0L,
    val categorySharedPoolSec: Long = 0L,
    val categorySharedUsedSec: Long = 0L,
    val deviceDailyCapSec: Long = 0L,
    val deviceDailyUsedSec: Long = 0L,
    val appDailyCapSec: Long? = null,
    val appDailyUsedSec: Long = 0L,
    val offlineAccumulatedSec: Long = 0L,
    val nextDeltaSeq: Long = 1L,
    val pendingDeltas: List<UsageDelta> = emptyList(),
    val tamperEvents: List<String> = emptyList(),
    val enrolled: Boolean = false,
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("deviceId", deviceId)
        put("childId", childId)
        put("policyVersion", policyVersion)
        put("lastServerMs", lastServerMs)
        put("lastWallClockMs", lastWallClockMs)
        put("lastBootId", lastBootId)
        put("lastMonotonicMs", lastMonotonicMs)
        put("globalSharedPoolSec", globalSharedPoolSec)
        put("globalSharedUsedSec", globalSharedUsedSec)
        put("categorySharedPoolSec", categorySharedPoolSec)
        put("categorySharedUsedSec", categorySharedUsedSec)
        put("deviceDailyCapSec", deviceDailyCapSec)
        put("deviceDailyUsedSec", deviceDailyUsedSec)
        if (appDailyCapSec != null) put("appDailyCapSec", appDailyCapSec) else put("appDailyCapSec", JSONObject.NULL)
        put("appDailyUsedSec", appDailyUsedSec)
        put("offlineAccumulatedSec", offlineAccumulatedSec)
        put("nextDeltaSeq", nextDeltaSeq)
        put("pendingDeltas", JSONArray().apply { pendingDeltas.forEach { put(it.toJson()) } })
        put("tamperEvents", JSONArray().apply { tamperEvents.forEach { put(it) } })
        put("enrolled", enrolled)
    }

    companion object {
        fun fromJson(obj: JSONObject): SealedLedgerState {
            val deltasArr = obj.optJSONArray("pendingDeltas") ?: JSONArray()
            val deltas = (0 until deltasArr.length()).map { UsageDelta.fromJson(deltasArr.getJSONObject(it)) }
            val tamperArr = obj.optJSONArray("tamperEvents") ?: JSONArray()
            val tampers = (0 until tamperArr.length()).map { tamperArr.getString(it) }
            val appCap = if (obj.isNull("appDailyCapSec")) null else obj.getLong("appDailyCapSec")
            return SealedLedgerState(
                deviceId = obj.optString("deviceId", ""),
                childId = obj.optString("childId", ""),
                policyVersion = obj.optLong("policyVersion", 0L),
                lastServerMs = obj.optLong("lastServerMs", 0L),
                lastWallClockMs = obj.optLong("lastWallClockMs", 0L),
                lastBootId = obj.optString("lastBootId", ""),
                lastMonotonicMs = obj.optLong("lastMonotonicMs", 0L),
                globalSharedPoolSec = obj.optLong("globalSharedPoolSec", 0L),
                globalSharedUsedSec = obj.optLong("globalSharedUsedSec", 0L),
                categorySharedPoolSec = obj.optLong("categorySharedPoolSec", 0L),
                categorySharedUsedSec = obj.optLong("categorySharedUsedSec", 0L),
                deviceDailyCapSec = obj.optLong("deviceDailyCapSec", 0L),
                deviceDailyUsedSec = obj.optLong("deviceDailyUsedSec", 0L),
                appDailyCapSec = appCap,
                appDailyUsedSec = obj.optLong("appDailyUsedSec", 0L),
                offlineAccumulatedSec = obj.optLong("offlineAccumulatedSec", 0L),
                nextDeltaSeq = obj.optLong("nextDeltaSeq", 1L),
                pendingDeltas = deltas,
                tamperEvents = tampers,
                enrolled = obj.optBoolean("enrolled", false),
            )
        }
    }
}

/**
 * Offline-resilient monotonic lease and usage ledger.
 *
 * Guarantees:
 * 1. Tracks active usage using SystemClock.elapsedRealtime() (never wall clock).
 * 2. Detects wall-clock tampering exceeding ±60 seconds from expected server-aligned time.
 * 3. Persists accumulated offline usage across device reboots WITHOUT resetting limits
 *    and WITHOUT triggering a false lockout when bootId changes or elapsedRealtime resets.
 * 4. Produces schema-valid heartbeat/sync payloads for backend reconciliation on reconnect.
 * 5. Enforces ES256 Challenge-Response Break-Glass unenrollment (deviceId||nonce||UNENROLL).
 */
class MonotonicLeaseStore(
    private val clock: ClockSource,
    private val persistence: LedgerPersistence,
    private val maxClockDriftMs: Long = DEFAULT_MAX_CLOCK_DRIFT_MS,
) {
    private var state: SealedLedgerState = loadOrInitState()

    @Volatile
    private var activeBreakGlassNonce: String? = null

    private fun loadOrInitState(): SealedLedgerState {
        val raw = persistence.load()
        if (raw.isNullOrBlank()) {
            return SealedLedgerState(
                lastBootId = clock.bootId(),
                lastMonotonicMs = clock.elapsedRealtimeMs(),
                lastWallClockMs = clock.wallClockMs(),
            )
        }
        val restored = SealedLedgerState.fromJson(JSONObject(raw))
        // Handle reboot cleanly: keep all accumulated usage intact, only re-anchor monotonic baseline
        return if (restored.lastBootId != clock.bootId()) {
            restored.copy(
                lastBootId = clock.bootId(),
                lastMonotonicMs = clock.elapsedRealtimeMs(),
                lastWallClockMs = clock.wallClockMs(),
            ).also { persist(it) }
        } else {
            restored
        }
    }

    private fun persist(next: SealedLedgerState) {
        state = next
        persistence.save(next.toJson().toString())
    }

    fun currentState(): SealedLedgerState = state

    /**
     * Installs an ES256-verified PolicyBudgetSnapshot and re-anchors monotonic + server clocks.
     */
    fun applySignedSnapshot(
        payloadJson: String,
        signatureB64Url: String,
        publicKey: PublicKey,
    ): Boolean {
        if (!Es256Verifier.verifyCanonicalJson(payloadJson, signatureB64Url, publicKey)) {
            recordTamperEvent("INVALID_SNAPSHOT_SIGNATURE")
            return false
        }
        val obj = JSONObject(payloadJson)
        val snapshot = PolicyBudgetSnapshot(
            childId = obj.getString("childId"),
            deviceId = obj.getString("deviceId"),
            policyVersion = obj.optLong("policyVersion", 1L),
            issuedAtServerMs = obj.getLong("issuedAtServerMs"),
            globalSharedPoolSec = obj.getLong("globalSharedPoolSec"),
            globalSharedUsedSec = obj.getLong("globalSharedUsedSec"),
            categorySharedPoolSec = obj.getLong("categorySharedPoolSec"),
            categorySharedUsedSec = obj.getLong("categorySharedUsedSec"),
            deviceDailyCapSec = obj.getLong("deviceDailyCapSec"),
            deviceDailyUsedSec = obj.getLong("deviceDailyUsedSec"),
            appDailyCapSec = if (obj.isNull("appDailyCapSec")) null else obj.getLong("appDailyCapSec"),
            appDailyUsedSec = obj.getLong("appDailyUsedSec"),
        )
        applySnapshot(snapshot)
        return true
    }

    fun applySnapshot(snapshot: PolicyBudgetSnapshot) {
        val nowMono = clock.elapsedRealtimeMs()
        val nowWall = clock.wallClockMs()
        val next = state.copy(
            deviceId = snapshot.deviceId,
            childId = snapshot.childId,
            policyVersion = snapshot.policyVersion,
            lastServerMs = snapshot.issuedAtServerMs,
            lastWallClockMs = nowWall,
            lastBootId = clock.bootId(),
            lastMonotonicMs = nowMono,
            globalSharedPoolSec = snapshot.globalSharedPoolSec,
            globalSharedUsedSec = snapshot.globalSharedUsedSec,
            categorySharedPoolSec = snapshot.categorySharedPoolSec,
            categorySharedUsedSec = snapshot.categorySharedUsedSec,
            deviceDailyCapSec = snapshot.deviceDailyCapSec,
            deviceDailyUsedSec = snapshot.deviceDailyUsedSec,
            appDailyCapSec = snapshot.appDailyCapSec,
            appDailyUsedSec = snapshot.appDailyUsedSec,
            offlineAccumulatedSec = 0L,
            pendingDeltas = emptyList(),
            enrolled = true,
        )
        persist(next)
    }

    /**
     * Checks wall-clock drift against monotonic elapsed time since the last server anchor.
     * Flags CLOCK_DRIFT_TAMPER if drift exceeds ±60s.
     * Returns true if drift is within acceptable bounds, false if tampered.
     */
    fun checkClockDrift(): Boolean {
        if (state.lastServerMs <= 0L) return true
        if (state.lastBootId != clock.bootId()) {
            // Reboot detected: re-anchor monotonic clock without false drift tamper
            persist(
                state.copy(
                    lastBootId = clock.bootId(),
                    lastMonotonicMs = clock.elapsedRealtimeMs(),
                    lastWallClockMs = clock.wallClockMs(),
                ),
            )
            return true
        }
        val expectedWallMs = state.lastWallClockMs + (clock.elapsedRealtimeMs() - state.lastMonotonicMs)
        val driftMs = abs(clock.wallClockMs() - expectedWallMs)
        return if (driftMs > maxClockDriftMs) {
            recordTamperEvent("CLOCK_DRIFT_TAMPER:${driftMs}ms")
            false
        } else {
            true
        }
    }

    /**
     * Records offline or online foreground usage measured monotonically.
     * Even if the device reboots afterwards, persisted usage stays intact.
     */
    fun recordUsage(
        deltaSec: Long,
        category: String,
        appId: String,
        consumesPool: Boolean,
    ): BudgetDecision {
        require(deltaSec >= 0L) { "deltaSec must be non-negative" }
        val delta = UsageDelta(
            seq = state.nextDeltaSeq,
            deltaSec = deltaSec,
            category = category,
            appId = appId,
            consumesPool = consumesPool,
        )
        val next = if (consumesPool) {
            state.copy(
                lastBootId = clock.bootId(),
                lastMonotonicMs = clock.elapsedRealtimeMs(),
                lastWallClockMs = clock.wallClockMs(),
                globalSharedUsedSec = state.globalSharedUsedSec + deltaSec,
                categorySharedUsedSec = state.categorySharedUsedSec + deltaSec,
                deviceDailyUsedSec = state.deviceDailyUsedSec + deltaSec,
                appDailyUsedSec = state.appDailyUsedSec + deltaSec,
                offlineAccumulatedSec = state.offlineAccumulatedSec + deltaSec,
                nextDeltaSeq = state.nextDeltaSeq + 1L,
                pendingDeltas = state.pendingDeltas + delta,
            )
        } else {
            state.copy(
                lastBootId = clock.bootId(),
                lastMonotonicMs = clock.elapsedRealtimeMs(),
                lastWallClockMs = clock.wallClockMs(),
                appDailyUsedSec = state.appDailyUsedSec + deltaSec,
                nextDeltaSeq = state.nextDeltaSeq + 1L,
                pendingDeltas = state.pendingDeltas + delta,
            )
        }
        persist(next)
        return evaluateCurrentBudget(consumesPool)
    }

    /**
     * Computes effective remaining seconds across hierarchical pools
     * matching packages/protocol/test-vectors/budget-vectors.json.
     */
    fun evaluateCurrentBudget(consumesPool: Boolean): BudgetDecision {
        return evaluateBudget(
            consumesPool = consumesPool,
            globalSharedPoolSec = state.globalSharedPoolSec,
            globalSharedUsedSec = state.globalSharedUsedSec,
            categorySharedPoolSec = state.categorySharedPoolSec,
            categorySharedUsedSec = state.categorySharedUsedSec,
            deviceDailyCapSec = state.deviceDailyCapSec,
            deviceDailyUsedSec = state.deviceDailyUsedSec,
            appDailyCapSec = state.appDailyCapSec,
            appDailyUsedSec = state.appDailyUsedSec,
        )
    }

    fun recordTamperEvent(event: String) {
        if (event.isBlank()) return
        persist(state.copy(tamperEvents = state.tamperEvents + event))
    }

    /**
     * Builds a heartbeat/sync JSON payload conforming to schemas/heartbeat.schema.json.
     */
    fun buildReconnectSyncPayload(
        batteryPct: Double? = null,
        location: JSONObject? = null,
    ): JSONObject {
        val deltasArray = JSONArray().apply {
            state.pendingDeltas.forEach { put(it.toJson()) }
        }
        val tamperArray = JSONArray().apply {
            state.tamperEvents.forEach { put(it) }
        }
        return JSONObject().apply {
            put("deviceId", state.deviceId.ifBlank { "unregistered-device" })
            put("bootId", clock.bootId())
            put("monotonicMs", clock.elapsedRealtimeMs().coerceAtLeast(0L))
            put("timestamp", Instant.ofEpochMilli(clock.wallClockMs()).toString())
            put("policyVersion", state.policyVersion)
            if (batteryPct != null) put("batteryPct", batteryPct)
            put("usageDeltas", deltasArray)
            if (location != null) put("location", location)
            if (state.tamperEvents.isNotEmpty()) put("tamperEvents", tamperArray)
        }
    }

    /**
     * Acknowledges successfully synced deltas up to and including [maxAckSeq].
     */
    fun acknowledgeSyncedDeltas(maxAckSeq: Long) {
        val remaining = state.pendingDeltas.filter { it.seq > maxAckSeq }
        persist(
            state.copy(
                pendingDeltas = remaining,
                tamperEvents = emptyList(),
            ),
        )
    }

    /**
     * Generates a fresh cryptographic nonce for Break-Glass challenge-response unenrollment.
     */
    fun issueBreakGlassNonce(): String {
        val bytes = ByteArray(16)
        SecureRandom().nextBytes(bytes)
        val nonce = bytes.joinToString("") { "%02x".format(it) }
        activeBreakGlassNonce = nonce
        return nonce
    }

    /**
     * Verifies and consumes a Break-Glass unenroll response signed with ES256 over
     *   deviceId || nonce || UNENROLL.
     */
    fun verifyAndConsumeBreakGlass(
        deviceId: String,
        nonce: String,
        signatureB64Url: String,
        publicKey: PublicKey,
    ): Boolean {
        val expectedNonce = activeBreakGlassNonce ?: return false
        if (expectedNonce != nonce) return false
        val valid = Es256Verifier.verifyBreakGlassUnenroll(deviceId, nonce, signatureB64Url, publicKey)
        if (valid) {
            activeBreakGlassNonce = null
            persist(state.copy(enrolled = false))
        } else {
            recordTamperEvent("INVALID_BREAK_GLASS_SIGNATURE")
        }
        return valid
    }

    companion object {
        const val DEFAULT_MAX_CLOCK_DRIFT_MS = 60_000L

        fun evaluateBudget(
            consumesPool: Boolean,
            globalSharedPoolSec: Long,
            globalSharedUsedSec: Long,
            categorySharedPoolSec: Long,
            categorySharedUsedSec: Long,
            deviceDailyCapSec: Long,
            deviceDailyUsedSec: Long,
            appDailyCapSec: Long?,
            appDailyUsedSec: Long,
        ): BudgetDecision {
            if (!consumesPool) {
                return BudgetDecision(
                    exempt = true,
                    allowed = true,
                    effectiveRemainingSec = Long.MAX_VALUE,
                    limitingFactor = LimitingFactor.EXEMPT,
                )
            }

            val candidates = mutableListOf(
                LimitingFactor.GLOBAL_POOL to (globalSharedPoolSec - globalSharedUsedSec).coerceAtLeast(0L),
                LimitingFactor.CATEGORY_POOL to (categorySharedPoolSec - categorySharedUsedSec).coerceAtLeast(0L),
                LimitingFactor.DEVICE_CAP to (deviceDailyCapSec - deviceDailyUsedSec).coerceAtLeast(0L),
            )
            if (appDailyCapSec != null) {
                candidates.add(LimitingFactor.APP_CAP to (appDailyCapSec - appDailyUsedSec).coerceAtLeast(0L))
            }

            val limiting = candidates.minBy { it.second }
            return BudgetDecision(
                exempt = false,
                allowed = limiting.second > 0L,
                effectiveRemainingSec = limiting.second,
                limitingFactor = limiting.first,
            )
        }
    }
}
