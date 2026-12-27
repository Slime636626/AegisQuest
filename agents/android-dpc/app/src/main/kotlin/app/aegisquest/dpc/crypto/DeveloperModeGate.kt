package app.aegisquest.dpc.crypto

import java.security.MessageDigest

/**
 * Hidden, salted SHA-256 gated Developer Mode unlock logic.
 * - ZERO plaintext passkey stored anywhere in source code.
 * - 7 taps within 5 seconds on the version footer opens the unlock dialog.
 * - 5 consecutive failed attempts trigger a 60-second lockout.
 */
object DeveloperModeGate {
    const val SALT = "aegisquest-dev-v1:"
    const val DEFAULT_PASSKEY_HASH =
        "6dc3c2208eb15bd473f72163a9828d6eb74209e7e059cccc80a61975b1c28efb"
    const val REQUIRED_TAPS = 7
    const val TAP_WINDOW_MS = 5_000L
    const val MAX_FAILED_ATTEMPTS = 5
    const val LOCKOUT_DURATION_MS = 60_000L

    fun hashPasskey(passkey: String): String {
        val normalized = SALT + passkey.trim()
        val digest = MessageDigest.getInstance("SHA-256")
            .digest(normalized.toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it) }
    }

    fun constantTimeEquals(a: String, b: String): Boolean {
        val bytesA = a.lowercase().toByteArray(Charsets.UTF_8)
        val bytesB = b.lowercase().toByteArray(Charsets.UTF_8)
        if (bytesA.size != bytesB.size) return false
        var diff = 0
        for (i in bytesA.indices) {
            diff = diff or (bytesA[i].toInt() xor bytesB[i].toInt())
        }
        return diff == 0
    }

    fun resolveExpectedHash(overrideHash: String?): String {
        val trimmed = overrideHash?.trim().orEmpty()
        return if (trimmed.length == 64 && trimmed.all { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }) {
            trimmed.lowercase()
        } else {
            DEFAULT_PASSKEY_HASH
        }
    }
}

class TapUnlockDetector(
    private val requiredTaps: Int = DeveloperModeGate.REQUIRED_TAPS,
    private val windowMs: Long = DeveloperModeGate.TAP_WINDOW_MS,
) {
    private var tapCount = 0
    private var windowStartMs = 0L

    fun registerTap(nowMs: Long): Boolean {
        if (tapCount == 0 || nowMs - windowStartMs > windowMs || nowMs < windowStartMs) {
            windowStartMs = nowMs
            tapCount = 1
        } else {
            tapCount += 1
        }
        if (tapCount >= requiredTaps) {
            reset()
            return true
        }
        return false
    }

    fun reset() {
        tapCount = 0
        windowStartMs = 0L
    }
}

sealed interface UnlockResult {
    data object Unlocked : UnlockResult
    data class Invalid(val attemptsRemaining: Int) : UnlockResult
    data class LockedOut(val remainingSeconds: Long) : UnlockResult
}

class UnlockAttemptGuard(
    private val maxAttempts: Int = DeveloperModeGate.MAX_FAILED_ATTEMPTS,
    private val lockoutMs: Long = DeveloperModeGate.LOCKOUT_DURATION_MS,
) {
    private var failedAttempts = 0
    private var lockedUntilMs = 0L

    fun remainingLockoutSeconds(nowMs: Long): Long {
        val diff = lockedUntilMs - nowMs
        if (diff <= 0L) return 0L
        return ((diff + 999L) / 1_000L).coerceAtLeast(1L)
    }

    fun verify(
        input: String,
        expectedHash: String = DeveloperModeGate.DEFAULT_PASSKEY_HASH,
        nowMs: Long = System.currentTimeMillis(),
    ): UnlockResult {
        val lockedSecs = remainingLockoutSeconds(nowMs)
        if (lockedSecs > 0L) {
            return UnlockResult.LockedOut(lockedSecs)
        }
        if (lockedUntilMs > 0L && nowMs >= lockedUntilMs) {
            lockedUntilMs = 0L
            failedAttempts = 0
        }

        val candidateHash = DeveloperModeGate.hashPasskey(input)
        val normalizedExpected = DeveloperModeGate.resolveExpectedHash(expectedHash)
        return if (DeveloperModeGate.constantTimeEquals(candidateHash, normalizedExpected)) {
            failedAttempts = 0
            lockedUntilMs = 0L
            UnlockResult.Unlocked
        } else {
            failedAttempts += 1
            if (failedAttempts >= maxAttempts) {
                lockedUntilMs = nowMs + lockoutMs
                UnlockResult.LockedOut((lockoutMs + 999L) / 1_000L)
            } else {
                UnlockResult.Invalid(maxAttempts - failedAttempts)
            }
        }
    }

    fun reset() {
        failedAttempts = 0
        lockedUntilMs = 0L
    }
}
