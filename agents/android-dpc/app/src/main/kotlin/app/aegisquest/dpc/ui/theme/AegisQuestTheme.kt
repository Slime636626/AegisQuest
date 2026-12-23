package app.aegisquest.dpc.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// Nordic Carbon & Gold Production Palette
val NordicCarbon = Color(0xFF141413)
val NordicSurface = Color(0xFF20201E)
val NordicSurfaceElevated = Color(0xFF292926)
val NordicBorder = Color(0xFF34342F)
val NordicGold = Color(0xFFEAB308)
val NordicGoldBright = Color(0xFFFACC15)
val NordicPurple = Color(0xFFC084FC)
val NordicOrange = Color(0xFFF97316)
val NordicCream = Color(0xFFF5F5F0)
val NordicMuted = Color(0xFFA8A8A0)
val NordicDanger = Color(0xFFEF4444)
val NordicSuccess = Color(0xFF22C55E)

private val AegisDarkColors = darkColorScheme(
    primary = NordicGold,
    onPrimary = NordicCarbon,
    secondary = NordicPurple,
    onSecondary = NordicCarbon,
    tertiary = NordicOrange,
    onTertiary = NordicCarbon,
    background = NordicCarbon,
    onBackground = NordicCream,
    surface = NordicSurface,
    onSurface = NordicCream,
    surfaceVariant = NordicSurfaceElevated,
    onSurfaceVariant = NordicMuted,
    outline = NordicBorder,
    error = NordicDanger,
    onError = NordicCream,
)

@Composable
fun AegisQuestTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = AegisDarkColors,
        content = content,
    )
}
