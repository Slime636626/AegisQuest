package app.aegisquest.dpc

import app.aegisquest.dpc.bridge.AndroidWebViewBridge
import app.aegisquest.dpc.guard.ProtectionTier
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AndroidWebViewBridgeTest {

    @Test
    fun `buildStatusJson emits complete bridge status payload`() {
        val raw = AndroidWebViewBridge.buildStatusJson(
            tier = ProtectionTier.STANDARD_GUARD,
            remainingPoolSec = 3600L,
            policyVersion = 7L,
            vpnActive = true,
            vpnBlockedCount = 12L,
            vpnForwardedCount = 48L,
            activeRestrictionCount = 5,
            tamperCount = 1,
            enrolled = true,
            deviceId = "dev-android-1",
        )
        val obj = JSONObject(raw)
        assertTrue(obj.getBoolean("ok"))
        assertEquals("android", obj.getString("platform"))
        assertEquals("android-webview", obj.getString("transport"))
        assertEquals("STANDARD_GUARD", obj.getString("protectionTier"))
        assertEquals(3600L, obj.getLong("remainingPoolSec"))
        assertEquals(7L, obj.getLong("policyVersion"))
        assertTrue(obj.getBoolean("vpnActive"))
        assertEquals(12L, obj.getLong("vpnBlockedCount"))
        assertEquals(48L, obj.getLong("vpnForwardedCount"))
        assertEquals(5, obj.getInt("activeRestrictionCount"))
        assertEquals(1, obj.getInt("tamperCount"))
        assertTrue(obj.getBoolean("enrolled"))
        assertEquals("dev-android-1", obj.getString("deviceId"))
    }

    @Test
    fun `isPackageAllowedToLaunch blocks restricted packages and blanks`() {
        val blocked = setOf("com.zhiliaoapp.musically", "com.google.android.youtube")
        assertFalse(AndroidWebViewBridge.isPackageAllowedToLaunch("", blocked))
        assertFalse(AndroidWebViewBridge.isPackageAllowedToLaunch("com.zhiliaoapp.musically", blocked))
        assertFalse(AndroidWebViewBridge.isPackageAllowedToLaunch("COM.GOOGLE.ANDROID.YOUTUBE", blocked))
        assertTrue(AndroidWebViewBridge.isPackageAllowedToLaunch("org.khanacademy.android", blocked))
    }
}
