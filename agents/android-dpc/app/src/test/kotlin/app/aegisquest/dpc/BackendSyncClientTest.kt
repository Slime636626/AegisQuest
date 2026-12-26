package app.aegisquest.dpc

import app.aegisquest.dpc.crypto.Es256Verifier
import app.aegisquest.dpc.engine.ClockSource
import app.aegisquest.dpc.engine.LedgerPersistence
import app.aegisquest.dpc.engine.MonotonicLeaseStore
import app.aegisquest.dpc.sync.BackendSyncClient
import com.sun.net.httpserver.HttpServer
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.net.InetSocketAddress
import java.security.KeyPair
import java.security.KeyPairGenerator
import java.security.Signature
import java.security.spec.ECGenParameterSpec

class BackendSyncClientTest {

    private lateinit var server: HttpServer
    private lateinit var keyPair: KeyPair
    private lateinit var baseUrl: String

    @Before
    fun setUp() {
        val kpg = KeyPairGenerator.getInstance("EC")
        kpg.initialize(ECGenParameterSpec("secp256r1"))
        keyPair = kpg.generateKeyPair()

        server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        val port = server.address.port
        baseUrl = "http://127.0.0.1:$port"

        val pubKeySpki = Es256Verifier.encodeBase64Url(keyPair.public.encoded)
        val snapshotPayload = JSONObject().apply {
            put("childId", "child-1")
            put("deviceId", "dev-android-1")
            put("policyVersion", 4L)
            put("issuedAtServerMs", 1_700_000_000_000L)
            put("globalSharedPoolSec", 7200L)
            put("globalSharedUsedSec", 1200L)
            put("categorySharedPoolSec", 3600L)
            put("categorySharedUsedSec", 600L)
            put("deviceDailyCapSec", 5400L)
            put("deviceDailyUsedSec", 900L)
            put("appDailyCapSec", JSONObject.NULL)
            put("appDailyUsedSec", 0L)
            put("blockedServices", JSONArray().put("youtube").put("tiktok"))
            put("activeQuestCount", 2)
        }
        val sig = signCanonical(snapshotPayload.toString())

        server.createContext("/api/devices/enroll") { exchange ->
            val resp = JSONObject().apply {
                put("deviceId", "dev-android-1")
                put("deviceToken", "tok-test-123")
                put("serverPublicKey", pubKeySpki)
                put("policySnapshot", JSONObject().apply {
                    put("payload", snapshotPayload)
                    put("signature", sig)
                })
            }.toString().toByteArray(Charsets.UTF_8)
            exchange.sendResponseHeaders(200, resp.size.toLong())
            exchange.responseBody.use { it.write(resp) }
        }

        server.createContext("/api/devices/dev-android-1/policy") { exchange ->
            val resp = JSONObject().apply {
                put("payload", snapshotPayload)
                put("signature", sig)
            }.toString().toByteArray(Charsets.UTF_8)
            exchange.sendResponseHeaders(200, resp.size.toLong())
            exchange.responseBody.use { it.write(resp) }
        }

        server.createContext("/api/devices/dev-android-1/sync") { exchange ->
            val resp = JSONObject().apply {
                put("ackSeq", 1L)
                put("policySnapshot", JSONObject().apply {
                    put("payload", snapshotPayload)
                    put("signature", sig)
                })
                put("alerts", JSONArray().put("ok"))
            }.toString().toByteArray(Charsets.UTF_8)
            exchange.sendResponseHeaders(200, resp.size.toLong())
            exchange.responseBody.use { it.write(resp) }
        }

        server.start()
    }

    @After
    fun tearDown() {
        server.stop(0)
    }

