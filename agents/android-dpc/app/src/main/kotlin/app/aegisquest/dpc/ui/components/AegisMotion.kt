package app.aegisquest.dpc.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.animateIntAsState
import androidx.compose.animation.core.keyframes
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput

/**
 * Tactile press scale micro-interaction (0.97f with medium-bouncy spring).
 * Reads animated scale strictly inside [graphicsLayer] so Layout/Composition
 * are skipped during animation frames.
 */
@Composable
fun Modifier.aegisPressScale(
    enabled: Boolean = true,
    pressedScale: Float = 0.97f,
): Modifier {
    if (!enabled) return this
    var isPressed by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(
        targetValue = if (isPressed) pressedScale else 1f,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioMediumBouncy,
            stiffness = Spring.StiffnessMedium,
        ),
        label = "aegisPressScale",
    )
    return this
        .pointerInput(enabled) {
            awaitEachGesture {
                awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
                isPressed = true
                waitForUpOrCancellation(pass = PointerEventPass.Initial)
                isPressed = false
            }
        }
        .graphicsLayer {
            scaleX = scale
            scaleY = scale
        }
}

/**
 * Smooth 220ms integer counter roll for Coins / Time Gems / XP readouts.
 * Do NOT use on 1-second live countdown timers.
 */
@Composable
fun animatedCounterInt(
    target: Int,
    durationMs: Int = 220,
): Int {
    val animated by animateIntAsState(
        targetValue = target,
        animationSpec = tween(durationMillis = durationMs),
        label = "aegisCounter",
    )
    return animated
}

/**
 * Horizontal shake feedback (280ms) for validation / auth errors.
 * Evaluated inside [graphicsLayer] to avoid recomposition overhead.
 */
@Composable
fun Modifier.aegisErrorShake(
    triggerKey: Int,
): Modifier {
    val offsetX = remember { Animatable(0f) }
    LaunchedEffect(triggerKey) {
        if (triggerKey > 0) {
            offsetX.snapTo(0f)
            offsetX.animateTo(
                targetValue = 0f,
                animationSpec = keyframes {
                    durationMillis = 280
                    -10f at 40
                    10f at 90
                    -8f at 140
                    8f at 190
                    -4f at 235
                    0f at 280
                },
            )
        }
    }
    return this.graphicsLayer {
        translationX = offsetX.value
    }
}

/**
 * Postel's Law: forgivingly normalizes user-entered domain names.
 * Strips whitespace, scheme (http/https), leading "www.", path/query/hash,
 * port, and trailing dots, returning lowercase hostname.
 */
fun normalizeDomainInput(raw: String): String {
    var cleaned = raw.trim().lowercase()
    if (cleaned.isEmpty()) return ""
    cleaned = cleaned
        .removePrefix("https://")
        .removePrefix("http://")
    // Also strip any other scheme like "ftp://"
    val schemeIdx = cleaned.indexOf("://")
    if (schemeIdx >= 0) {
        cleaned = cleaned.substring(schemeIdx + 3)
    }
    cleaned = cleaned
        .substringBefore("/")
        .substringBefore("?")
        .substringBefore("#")
        .substringBefore(":")
        .trim()
        .trim('.')
    if (cleaned.startsWith("www.")) {
        cleaned = cleaned.removePrefix("www.")
    }
    return cleaned.trim().trim('.')
}

/**
 * Formats a timestamp into a calm, human-friendly Slovak relative string.
 */
fun formatRelativeTimeSk(
    timestampMs: Long,
    nowMs: Long = System.currentTimeMillis(),
): String {
    if (timestampMs <= 0L) return "Nikdy"
    val diffSec = ((nowMs - timestampMs) / 1_000L).coerceAtLeast(0L)
    return when {
        diffSec < 60L -> "Práve teraz"
        diffSec < 3_600L -> "Pred ${diffSec / 60L} min"
        diffSec < 86_400L -> "Pred ${diffSec / 3_600L} h"
        diffSec < 172_800L -> "Včera"
        else -> "Pred ${diffSec / 86_400L} dňami"
    }
}
