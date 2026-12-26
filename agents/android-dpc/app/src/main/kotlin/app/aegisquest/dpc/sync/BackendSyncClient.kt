package app.aegisquest.dpc.sync

import android.content.Context
import android.os.Build
import app.aegisquest.dpc.crypto.Es256Verifier
import app.aegisquest.dpc.engine.MonotonicLeaseStore
import app.aegisquest.dpc.engine.PolicyBudgetSnapshot
import app.aegisquest.dpc.guard.InstalledAppInfo
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.security.PublicKey

data class SyncConfig(
    val backendUrl: String = DEFAULT_BACKEND_URL,
    val deviceToken: String = "",
    val deviceId: String = "",
    val serverPublicKeySpki: String = "",
) {
    companion object {
        const val DEFAULT_BACKEND_URL = "http://10.0.2.2:4000"
    }
}

data class SyncStatus(
    val lastSyncAtMs: Long = 0L,
    val lastResult: String = "NEVER",
    val lastError: String? = null,
    val remainingPoolSec: Long = 0L,
    val activeQuestCount: Int = 0,
    val policyVersion: Long = 0L,
    val backendUrl: String = SyncConfig.DEFAULT_BACKEND_URL,
)

data class EnrollResponse(
    val ok: Boolean,
    val deviceId: String? = null,
    val deviceToken: String? = null,
    val serverPublicKeySpki: String? = null,
    val signatureVerified: Boolean = false,
    val error: String? = null,
)

data class PolicyFetchResponse(
    val ok: Boolean,
    val signatureVerified: Boolean = false,
    val policyVersion: Long = 0L,
    val activeQuestCount: Int = 0,
    val remainingPoolSec: Long = 0L,
    val blockedServices: Set<String> = emptySet(),
    val blockedPackages: Set<String> = emptySet(),
    val appLimits: List<AppLimitSyncItem> = emptyList(),
    val blockedDomains: Set<String> = emptySet(),
    val allowlistDomains: Set<String> = emptySet(),
    val browserMode: String = "BLOCKLIST_PLUS_SERVICES",
    val rawPayloadJson: String? = null,
    val signatureB64Url: String? = null,
    val error: String? = null,
)

data class SyncLedgerResponse(
    val ok: Boolean,
    val ackSeq: Long = 0L,
    val signatureVerified: Boolean = false,
    val remainingPoolSec: Long = 0L,
    val policyVersion: Long = 0L,
    val blockedPackages: Set<String> = emptySet(),
    val appLimits: List<AppLimitSyncItem> = emptyList(),
    val alerts: List<String> = emptyList(),
    val error: String? = null,
)

data class AppLimitSyncItem(
    val packageName: String,
    val label: String,
    val category: String = "Aplikácia",
    val blocked: Boolean = false,
    val dailyLimitMinutes: Int = 60,
)

/**
 * Persists backend sync configuration & last sync telemetry in SharedPreferences.
 */
class SyncStateStore(context: Context) {
    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun loadConfig(): SyncConfig = SyncConfig(
        backendUrl = prefs.getString(KEY_BACKEND_URL, SyncConfig.DEFAULT_BACKEND_URL)
            ?: SyncConfig.DEFAULT_BACKEND_URL,
        deviceToken = prefs.getString(KEY_DEVICE_TOKEN, "") ?: "",
        deviceId = prefs.getString(KEY_DEVICE_ID, "") ?: "",
        serverPublicKeySpki = prefs.getString(KEY_SERVER_PUBKEY, "") ?: "",
    )

    fun saveConfig(config: SyncConfig) {
        prefs.edit()
            .putString(KEY_BACKEND_URL, config.backendUrl.trimEnd('/'))
            .putString(KEY_DEVICE_TOKEN, config.deviceToken)
            .putString(KEY_DEVICE_ID, config.deviceId)
            .putString(KEY_SERVER_PUBKEY, config.serverPublicKeySpki)
            .apply()
    }

    fun loadStatus(): SyncStatus = SyncStatus(
        lastSyncAtMs = prefs.getLong(KEY_LAST_SYNC_AT, 0L),
        lastResult = prefs.getString(KEY_LAST_RESULT, "NEVER") ?: "NEVER",
        lastError = prefs.getString(KEY_LAST_ERROR, null),
        remainingPoolSec = prefs.getLong(KEY_REMAINING_POOL_SEC, 0L),
        activeQuestCount = prefs.getInt(KEY_ACTIVE_QUEST_COUNT, 0),
        policyVersion = prefs.getLong(KEY_POLICY_VERSION, 0L),
        backendUrl = prefs.getString(KEY_BACKEND_URL, SyncConfig.DEFAULT_BACKEND_URL)
            ?: SyncConfig.DEFAULT_BACKEND_URL,
    )

