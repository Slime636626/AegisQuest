package app.aegisquest.dpc.ui.theme

import android.app.Activity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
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
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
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
    val surfaceLowest: Color,
    val surfaceLow: Color,
    val surface: Color,
    val surfaceSubtle: Color,
    val surfaceHigh: Color,
    val hairline: Color,
    val inkPrimary: Color,
    val inkSecondary: Color,
    val inkMuted: Color,
    val inkFaint: Color,
    val gold: Color,
    val goldBright: Color,
    val purple: Color,
    val orange: Color,
    val danger: Color,
    val success: Color,
) {
    // Backward-compatible semantic aliases
    val carbon: Color get() = surfaceLowest
    val surfaceElevated: Color get() = surfaceHigh
    val border: Color get() = hairline
    val cream: Color get() = inkPrimary
    val muted: Color get() = inkMuted
}

// Dark Mode — Nordic Carbon & Gold (4-level tonal ladder, ZERO dark navy)
val DarkAegisPalette = AegisColorPalette(
    surfaceLowest = Color(0xFF111110),
    surfaceLow = Color(0xFF161614),
    surface = Color(0xFF1C1C1A),
    surfaceSubtle = Color(0xFF242421),
    surfaceHigh = Color(0xFF2B2B27),
    hairline = Color(0x14FFFFFF), // ~7.8% white hairline
    inkPrimary = Color(0xFFF5F5F0),
    inkSecondary = Color(0xFFB8B8B0),
    inkMuted = Color(0xFF86867E),
    inkFaint = Color(0xFF5C5C55),
    gold = Color(0xFFEAB308),
    goldBright = Color(0xFFFACC15),
    purple = Color(0xFFF59E0B), // Warm Nordic Amber (replaces purple)
    orange = Color(0xFFF97316),
    danger = Color(0xFFEF4444),
    success = Color(0xFF22C55E),
)

// Light Mode — Nordic Warm Paper & Gold (4-level tonal ladder)
val LightAegisPalette = AegisColorPalette(
    surfaceLowest = Color(0xFFF5F4F0),
    surfaceLow = Color(0xFFEFECE6),
    surface = Color(0xFFFFFFFF),
    surfaceSubtle = Color(0xFFF2F0EA),
    surfaceHigh = Color(0xFFE9E6DE),
    hairline = Color(0x16141413), // ~8.6% carbon hairline
    inkPrimary = Color(0xFF141413),
    inkSecondary = Color(0xFF42413C),
    inkMuted = Color(0xFF6E6D66),
    inkFaint = Color(0xFF9B9990),
    gold = Color(0xFFCA8A04),
    goldBright = Color(0xFFA16207),
    purple = Color(0xFFB45309), // Warm Nordic Bronze (replaces purple)
    orange = Color(0xFFC2410C),
    danger = Color(0xFFDC2626),
    success = Color(0xFF15803D),
)

val AegisTypography = Typography(
    displayLarge = TextStyle(
        fontSize = 32.sp,
        lineHeight = 38.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = (-0.9).sp,
    ),
    headlineLarge = TextStyle(
        fontSize = 28.sp,
        lineHeight = 34.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = (-0.7).sp,
    ),
    headlineSmall = TextStyle(
        fontSize = 20.sp,
        lineHeight = 26.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = (-0.4).sp,
    ),
    titleLarge = TextStyle(
        fontSize = 18.sp,
        lineHeight = 24.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = (-0.3).sp,
    ),
    titleMedium = TextStyle(
        fontSize = 16.sp,
        lineHeight = 22.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = (-0.2).sp,
    ),
    titleSmall = TextStyle(
        fontSize = 14.sp,
        lineHeight = 20.sp,
        fontWeight = FontWeight.SemiBold,
    ),
    bodyLarge = TextStyle(
        fontSize = 15.sp,
        lineHeight = 22.sp,
        fontWeight = FontWeight.Normal,
    ),
    bodyMedium = TextStyle(
        fontSize = 14.sp,
        lineHeight = 20.sp,
        fontWeight = FontWeight.Normal,
    ),
    bodySmall = TextStyle(
        fontSize = 13.sp,
        lineHeight = 18.sp,
        fontWeight = FontWeight.Normal,
    ),
    labelLarge = TextStyle(
        fontSize = 13.sp,
        lineHeight = 18.sp,
        fontWeight = FontWeight.SemiBold,
    ),
    labelMedium = TextStyle(
        fontSize = 12.sp,
        lineHeight = 16.sp,
        fontWeight = FontWeight.SemiBold,
    ),
    labelSmall = TextStyle(
        fontSize = 11.sp,
        lineHeight = 14.sp,
        fontWeight = FontWeight.Normal,
    ),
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
    onPrimary = Color(0xFF141413),
    primaryContainer = Color(0x21EAB308),
    onPrimaryContainer = DarkAegisPalette.goldBright,
    secondary = DarkAegisPalette.purple,
    onSecondary = Color(0xFF141413),
    tertiary = DarkAegisPalette.orange,
    onTertiary = Color(0xFF141413),
    background = DarkAegisPalette.surfaceLowest,
    onBackground = DarkAegisPalette.inkPrimary,
    surface = DarkAegisPalette.surface,
    onSurface = DarkAegisPalette.inkPrimary,
    surfaceVariant = DarkAegisPalette.surfaceHigh,
    onSurfaceVariant = DarkAegisPalette.inkSecondary,
    surfaceContainerLowest = DarkAegisPalette.surfaceLowest,
    surfaceContainerLow = DarkAegisPalette.surfaceLow,
    surfaceContainer = DarkAegisPalette.surface,
    surfaceContainerHigh = DarkAegisPalette.surfaceSubtle,
    surfaceContainerHighest = DarkAegisPalette.surfaceHigh,
    outline = DarkAegisPalette.inkMuted,
    outlineVariant = DarkAegisPalette.hairline,
    error = DarkAegisPalette.danger,
    onError = DarkAegisPalette.inkPrimary,
)

private val AegisLightColors = lightColorScheme(
    primary = LightAegisPalette.gold,
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0x1FCA8A04),
    onPrimaryContainer = LightAegisPalette.goldBright,
    secondary = LightAegisPalette.purple,
    onSecondary = Color(0xFFFFFFFF),
    tertiary = LightAegisPalette.orange,
    onTertiary = Color(0xFFFFFFFF),
    background = LightAegisPalette.surfaceLowest,
    onBackground = LightAegisPalette.inkPrimary,
    surface = LightAegisPalette.surface,
    onSurface = LightAegisPalette.inkPrimary,
    surfaceVariant = LightAegisPalette.surfaceHigh,
    onSurfaceVariant = LightAegisPalette.inkSecondary,
    surfaceContainerLowest = LightAegisPalette.surfaceLowest,
    surfaceContainerLow = LightAegisPalette.surfaceLow,
    surfaceContainer = LightAegisPalette.surface,
    surfaceContainerHigh = LightAegisPalette.surfaceSubtle,
    surfaceContainerHighest = LightAegisPalette.surfaceHigh,
    outline = LightAegisPalette.inkMuted,
    outlineVariant = LightAegisPalette.hairline,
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
                window.statusBarColor = palette.surfaceLowest.toArgb()
                @Suppress("DEPRECATION")
                window.navigationBarColor = palette.surfaceLow.toArgb()
                val controller = WindowCompat.getInsetsController(window, view)
                controller.isAppearanceLightStatusBars = !useDark
                controller.isAppearanceLightNavigationBars = !useDark
            }
        }
    }

    CompositionLocalProvider(LocalAegisColors provides palette) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = AegisTypography,
            content = content,
        )
    }
}
