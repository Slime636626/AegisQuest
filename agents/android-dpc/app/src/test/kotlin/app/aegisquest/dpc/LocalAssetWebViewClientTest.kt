package app.aegisquest.dpc

import app.aegisquest.dpc.bridge.LocalAssetWebViewClient
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class LocalAssetWebViewClientTest {

    @Test
    fun `resolveAssetPath maps root and asset paths safely`() {
        assertEquals("child-launcher/index.html", LocalAssetWebViewClient.resolveAssetPath("/"))
        assertEquals("child-launcher/index.html", LocalAssetWebViewClient.resolveAssetPath(""))
        assertEquals("child-launcher/index.html", LocalAssetWebViewClient.resolveAssetPath("/index.html"))
        assertEquals(
            "child-launcher/assets/index-abc.js",
            LocalAssetWebViewClient.resolveAssetPath("/assets/index-abc.js?v=1"),
        )
        assertNull(LocalAssetWebViewClient.resolveAssetPath("/../secret"))
        assertNull(LocalAssetWebViewClient.resolveAssetPath("/assets/%2e%2e/secret"))
        assertNull(LocalAssetWebViewClient.resolveAssetPath("/assets\\evil.js"))
    }

    @Test
    fun `guessMimeType returns exact web MIME types`() {
        assertEquals("text/html", LocalAssetWebViewClient.guessMimeType("child-launcher/index.html"))
        assertEquals("application/javascript", LocalAssetWebViewClient.guessMimeType("child-launcher/assets/app.js"))
        assertEquals("text/css", LocalAssetWebViewClient.guessMimeType("child-launcher/assets/app.css"))
        assertEquals("image/svg+xml", LocalAssetWebViewClient.guessMimeType("child-launcher/logo.svg"))
        assertEquals("application/json", LocalAssetWebViewClient.guessMimeType("child-launcher/manifest.json"))
        assertEquals("image/png", LocalAssetWebViewClient.guessMimeType("child-launcher/icon.png"))
        assertEquals(true, LocalAssetWebViewClient.isIgnoredFaviconRequest("/favicon.ico"))
        assertEquals(true, LocalAssetWebViewClient.isIgnoredFaviconRequest("/favicon.ico?v=1"))
        assertEquals(false, LocalAssetWebViewClient.isIgnoredFaviconRequest("/index.html"))
    }
}