    fun saveStatus(status: SyncStatus) {
        prefs.edit()
            .putLong(KEY_LAST_SYNC_AT, status.lastSyncAtMs)
            .putString(KEY_LAST_RESULT, status.lastResult)
            .putString(KEY_LAST_ERROR, status.lastError)
            .putLong(KEY_REMAINING_POOL_SEC, status.remainingPoolSec)
            .putInt(KEY_ACTIVE_QUEST_COUNT, status.activeQuestCount)
            .putLong(KEY_POLICY_VERSION, status.policyVersion)
            .apply()
    }

    companion object {
        private const val PREFS_NAME = "aegisquest_sync_state"
        private const val KEY_BACKEND_URL = "backend_url"
        private const val KEY_DEVICE_TOKEN = "device_token"
        private const val KEY_DEVICE_ID = "device_id"
        private const val KEY_SERVER_PUBKEY = "server_pubkey_spki"
        private const val KEY_LAST_SYNC_AT = "last_sync_at_ms"
        private const val KEY_LAST_RESULT = "last_result"
        private const val KEY_LAST_ERROR = "last_error"
        private const val KEY_REMAINING_POOL_SEC = "remaining_pool_sec"
        private const val KEY_ACTIVE_QUEST_COUNT = "active_quest_count"
        private const val KEY_POLICY_VERSION = "policy_version"
    }
}

/**
 * Pure HttpURLConnection client for live AegisQuest backend communication:
 * - enroll(code)
 * - fetchSignedPolicy()
 * - syncOfflineLedgerAndTamperEvents()
 *
 * Verifies ES256 signed PolicySnapshot envelopes via Es256Verifier whenever a
 * server public key is configured or returned during enrollment.
 */
