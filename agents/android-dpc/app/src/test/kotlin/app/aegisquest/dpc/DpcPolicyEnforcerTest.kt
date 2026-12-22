package app.aegisquest.dpc

import android.os.UserManager
import app.aegisquest.dpc.dpc.DpcHardeningSpec
import app.aegisquest.dpc.location.GeofenceEvaluator
import app.aegisquest.dpc.location.GeofenceZone
import app.aegisquest.dpc.location.LocationSample
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DpcPolicyEnforcerTest {

    @Test
    fun `hardening spec contains all mandatory DISALLOW restrictions and protections`() {
        val spec = DpcHardeningSpec()
        val expectedRestrictions = setOf(
            UserManager.DISALLOW_INSTALL_APPS,
            UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES_GLOBALLY,
            UserManager.DISALLOW_ADD_USER,
            UserManager.DISALLOW_ADD_MANAGED_PROFILE,
            UserManager.DISALLOW_SAFE_BOOT,
            UserManager.DISALLOW_FACTORY_RESET,
            UserManager.DISALLOW_DEBUGGING_FEATURES,
            UserManager.DISALLOW_CONFIG_VPN,
            UserManager.DISALLOW_CONFIG_PRIVATE_DNS,
            UserManager.DISALLOW_CONFIG_DATE_TIME,
            UserManager.DISALLOW_APPS_CONTROL,
        )
        assertTrue(spec.userRestrictions.containsAll(expectedRestrictions))
        assertTrue(spec.uninstallBlockedPackages.contains("app.aegisquest.dpc"))
        assertTrue(spec.uninstallBlockedPackages.contains("app.aegisquest.launcher"))
        assertEquals("app.aegisquest.dpc", spec.alwaysOnVpnPackage)
        assertTrue(spec.alwaysOnVpnLockdown)
        assertTrue(spec.autoTimeRequired)
        assertEquals("app.aegisquest.launcher", spec.persistentHomePackage)

        val prod = DpcHardeningSpec.PRODUCTION_HARDENED
        assertTrue(prod.effectiveRestrictions().contains(UserManager.DISALLOW_DEBUGGING_FEATURES))

        val emuTest = DpcHardeningSpec.forEmulatorTest()
        assertFalse(emuTest.effectiveRestrictions().contains(UserManager.DISALLOW_DEBUGGING_FEATURES))
        assertTrue(emuTest.effectiveRestrictions().contains(UserManager.DISALLOW_APPS_CONTROL))
        assertTrue(emuTest.effectiveRestrictions().contains(UserManager.DISALLOW_CONFIG_DATE_TIME))
    }

    @Test
    fun `geofence evaluator detects mock location tamper and applies hysteresis`() {
        val home = GeofenceZone(
            id = "zone-home",
            name = "Home",
            latitude = 59.3293,
            longitude = 18.0686,
            radiusMeters = 100.0,
            hysteresisMeters = 25.0,
        )
        val realInside = LocationSample(59.3293, 18.0686, 10f, isMock = false, timestampMs = 1_000L)
        val insideEval = GeofenceEvaluator.evaluate(realInside, home)
        assertTrue(insideEval.inside)
        assertFalse(insideEval.tamperDetected)

        val mocked = realInside.copy(isMock = true)
        val mockEval = GeofenceEvaluator.evaluate(mocked, home)
        assertFalse(mockEval.inside)
        assertTrue(mockEval.tamperDetected)
        assertEquals("MOCK_LOCATION_DETECTED", mockEval.tamperReason)
    }
}
