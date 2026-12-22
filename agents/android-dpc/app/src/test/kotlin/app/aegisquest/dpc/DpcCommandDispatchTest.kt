package app.aegisquest.dpc

import app.aegisquest.dpc.crypto.Es256Verifier
import app.aegisquest.dpc.dpc.DpcCommandDispatcher
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.security.KeyPairGenerator
import java.security.Signature
import java.security.spec.ECGenParameterSpec

class DpcCommandDispatchTest {

    @Test
    fun `verifyBreakGlass rejects missing key, missing nonce, and forged signature`() {
        val kpg = KeyPairGenerator.getInstance("EC")
        kpg.initialize(ECGenParameterSpec("secp256r1"))
        val kp = kpg.generateKeyPair()

        val noKey = DpcCommandDispatcher.verifyBreakGlass(
            deviceId = "dev-1",
            nonce = "00112233445566778899aabbccddeeff",
            signature = "AAAA",
            publicKey = null,
        )
        assertFalse(noKey.approved)
        assertEquals("MISSING_SERVER_PUBLIC_KEY", noKey.reason)

        val noNonce = DpcCommandDispatcher.verifyBreakGlass(
            deviceId = "dev-1",
            nonce = "",
            signature = "AAAA",
            publicKey = kp.public,
        )
        assertFalse(noNonce.approved)
        assertEquals("MISSING_NONCE_OR_SIGNATURE", noNonce.reason)

        val forged = DpcCommandDispatcher.verifyBreakGlass(
            deviceId = "dev-1",
            nonce = "00112233445566778899aabbccddeeff",
            signature = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
            publicKey = kp.public,
        )
        assertFalse(forged.approved)
        assertEquals("INVALID_SIGNATURE", forged.reason)
    }

    @Test
    fun `verifyBreakGlass approves valid ES256 signature`() {
        val kpg = KeyPairGenerator.getInstance("EC")
        kpg.initialize(ECGenParameterSpec("secp256r1"))
        val kp = kpg.generateKeyPair()

        val deviceId = "dev-android-1"
        val nonce = "00112233445566778899aabbccddeeff"
        val msg = Es256Verifier.buildBreakGlassMessage(deviceId, nonce)
        val signer = Signature.getInstance("SHA256withECDSA")
        signer.initSign(kp.private)
        signer.update(msg.toByteArray(Charsets.UTF_8))
        val sig = Es256Verifier.encodeBase64Url(signer.sign())

        val ok = DpcCommandDispatcher.verifyBreakGlass(
            deviceId = deviceId,
            nonce = nonce,
            signature = sig,
            publicKey = kp.public,
        )
        assertTrue(ok.approved)
        assertEquals("SIGNATURE_VALID", ok.reason)
    }
}
