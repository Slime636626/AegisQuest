package app.aegisquest.dpc.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.aegisquest.dpc.ui.theme.NordicCarbon
import app.aegisquest.dpc.ui.theme.NordicGold
import app.aegisquest.dpc.ui.theme.NordicGoldBright

/**
 * Unified high-craft Nordic Carbon & Gold geometric AegisQuest Shield emblem.
 */
@Composable
fun AegisBrandCrest(
    modifier: Modifier = Modifier,
    size: Dp = 64.dp,
    accentColor: Color = NordicGold,
) {
    val carbon = NordicCarbon
    val goldBright = NordicGoldBright
    Canvas(modifier = modifier.size(size)) {
        val w = this.size.width
        val h = this.size.height

        // Outer shield silhouette
        val shield = Path().apply {
            moveTo(w * 0.50f, h * 0.06f)
            lineTo(w * 0.88f, h * 0.22f)
            cubicTo(w * 0.88f, h * 0.58f, w * 0.72f, h * 0.82f, w * 0.50f, h * 0.94f)
            cubicTo(w * 0.28f, h * 0.82f, w * 0.12f, h * 0.58f, w * 0.12f, h * 0.22f)
            close()
        }

        drawPath(
            path = shield,
            brush = Brush.verticalGradient(
                colors = listOf(accentColor.copy(alpha = 0.28f), carbon),
            ),
        )
        drawPath(
            path = shield,
            brush = Brush.linearGradient(
                colors = listOf(goldBright, accentColor),
                start = Offset(0f, 0f),
                end = Offset(w, h),
            ),
            style = Stroke(width = w * 0.055f),
        )

        // Inner geometric A-diamond emblem
        val inner = Path().apply {
            moveTo(w * 0.50f, h * 0.24f)
            lineTo(w * 0.68f, h * 0.66f)
            lineTo(w * 0.58f, h * 0.66f)
            lineTo(w * 0.50f, h * 0.45f)
            lineTo(w * 0.42f, h * 0.66f)
            lineTo(w * 0.32f, h * 0.66f)
            close()
        }
        drawPath(path = inner, color = goldBright)
        drawCircle(
            color = accentColor,
            radius = w * 0.05f,
            center = Offset(w * 0.50f, h * 0.62f),
        )
    }
}