    @Test
    fun `enroll fetch and sync verify ES256 snapshots end to end`() {
        val store = createInMemoryLeaseStore()
        val client = BackendSyncClient(
            backendUrl = baseUrl,
            deviceToken = "tok-test-123",
            deviceId = "dev-android-1",
            serverPublicKey = keyPair.public,
        )

        val enroll = client.enroll(code = "123456", leaseStore = store)
        assertTrue(enroll.ok)
        assertTrue(enroll.signatureVerified)
        assertEquals("dev-android-1", enroll.deviceId)
        assertEquals("tok-test-123", enroll.deviceToken)
        assertTrue(store.currentState().enrolled)

        val policy = client.fetchSignedPolicy(leaseStore = store)
        assertTrue(policy.ok)
        assertTrue(policy.signatureVerified)
        assertEquals(4L, policy.policyVersion)
        assertEquals(6000L, policy.remainingPoolSec)
        assertTrue(policy.blockedServices.contains("youtube"))
        assertEquals(2, policy.activeQuestCount)

        store.recordUsage(deltaSec = 120L, category = "video", appId = "com.google.android.youtube", consumesPool = true)
        val sync = client.syncOfflineLedgerAndTamperEvents(store)
        assertTrue(sync.ok)
        assertTrue(sync.signatureVerified)
        assertEquals(1L, sync.ackSeq)
        assertEquals(0, store.currentState().pendingDeltas.size)
    }

    @Test
    fun `rejects tampered policy signature`() {
        val client = BackendSyncClient(
            backendUrl = baseUrl,
            serverPublicKey = keyPair.public,
        )
        val tampered = JSONObject().apply {
            put("payload", JSONObject().apply {
                put("policyVersion", 99L)
                put("globalSharedPoolSec", 999999L)
                put("globalSharedUsedSec", 0L)
            })
            put("signature", "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")
        }.toString()

        val res = client.parsePolicyResponse(tampered, keyPair.public, null)
        assertTrue(res.ok)
        assertFalse(res.signatureVerified)
    }

    @Test
    fun `enroll parses nested device deviceId and serverPublicKeyPem`() {
        val altServer = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        val altUrl = "http://127.0.0.1:${altServer.address.port}"
        val pubKeySpki = Es256Verifier.encodeBase64Url(keyPair.public.encoded)
        altServer.createContext("/api/devices/enroll") { exchange ->
            val resp = JSONObject().apply {
                put("device", JSONObject().put("deviceId", "dev-nested-42"))
                put("deviceToken", "tok-nested-99")
                put("serverPublicKeyPem", pubKeySpki)
            }.toString().toByteArray(Charsets.UTF_8)
            exchange.sendResponseHeaders(201, resp.size.toLong())
            exchange.responseBody.use { it.write(resp) }
        }
        altServer.createContext("/api/health") { exchange ->
            val resp = """{"ok":true}""".toByteArray(Charsets.UTF_8)
            exchange.sendResponseHeaders(200, resp.size.toLong())
            exchange.responseBody.use { it.write(resp) }
        }
        altServer.start()
        try {
            val enroll = BackendSyncClient(backendUrl = altUrl).enroll(code = "AEG-7F3A9C1B")
            assertTrue(enroll.ok)
            assertEquals("dev-nested-42", enroll.deviceId)
            assertEquals("tok-nested-99", enroll.deviceToken)
            assertEquals(pubKeySpki, enroll.serverPublicKeySpki)

            assertTrue(BackendSyncClient.checkHealth(altUrl))
            assertEquals(altUrl, BackendSyncClient.resolveReachableBackendUrl(altUrl))
        } finally {
            altServer.stop(0)
        }
    }

    @Test
    fun `resolveReachableBackendUrl falls back to preferred when unreachable`() {
        val unreachable = "http://127.0.0.1:1"
        assertFalse(BackendSyncClient.checkHealth(unreachable, timeoutMs = 200))
        val resolved = BackendSyncClient.resolveReachableBackendUrl(unreachable, timeoutMs = 200)
        assertTrue(resolved.startsWith("http://"))
    }

    private fun signCanonical(payloadJson: String): String {
        val canonical = Es256Verifier.canonicalizeJson(payloadJson)
        val signer = Signature.getInstance("SHA256withECDSA")
        signer.initSign(keyPair.private)
        signer.update(canonical.toByteArray(Charsets.UTF_8))
        return Es256Verifier.encodeBase64Url(signer.sign())
    }

    private fun createInMemoryLeaseStore(): MonotonicLeaseStore {
        var saved: String? = null
        val persistence = object : LedgerPersistence {
            override fun load(): String? = saved
            override fun save(serializedJson: String) { saved = serializedJson }
        }
        val clock = object : ClockSource {
            override fun elapsedRealtimeMs(): Long = 10_000L
            override fun wallClockMs(): Long = 1_700_000_000_000L
            override fun bootId(): String = "boot-1"
        }
        return MonotonicLeaseStore(clock = clock, persistence = persistence)
    }
}
