package app.aegisquest.dpc

import app.aegisquest.dpc.ui.theme.ThemePreference
import app.aegisquest.dpc.ui.theme.resolveDarkTheme
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ThemePreferenceTest {

    @Test
    fun `resolveDarkTheme follows system when preference is SYSTEM`() {
        assertTrue(resolveDarkTheme(ThemePreference.SYSTEM, systemInDarkTheme = true))
        assertFalse(resolveDarkTheme(ThemePreference.SYSTEM, systemInDarkTheme = false))
    }

    @Test
    fun `resolveDarkTheme honors explicit LIGHT and DARK overrides`() {
        assertFalse(resolveDarkTheme(ThemePreference.LIGHT, systemInDarkTheme = true))
        assertFalse(resolveDarkTheme(ThemePreference.LIGHT, systemInDarkTheme = false))
        assertTrue(resolveDarkTheme(ThemePreference.DARK, systemInDarkTheme = true))
        assertTrue(resolveDarkTheme(ThemePreference.DARK, systemInDarkTheme = false))
    }
}
