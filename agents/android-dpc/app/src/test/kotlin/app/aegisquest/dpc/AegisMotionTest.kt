package app.aegisquest.dpc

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
}
