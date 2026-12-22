package app.aegisquest.dpc.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val NordicCarbon = Color(0xFF141413)
val NordicSurface = Color(0xFF1E1E1C)
val NordicBorder = Color(0xFF2E2E2B)
val NordicGold = Color(0xFFEAB308)
val NordicCream = Color(0xFFF5F5F0)
val NordicMuted = Color(0xFFA8A8A0)
val NordicDanger = Color(0xFFEF4444)
val NordicSuccess = Color(0xFF22C55E)

private val AegisDarkColors = darkColorScheme(
    primary = NordicGold,
    onPrimary = NordicCarbon,
    background = NordicCarbon,
    onBackground = NordicCream,
    surface = NordicSurface,
    onSurface = NordicCream,
    surfaceVariant = NordicBorder,
    onSurfaceVariant = NordicMuted,
    error = NordicDanger,
)

@Composable
fun AegisQuestTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = AegisDarkColors,
        content = content,
    )
}