class BackendSyncClient(
    private val backendUrl: String = SyncConfig.DEFAULT_BACKEND_URL,
    private val deviceToken: String = "",
    private val deviceId: String = "",
    private val serverPublicKey: PublicKey? = null,
    private val connectTimeoutMs: Int = 5_000,
    private val readTimeoutMs: Int = 5_000,
) {
    private val normalizedBaseUrl: String = backendUrl.trim().trimEnd('/')

    fun enroll(
        code: String,
        deviceName: String = "${Build.MANUFACTURER} ${Build.MODEL}".trim().ifBlank { "Android DPC" },
        platform: String = "android",
        leaseStore: MonotonicLeaseStore? = null,
    ): EnrollResponse {
        val body = JSONObject().apply {
            put("code", code.trim())
            put("deviceName", deviceName)
            put("platform", platform)
            put("agentVersion", "1.0.0")
        }
        val http = executeRequest(
            method = "POST",
            path = "/api/devices/enroll",
            bodyJson = body.toString(),
            bearerToken = null,
        )
        if (!http.ok) {
            return EnrollResponse(ok = false, error = http.error ?: "HTTP ${http.statusCode}")
        }

        return runCatching {
            val json = JSONObject(http.body)
            val deviceObj = json.optJSONObject("device")
            val enrolledDeviceId = json.optString("deviceId")
                .ifBlank { deviceObj?.optString("deviceId", "").orEmpty() }
                .ifBlank { deviceObj?.optString("id", "").orEmpty() }
            val token = json.optString("deviceToken")
                .ifBlank { json.optString("token", "") }
            val pubKeySpki = json.optString("serverPublicKeyPem")
                .ifBlank { json.optString("serverPublicKey", "") }
                .ifBlank { json.optString("publicKey", "") }

            val pubKey = if (pubKeySpki.isNotBlank()) {
                runCatching { Es256Verifier.loadPublicKeyFromSpkiBase64(pubKeySpki) }.getOrNull()
            } else {
                serverPublicKey
            }

            var verified = false
            val snapshotEnvelope = json.optJSONObject("policySnapshot")
                ?: json.optJSONObject("snapshot")
            if (snapshotEnvelope != null) {
                verified = applyEnvelopeIfValid(snapshotEnvelope, pubKey, leaseStore)
            }

            EnrollResponse(
                ok = true,
                deviceId = enrolledDeviceId.ifBlank { null },
                deviceToken = token.ifBlank { null },
                serverPublicKeySpki = pubKeySpki.ifBlank { null },
                signatureVerified = verified,
            )
        }.getOrElse { ex ->
            EnrollResponse(ok = false, error = "Parse error: ${ex.message}")
        }
    }

    fun uploadInstalledApps(
        apps: List<InstalledAppInfo>,
        targetDeviceId: String = deviceId,
    ): Boolean {
        val id = targetDeviceId.ifBlank { return false }
        val payload = JSONObject().apply {
            put(
                "apps",
                JSONArray().apply {
                    apps.forEach { app ->
                        put(
                            JSONObject().apply {
                                put("packageName", app.packageName)
                                put("label", app.label)
                                put("category", app.category)
                                put("isSystemApp", app.isSystemApp)
                                put("usedMinutesToday", app.usedMinutesToday)
                            },
                        )
                    }
                },
            )
        }
        val http = executeRequest(
            method = "POST",
            path = "/api/devices/$id/installed-apps",
            bodyJson = payload.toString(),
            bearerToken = deviceToken.ifBlank { null },
        )
        return http.ok
    }

    fun fetchSignedPolicy(
        targetDeviceId: String = deviceId,
        leaseStore: MonotonicLeaseStore? = null,
    ): PolicyFetchResponse {
        val id = targetDeviceId.ifBlank { "unregistered" }
        val http = executeRequest(
            method = "GET",
            path = "/api/devices/$id/policy",
            bodyJson = null,
            bearerToken = deviceToken.ifBlank { null },
        )
        if (!http.ok) {
            return PolicyFetchResponse(ok = false, error = http.error ?: "HTTP ${http.statusCode}")
        }

        return parsePolicyResponse(http.body, serverPublicKey, leaseStore)
    }

    fun syncOfflineLedgerAndTamperEvents(
        leaseStore: MonotonicLeaseStore,
        batteryPct: Double? = null,
        location: JSONObject? = null,
    ): SyncLedgerResponse {
        val payload = leaseStore.buildReconnectSyncPayload(
            batteryPct = batteryPct,
            location = location,
        )
        val targetDeviceId = leaseStore.currentState().deviceId
            .ifBlank { deviceId }
            .ifBlank { "unregistered" }
        val maxPendingSeq = leaseStore.currentState().pendingDeltas.maxOfOrNull { it.seq } ?: 0L

        val http = executeRequest(
            method = "POST",
            path = "/api/devices/$targetDeviceId/sync",
            bodyJson = payload.toString(),
            bearerToken = deviceToken.ifBlank { null },
        )
        if (!http.ok) {
            return SyncLedgerResponse(ok = false, error = http.error ?: "HTTP ${http.statusCode}")
        }

        return runCatching {
            val json = JSONObject(http.body)
            val ackSeq = json.optLong("ackSeq", maxPendingSeq)
            val snapshotEnvelope = json.optJSONObject("policySnapshot")
                ?: json.optJSONObject("snapshot")
                ?: json

            val verified = applyEnvelopeIfValid(snapshotEnvelope, serverPublicKey, leaseStore)
            if (maxPendingSeq > 0L || leaseStore.currentState().tamperEvents.isNotEmpty()) {
                leaseStore.acknowledgeSyncedDeltas(ackSeq)
            }

            val alerts = mutableListOf<String>()
            json.optJSONArray("alerts")?.let { arr ->
                for (i in 0 until arr.length()) {
                    alerts.add(arr.optString(i))
                }
            }

            val budgetObj = snapshotEnvelope.optJSONObject("payload") ?: snapshotEnvelope
            val rulesObj = budgetObj.optJSONObject("rules") ?: budgetObj
            val blockedPkgs = readStringSet(rulesObj.optJSONArray("blockedPackages"))
            val appLimits = readAppLimits(rulesObj.optJSONArray("appLimits"))
            val poolSec = budgetObj.optLong("globalSharedPoolSec", 0L)
            val poolUsed = budgetObj.optLong("globalSharedUsedSec", 0L)
            val remaining = (poolSec - poolUsed).coerceAtLeast(0L)
            val version = budgetObj.optLong("policyVersion", leaseStore.currentState().policyVersion)

            SyncLedgerResponse(
                ok = true,
                ackSeq = ackSeq,
                signatureVerified = verified,
                remainingPoolSec = remaining,
                policyVersion = version,
                blockedPackages = blockedPkgs,
                appLimits = appLimits,
                alerts = alerts,
            )
        }.getOrElse { ex ->
            SyncLedgerResponse(ok = false, error = "Parse error: ${ex.message}")
        }
    }

    internal fun parsePolicyResponse(
        responseBody: String,
        publicKey: PublicKey?,
        leaseStore: MonotonicLeaseStore?,
    ): PolicyFetchResponse = runCatching {
        val json = JSONObject(responseBody)
        val payloadObj = json.optJSONObject("payload") ?: json
        val signature = json.optString("signature", "")
            .ifBlank { json.optString("signatureB64Url", "") }
        val payloadStr = payloadObj.toString()

        val verified = if (publicKey != null && signature.isNotBlank()) {
            val ok = Es256Verifier.verifyCanonicalJson(payloadStr, signature, publicKey)
            if (ok && leaseStore != null && hasBudgetFields(payloadObj)) {
                leaseStore.applySignedSnapshot(payloadStr, signature, publicKey)
            }
            ok
        } else {
            false
        }

        val blockedServices = readStringSet(payloadObj.optJSONArray("blockedServices"))
        val rulesObj = payloadObj.optJSONObject("rules") ?: payloadObj
        val blockedPackages = readStringSet(rulesObj.optJSONArray("blockedPackages"))
        val appLimits = readAppLimits(rulesObj.optJSONArray("appLimits"))
        val blockedDomains = readStringSet(payloadObj.optJSONArray("blockedDomains"))
        val allowlistDomains = readStringSet(payloadObj.optJSONArray("allowlistDomains"))
        val poolSec = payloadObj.optLong("globalSharedPoolSec", 0L)
        val poolUsed = payloadObj.optLong("globalSharedUsedSec", 0L)
        val remaining = (poolSec - poolUsed).coerceAtLeast(0L)
        val questsCount = payloadObj.optJSONArray("activeQuests")?.length()
            ?: payloadObj.optInt("activeQuestCount", 0)

        PolicyFetchResponse(
            ok = true,
            signatureVerified = verified,
            policyVersion = payloadObj.optLong("policyVersion", 0L),
            activeQuestCount = questsCount,
            remainingPoolSec = remaining,
            blockedServices = blockedServices,
            blockedPackages = blockedPackages,
            appLimits = appLimits,
            blockedDomains = blockedDomains,
            allowlistDomains = allowlistDomains,
            browserMode = payloadObj.optString("browserMode", "BLOCKLIST_PLUS_SERVICES"),
            rawPayloadJson = payloadStr,
            signatureB64Url = signature.ifBlank { null },
        )
    }.getOrElse { ex ->
        PolicyFetchResponse(ok = false, error = "Parse error: ${ex.message}")
    }

    private fun applyEnvelopeIfValid(
        envelope: JSONObject,
        publicKey: PublicKey?,
        leaseStore: MonotonicLeaseStore?,
    ): Boolean {
        val payloadObj = envelope.optJSONObject("payload") ?: envelope
        val signature = envelope.optString("signature", "")
            .ifBlank { envelope.optString("signatureB64Url", "") }
        val payloadStr = payloadObj.toString()
        if (publicKey != null && signature.isNotBlank()) {
            val valid = Es256Verifier.verifyCanonicalJson(payloadStr, signature, publicKey)
            if (valid && leaseStore != null && hasBudgetFields(payloadObj)) {
                leaseStore.applySnapshot(extractBudgetSnapshot(payloadObj))
            }
            return valid
        }
        return false
    }

    private fun hasBudgetFields(obj: JSONObject): Boolean =
        obj.has("globalSharedPoolSec") && obj.has("deviceDailyCapSec")

    private fun extractBudgetSnapshot(obj: JSONObject): PolicyBudgetSnapshot = PolicyBudgetSnapshot(
        childId = obj.optString("childId", "child-default"),
        deviceId = obj.optString("deviceId", deviceId.ifBlank { "android-dpc" }),
        policyVersion = obj.optLong("policyVersion", 1L),
        issuedAtServerMs = obj.optLong("issuedAtServerMs", System.currentTimeMillis()),
        globalSharedPoolSec = obj.optLong("globalSharedPoolSec", 0L),
        globalSharedUsedSec = obj.optLong("globalSharedUsedSec", 0L),
        categorySharedPoolSec = obj.optLong("categorySharedPoolSec", 0L),
        categorySharedUsedSec = obj.optLong("categorySharedUsedSec", 0L),
        deviceDailyCapSec = obj.optLong("deviceDailyCapSec", 0L),
        deviceDailyUsedSec = obj.optLong("deviceDailyUsedSec", 0L),
        appDailyCapSec = if (obj.isNull("appDailyCapSec")) null else obj.optLong("appDailyCapSec"),
        appDailyUsedSec = obj.optLong("appDailyUsedSec", 0L),
    )

    private fun readStringSet(arr: JSONArray?): Set<String> {
        if (arr == null) return emptySet()
        val out = mutableSetOf<String>()
        for (i in 0 until arr.length()) {
            val v = arr.optString(i, "").trim()
            if (v.isNotEmpty()) out.add(v)
        }
        return out
    }

    private fun readAppLimits(arr: JSONArray?): List<AppLimitSyncItem> {
        if (arr == null) return emptyList()
        val out = ArrayList<AppLimitSyncItem>(arr.length())
        for (i in 0 until arr.length()) {
            val obj = arr.optJSONObject(i) ?: continue
            val pkg = obj.optString("packageName", "").trim()
            if (pkg.isEmpty()) continue
            out.add(
                AppLimitSyncItem(
                    packageName = pkg,
                    label = obj.optString("label", pkg).ifBlank { pkg },
                    category = obj.optString("category", "Aplikácia").ifBlank { "Aplikácia" },
                    blocked = obj.optBoolean("blocked", false),
                    dailyLimitMinutes = obj.optInt("dailyLimitMinutes", 60),
                ),
            )
        }
        return out
    }

    private data class HttpResult(
        val ok: Boolean,
        val statusCode: Int,
        val body: String,
        val error: String? = null,
    )

    private fun executeRequest(
        method: String,
        path: String,
        bodyJson: String?,
        bearerToken: String?,
    ): HttpResult {
        var conn: HttpURLConnection? = null
        return try {
            val url = URL("$normalizedBaseUrl$path")
            conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = method
                connectTimeout = connectTimeoutMs
                readTimeout = readTimeoutMs
                useCaches = false
                setRequestProperty("Accept", "application/json")
                if (bearerToken != null) {
                    setRequestProperty("Authorization", "Bearer $bearerToken")
                }
                if (bodyJson != null) {
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=UTF-8")
                    outputStream.use { it.write(bodyJson.toByteArray(Charsets.UTF_8)) }
                }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val body = stream?.let { BufferedReader(InputStreamReader(it, Charsets.UTF_8)).use(BufferedReader::readText) }
                .orEmpty()
            if (code in 200..299) {
                HttpResult(ok = true, statusCode = code, body = body)
            } else {
                HttpResult(ok = false, statusCode = code, body = body, error = "HTTP $code: $body")
            }
        } catch (e: Exception) {
            HttpResult(ok = false, statusCode = 0, body = "", error = e.message ?: e.javaClass.simpleName)
        } finally {
            conn?.disconnect()
        }
    }

    companion object {
        fun checkHealth(url: String, timeoutMs: Int = 1_500): Boolean {
            val base = url.trim().trimEnd('/')
            if (base.isEmpty()) return false
            var conn: HttpURLConnection? = null
            return try {
                conn = (URL("$base/api/health").openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = timeoutMs
                    readTimeout = timeoutMs
                    useCaches = false
                }
                conn.responseCode in 200..299
            } catch (_: Exception) {
                false
            } finally {
                conn?.disconnect()
            }
        }

        fun resolveReachableBackendUrl(
            preferredUrl: String = SyncConfig.DEFAULT_BACKEND_URL,
            timeoutMs: Int = 1_500,
        ): String {
            val candidates = listOf(
                preferredUrl.trim().trimEnd('/'),
                "http://127.0.0.1:4000",
                "http://10.0.2.2:4000",
            ).filter { it.isNotEmpty() }.distinct()

            for (candidate in candidates) {
                if (checkHealth(candidate, timeoutMs)) {
                    return candidate
                }
            }
            return preferredUrl.trim().trimEnd('/').ifBlank { SyncConfig.DEFAULT_BACKEND_URL }
        }
    }
}
