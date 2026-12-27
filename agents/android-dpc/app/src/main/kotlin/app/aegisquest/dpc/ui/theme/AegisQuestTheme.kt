package app.aegisquest.dpc.ui.theme

import android.app.Activity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat

enum class ThemePreference {
    SYSTEM,
    LIGHT,
    DARK,
}

fun resolveDarkTheme(
    preference: ThemePreference,
    systemInDarkTheme: Boolean,
): Boolean = when (preference) {
    ThemePreference.SYSTEM -> systemInDarkTheme
    ThemePreference.LIGHT -> false
    ThemePreference.DARK -> true
}

data class AegisColorPalette(
    val carbon: Color,
    val surface: Color,
    val surfaceElevated: Color,
    val border: Color,
    val gold: Color,
    val goldBright: Color,
    val purple: Color,
    val orange: Color,
    val cream: Color,
    val muted: Color,
    val danger: Color,
    val success: Color,
)

// Nordic Carbon & Gold Dark Palette
val DarkAegisPalette = AegisColorPalette(
    carbon = Color(0xFF141413),
    surface = Color(0xFF20201E),
    surfaceElevated = Color(0xFF292926),
    border = Color(0xFF34342F),
    gold = Color(0xFFEAB308),
    goldBright = Color(0xFFFACC15),
    purple = Color(0xFFC084FC),
    orange = Color(0xFFF97316),
    cream = Color(0xFFF5F5F0),
    muted = Color(0xFFA8A8A0),
    danger = Color(0xFFEF4444),
    success = Color(0xFF22C55E),
)

// Nordic Warm Paper & Gold Light Palette
val LightAegisPalette = AegisColorPalette(
    carbon = Color(0xFFF7F6F2),
    surface = Color(0xFFFFFFFF),
    surfaceElevated = Color(0xFFEFEDE7),
    border = Color(0xFFDDD9CE),
    gold = Color(0xFFCA8A04),
    goldBright = Color(0xFFA16207),
    purple = Color(0xFF7E22CE),
    orange = Color(0xFFC2410C),
    cream = Color(0xFF141413),
    muted = Color(0xFF57564F),
    danger = Color(0xFFDC2626),
    success = Color(0xFF15803D),
)

val LocalAegisColors = staticCompositionLocalOf { DarkAegisPalette }

// Theme-aware semantic getters so every existing screen adapts live to Dark / Light / System
val NordicCarbon: Color
    @Composable
    @ReadOnlyComposable
    get() = LocalAegisColors.current.carbon

val NordicSurface: Color
    @Composable
    @ReadOnlyComposable
    get() = LocalAegisColors.current.surface

val NordicSurfaceElevated: Color
    @Composable
    @ReadOnlyComposable
    get() = LocalAegisColors.current.surfaceElevated

val NordicBorder: Color
    @Composable
    @ReadOnlyComposable
    get() = LocalAegisColors.current.border

val NordicGold: Color
    @Composable
    @ReadOnlyComposable
    get() = LocalAegisColors.current.gold

val NordicGoldBright: Color
    @Composable
    @ReadOnlyComposable
    get() = LocalAegisColors.current.goldBright

val NordicPurple: Color
    @Composable
    @ReadOnlyComposable
    get() = LocalAegisColors.current.purple

val NordicOrange: Color
    @Composable
    @ReadOnlyComposable
    get() = LocalAegisColors.current.orange

val NordicCream: Color
    @Composable
    @ReadOnlyComposable
    get() = LocalAegisColors.current.cream

val NordicMuted: Color
    @Composable
    @ReadOnlyComposable
    get() = LocalAegisColors.current.muted

val NordicDanger: Color
    @Composable
    @ReadOnlyComposable
    get() = LocalAegisColors.current.danger

val NordicSuccess: Color
    @Composable
    @ReadOnlyComposable
    get() = LocalAegisColors.current.success

private val AegisDarkColors = darkColorScheme(
    primary = DarkAegisPalette.gold,
    onPrimary = DarkAegisPalette.carbon,
    secondary = DarkAegisPalette.purple,
    onSecondary = DarkAegisPalette.carbon,
    tertiary = DarkAegisPalette.orange,
    onTertiary = DarkAegisPalette.carbon,
    background = DarkAegisPalette.carbon,
    onBackground = DarkAegisPalette.cream,
    surface = DarkAegisPalette.surface,
    onSurface = DarkAegisPalette.cream,
    surfaceVariant = DarkAegisPalette.surfaceElevated,
    onSurfaceVariant = DarkAegisPalette.muted,
    outline = DarkAegisPalette.border,
    error = DarkAegisPalette.danger,
    onError = DarkAegisPalette.cream,
)

private val AegisLightColors = lightColorScheme(
    primary = LightAegisPalette.gold,
    onPrimary = Color(0xFFFFFFFF),
    secondary = LightAegisPalette.purple,
    onSecondary = Color(0xFFFFFFFF),
    tertiary = LightAegisPalette.orange,
    onTertiary = Color(0xFFFFFFFF),
    background = LightAegisPalette.carbon,
    onBackground = LightAegisPalette.cream,
    surface = LightAegisPalette.surface,
    onSurface = LightAegisPalette.cream,
    surfaceVariant = LightAegisPalette.surfaceElevated,
    onSurfaceVariant = LightAegisPalette.muted,
    outline = LightAegisPalette.border,
    error = LightAegisPalette.danger,
    onError = Color(0xFFFFFFFF),
)

@Composable
fun AegisQuestTheme(
    themePreference: ThemePreference = ThemePreference.SYSTEM,
    content: @Composable () -> Unit,
) {
    val useDark = resolveDarkTheme(themePreference, isSystemInDarkTheme())
    val palette = if (useDark) DarkAegisPalette else LightAegisPalette
    val colorScheme = if (useDark) AegisDarkColors else AegisLightColors

    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as? Activity)?.window
            if (window != null) {
                @Suppress("DEPRECATION")
                window.statusBarColor = palette.carbon.toArgb()
                @Suppress("DEPRECATION")
                window.navigationBarColor = palette.surface.toArgb()
                val controller = WindowCompat.getInsetsController(window, view)
                controller.isAppearanceLightStatusBars = !useDark
                controller.isAppearanceLightNavigationBars = !useDark
            }
        }
    }

    CompositionLocalProvider(LocalAegisColors provides palette) {
        MaterialTheme(
            colorScheme = colorScheme,
            content = content,
        )
    }
}
