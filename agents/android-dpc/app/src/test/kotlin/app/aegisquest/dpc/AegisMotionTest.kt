package app.aegisquest.dpc

import app.aegisquest.dpc.ui.components.formatRelativeTimeSk
import app.aegisquest.dpc.ui.components.normalizeDomainInput
import org.junit.Assert.assertEquals
import org.junit.Test

class AegisMotionTest {

    @Test
    fun `normalizeDomainInput strips scheme, www, path, query, port, whitespace, and uppercase`() {
        assertEquals("example.com", normalizeDomainInput("  HTTPS://WWW.Example.COM/foo/bar?x=1#top  "))
        assertEquals("tiktok.com", normalizeDomainInput("http://www.tiktok.com/@user/video/123"))
        assertEquals("poki.com", normalizeDomainInput("  Poki.com:8080/games  "))
        assertEquals("youtube.com", normalizeDomainInput("www.youtube.com."))
        assertEquals("roblox.com", normalizeDomainInput("roblox.com"))
        assertEquals("", normalizeDomainInput("   "))
    }

    @Test
    fun `formatRelativeTimeSk formats recent, minutes, hours, yesterday, and older timestamps`() {
        val now = 1_760_000_000_000L
        assertEquals("Nikdy", formatRelativeTimeSk(0L, now))
        assertEquals("Práve teraz", formatRelativeTimeSk(now - 15_000L, now))
        assertEquals("Pred 5 min", formatRelativeTimeSk(now - 5 * 60_000L, now))
        assertEquals("Pred 3 h", formatRelativeTimeSk(now - 3 * 3_600_000L, now))
        assertEquals("Včera", formatRelativeTimeSk(now - 30 * 3_600_000L, now))
        assertEquals("Pred 4 dňami", formatRelativeTimeSk(now - 4 * 86_400_000L, now))
    }
}
