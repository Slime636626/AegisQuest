package app.aegisquest.dpc.crypto

import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.security.KeyFactory
import java.security.PublicKey
import java.security.Signature
import java.security.spec.X509EncodedKeySpec
import java.util.Base64

/**
 * ES256 (ECDSA over NIST P-256 / prime256v1 with SHA-256) verifier and
 * canonical JSON serializer matching packages/protocol/test-vectors/crypto-es256-vectors.json.
 */
object Es256Verifier {

    private const val SIGNATURE_ALGORITHM = "SHA256withECDSA"
    private const val KEY_ALGORITHM = "EC"
    private const val RAW_P1363_LENGTH = 64

    /**
     * Produces deterministic canonical JSON with recursively sorted object keys
     * and no extra whitespace.
     */
    fun canonicalizeJson(json: String): String {
        val trimmed = json.trim()
        return when {
            trimmed.startsWith("{") -> canonicalizeValue(JSONObject(trimmed))
            trimmed.startsWith("[") -> canonicalizeValue(JSONArray(trimmed))
            else -> throw IllegalArgumentException("Expected JSON object or array")
        }
    }

    fun canonicalizeObject(obj: JSONObject): String = canonicalizeValue(obj)

    private fun canonicalizeValue(value: Any?): String {
        return when (value) {
            null, JSONObject.NULL -> "null"
            is JSONObject -> {
                val keys = value.keys().asSequence().toList().sorted()
                keys.joinToString(prefix = "{", separator = ",", postfix = "}") { key ->
                    "${JSONObject.quote(key)}:${canonicalizeValue(value.get(key))}"
                }
            }
            is JSONArray -> {
                (0 until value.length()).joinToString(prefix = "[", separator = ",", postfix = "]") { idx ->
                    canonicalizeValue(value.get(idx))
                }
            }
            is String -> JSONObject.quote(value)
            is Boolean, is Number -> value.toString()
            else -> JSONObject.quote(value.toString())
        }
    }

    /**
     * Decodes a Base64URL (no padding) or standard Base64 string.
     */
    fun decodeBase64Url(input: String): ByteArray {
        val normalized = input.trim().replace("\n", "").replace("\r", "")
        return try {
            Base64.getUrlDecoder().decode(normalized)
        } catch (_: IllegalArgumentException) {
            Base64.getDecoder().decode(normalized)
        }
    }

    /**
     * Encodes bytes as unpadded Base64URL.
     */
    fun encodeBase64Url(bytes: ByteArray): String =
        Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)

    /**
     * Loads a P-256 EC public key from SPKI DER bytes (raw or Base64/PEM).
     */
    fun loadPublicKeyFromSpkiBase64(spkiOrPem: String): PublicKey {
        val cleaned = spkiOrPem
            .replace("-----BEGIN PUBLIC KEY-----", "")
            .replace("-----END PUBLIC KEY-----", "")
            .replace("\\s".toRegex(), "")
        val der = decodeBase64Url(cleaned)
        return KeyFactory.getInstance(KEY_ALGORITHM).generatePublic(X509EncodedKeySpec(der))
    }

    /**
     * Builds the canonical Break-Glass unenroll message:
     *   deviceId || nonce || UNENROLL
     */
    fun buildBreakGlassMessage(deviceId: String, nonce: String): String =
        "$deviceId||$nonce||UNENROLL"

    /**
     * Verifies an ES256 signature (accepting both 64-byte IEEE P1363 R||S and ASN.1 DER).
     */
    fun verifyBytes(
        message: ByteArray,
        signatureB64Url: String,
        publicKey: PublicKey,
    ): Boolean {
        val sigBytes = runCatching { decodeBase64Url(signatureB64Url) }.getOrNull() ?: return false
        val derSignature = if (sigBytes.size == RAW_P1363_LENGTH) {
            rawP1363ToDer(sigBytes)
        } else {
            sigBytes
        }
        return runCatching {
            val verifier = Signature.getInstance(SIGNATURE_ALGORITHM)
            verifier.initVerify(publicKey)
            verifier.update(message)
            verifier.verify(derSignature)
        }.getOrDefault(false)
    }

    /**
     * Verifies a canonicalized JSON payload signed with ES256.
     */
    fun verifyCanonicalJson(
        payloadJson: String,
        signatureB64Url: String,
        publicKey: PublicKey,
    ): Boolean {
        val canonical = runCatching { canonicalizeJson(payloadJson) }.getOrNull() ?: return false
        return verifyBytes(canonical.toByteArray(Charsets.UTF_8), signatureB64Url, publicKey)
    }

    /**
     * Verifies a Break-Glass unenroll response signed with ES256 over
     *   deviceId||nonce||UNENROLL
     */
    fun verifyBreakGlassUnenroll(
        deviceId: String,
        nonce: String,
        signatureB64Url: String,
        publicKey: PublicKey,
    ): Boolean {
        if (deviceId.isBlank() || nonce.length < 16) return false
        val message = buildBreakGlassMessage(deviceId, nonce).toByteArray(Charsets.UTF_8)
        return verifyBytes(message, signatureB64Url, publicKey)
    }

    /**
     * Converts a 64-byte IEEE P1363 (R || S) ECDSA signature into ASN.1 DER encoding
     * expected by JCA's SHA256withECDSA verifier.
     */
    internal fun rawP1363ToDer(raw: ByteArray): ByteArray {
        require(raw.size == RAW_P1363_LENGTH) { "Expected 64-byte P1363 signature" }
        val r = encodeDerInteger(raw.copyOfRange(0, 32))
        val s = encodeDerInteger(raw.copyOfRange(32, 64))
        val contentLength = r.size + s.size
        val out = ByteArrayOutputStream(contentLength + 2)
        out.write(0x30) // SEQUENCE
        out.write(contentLength)
        out.write(r)
        out.write(s)
        return out.toByteArray()
    }

    private fun encodeDerInteger(unsignedBytes: ByteArray): ByteArray {
        var offset = 0
        while (offset < unsignedBytes.size - 1 && unsignedBytes[offset].toInt() == 0) {
            offset++
        }
        val needsLeadingZero = (unsignedBytes[offset].toInt() and 0x80) != 0
        val length = (unsignedBytes.size - offset) + if (needsLeadingZero) 1 else 0
        val out = ByteArrayOutputStream(length + 2)
        out.write(0x02) // INTEGER
        out.write(length)
        if (needsLeadingZero) out.write(0x00)
        out.write(unsignedBytes, offset, unsignedBytes.size - offset)
        return out.toByteArray()
    }
}
