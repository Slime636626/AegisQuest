package app.aegisquest.dpc.crypto

import java.net.URLEncoder
import java.nio.ByteBuffer
import java.security.SecureRandom
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec
import kotlin.math.pow

/**
 * Pure RFC 6238 5-Minute Offline TOTP Authenticator (HMAC-SHA1, period=300s, digits=6, window=1).
 * Works 100% offline with zero network dependency — replaces insecure static Family PINs.
 */
object TotpAuthenticator {

    const val DEFAULT_PERIOD_SEC = 300L
    const val DEFAULT_DIGITS = 6
    private const val BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"

    fun generateSecretBase32(): String {
        val bytes = ByteArray(20) // 160-bit CSPRNG secret
        SecureRandom().nextBytes(bytes)
        return encodeBase32(bytes)
    }

    fun generateCode(
        secretBase32: String,
        timeMillis: Long = System.currentTimeMillis(),
        periodSec: Long = DEFAULT_PERIOD_SEC,
        digits: Int = DEFAULT_DIGITS,
    ): String {
        val keyBytes = decodeBase32(secretBase32)
        if (keyBytes.isEmpty()) return "000000"
        val counter = (timeMillis / 1000L) / periodSec
        val msg = ByteBuffer.allocate(8).putLong(counter).array()

        val mac = Mac.getInstance("HmacSHA1")
        mac.init(SecretKeySpec(keyBytes, "HmacSHA1"))
        val hash = mac.doFinal(msg)

        val offset = hash[hash.size - 1].toInt() and 0x0F
        val binary = ((hash[offset].toInt() and 0x7F) shl 24) or
            ((hash[offset + 1].toInt() and 0xFF) shl 16) or
            ((hash[offset + 2].toInt() and 0xFF) shl 8) or
            (hash[offset + 3].toInt() and 0xFF)

        val modulo = 10.0.pow(digits.toDouble()).toInt()
        val otp = binary % modulo
        return otp.toString().padStart(digits, '0')
    }

    fun verifyCode(
        secretBase32: String,
        code: String,
        timeMillis: Long = System.currentTimeMillis(),
        periodSec: Long = DEFAULT_PERIOD_SEC,
        window: Int = 1,
    ): Boolean {
        val normalized = code.trim().filter(Char::isDigit)
        if (normalized.length != DEFAULT_DIGITS || secretBase32.isBlank()) return false
        for (offset in -window..window) {
            val candidateTime = timeMillis + (offset * periodSec * 1000L)
            val expected = generateCode(secretBase32, candidateTime, periodSec)
            if (constantTimeEquals(expected, normalized)) return true
        }
        return false
    }

    fun secondsRemainingInWindow(
        timeMillis: Long = System.currentTimeMillis(),
        periodSec: Long = DEFAULT_PERIOD_SEC,
    ): Long {
        val sec = timeMillis / 1000L
        return periodSec - (sec % periodSec)
    }

    fun buildOtpAuthUri(
        secretBase32: String,
        accountLabel: String,
        issuer: String = "AegisQuest",
        periodSec: Long = DEFAULT_PERIOD_SEC,
    ): String {
        val encIssuer = URLEncoder.encode(issuer, "UTF-8")
        val encAccount = URLEncoder.encode(accountLabel.ifBlank { "Parent" }, "UTF-8")
        return "otpauth://totp/$encIssuer:$encAccount?secret=$secretBase32&issuer=$encIssuer&period=$periodSec&digits=$DEFAULT_DIGITS"
    }

    private fun constantTimeEquals(a: String, b: String): Boolean {
        if (a.length != b.length) return false
        var diff = 0
        for (i in a.indices) diff = diff or (a[i].code xor b[i].code)
        return diff == 0
    }

    private fun encodeBase32(data: ByteArray): String {
        val sb = StringBuilder((data.size * 8 + 4) / 5)
        var buffer = 0
        var bitsLeft = 0
        for (b in data) {
            buffer = (buffer shl 8) or (b.toInt() and 0xFF)
            bitsLeft += 8
            while (bitsLeft >= 5) {
                sb.append(BASE32_ALPHABET[(buffer shr (bitsLeft - 5)) and 0x1F])
                bitsLeft -= 5
            }
        }
        if (bitsLeft > 0) {
            sb.append(BASE32_ALPHABET[(buffer shl (5 - bitsLeft)) and 0x1F])
        }
        return sb.toString()
    }

    private fun decodeBase32(input: String): ByteArray {
        val cleaned = input.uppercase().replace("=", "").replace(" ", "").trim()
        if (cleaned.isEmpty()) return ByteArray(0)
        val out = ArrayList<Byte>(cleaned.length * 5 / 8)
        var buffer = 0
        var bitsLeft = 0
        for (ch in cleaned) {
            val idx = BASE32_ALPHABET.indexOf(ch)
            if (idx < 0) continue
            buffer = (buffer shl 5) or idx
            bitsLeft += 5
            if (bitsLeft >= 8) {
                out.add(((buffer shr (bitsLeft - 8)) and 0xFF).toByte())
                bitsLeft -= 8
            }
        }
        return out.toByteArray()
    }
}
