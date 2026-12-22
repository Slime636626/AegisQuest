package app.aegisquest.dpc

import app.aegisquest.dpc.crypto.Es256Verifier
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.security.KeyPairGenerator
import java.security.Signature
import java.security.spec.ECGenParameterSpec

class Es256VerifierTest {

    private fun generateP256KeyPair() = KeyPairGenerator.getInstance("EC").apply {
        initialize(ECGenParameterSpec("secp256r1"))
    }.generateKeyPair()

    private fun signDerB64Url(message: ByteArray, privateKey: java.security.PrivateKey): String {
        val sig = Signature.getInstance("SHA256withECDSA").apply {
            initSign(privateKey)
            update(message)
        }.sign()
        return Es256Verifier.encodeBase64Url(sig)
    }

    private fun derToRawP1363(der: ByteArray): ByteArray {
        var idx = 2 // skip 0x30 len
        require(der[idx] == 0x02.toByte())
        val rLen = der[idx + 1].toInt() and 0xFF
        val rBytes = der.copyOfRange(idx + 2, idx + 2 + rLen)
        idx += 2 + rLen
        require(der[idx] == 0x02.toByte())
        val sLen = der[idx + 1].toInt() and 0xFF
        val sBytes = der.copyOfRange(idx + 2, idx + 2 + sLen)

        val out = ByteArray(64)
        val rSrcStart = if (rBytes.size > 32) rBytes.size - 32 else 0
        val rDstStart = if (rBytes.size < 32) 32 - rBytes.size else 0
        System.arraycopy(rBytes, rSrcStart, out, rDstStart, minOf(32, rBytes.size))

        val sSrcStart = if (sBytes.size > 32) sBytes.size - 32 else 0
        val sDstStart = if (sBytes.size < 32) 64 - sBytes.size else 32
        System.arraycopy(sBytes, sSrcStart, out, sDstStart, minOf(32, sBytes.size))
        return out
    }

    @Test
    fun `canonicalizeJson matches golden vectors`() {
        val nested = """{"z": 1, "a": {"d": true, "b": "hello"}, "m": [3, 1, 2]}"""
        assertEquals(
            """{"a":{"b":"hello","d":true},"m":[3,1,2],"z":1}""",
            Es256Verifier.canonicalizeJson(nested),
        )
        assertEquals("{}", Es256Verifier.canonicalizeJson(" { } "))
    }

    @Test
    fun `verifyCanonicalJson accepts valid DER and P1363 signatures and rejects tampering`() {
        val kp = generateP256KeyPair()
        val otherKp = generateP256KeyPair()
        val payload = """{"b":2,"a":"ok"}"""
        val canonical = Es256Verifier.canonicalizeJson(payload)

        val derSig = Signature.getInstance("SHA256withECDSA").apply {
            initSign(kp.private)
            update(canonical.toByteArray(Charsets.UTF_8))
        }.sign()
        val derB64 = Es256Verifier.encodeBase64Url(derSig)
        val rawB64 = Es256Verifier.encodeBase64Url(derToRawP1363(derSig))

        assertTrue(Es256Verifier.verifyCanonicalJson(payload, derB64, kp.public))
        assertTrue(Es256Verifier.verifyCanonicalJson(payload, rawB64, kp.public))
        assertFalse(Es256Verifier.verifyCanonicalJson("""{"b":3,"a":"ok"}""", derB64, kp.public))
        assertFalse(Es256Verifier.verifyCanonicalJson(payload, derB64, otherKp.public))
    }

    @Test
    fun `verifyBreakGlassUnenroll matches golden message format`() {
        val kp = generateP256KeyPair()
        val deviceId = "dev-android-1"
        val nonce = "abcdef0123456789"
        val expectedMsg = "dev-android-1||abcdef0123456789||UNENROLL"
        assertEquals(expectedMsg, Es256Verifier.buildBreakGlassMessage(deviceId, nonce))

        val sigB64 = signDerB64Url(expectedMsg.toByteArray(Charsets.UTF_8), kp.private)
        assertTrue(Es256Verifier.verifyBreakGlassUnenroll(deviceId, nonce, sigB64, kp.public))
        assertFalse(Es256Verifier.verifyBreakGlassUnenroll(deviceId, "wrong01234567890", sigB64, kp.public))
        assertFalse(Es256Verifier.verifyBreakGlassUnenroll(deviceId, "short", sigB64, kp.public))
    }
}
