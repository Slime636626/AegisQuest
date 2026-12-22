package app.aegisquest.dpc.bridge

import android.content.Context
import android.content.Intent
import android.webkit.JavascriptInterface
import app.aegisquest.dpc.dpc.DpcPolicyEnforcer
import app.aegisquest.dpc.engine.MonotonicLeaseStore
import app.aegisquest.dpc.guard.AegisQuestAccessibilityService
import app.aegisquest.dpc.guard.ProtectionTier
import app.aegisquest.dpc.vpn.AegisQuestVpnService
import org.json.JSONObject

/**
 * Embedded native bridge exposed as `window.AegisQuestAndroid` inside the
 * bundled Child Launcher WebView (`file:///android_asset/child-launcher/index.html`).
 */
class AndroidWebViewBridge(
    private val context: Context,
    private val enforcer: DpcPolicyEnforcer,
    private val leaseStore: MonotonicLeaseStore,
    private val tierProvider: () -> ProtectionTier,
    private val backendUrlProvider: () -> String = { "http://10.0.2.2:4000" },
    private val onOpenEnrollmentWizard: () -> Unit,
) {

    @JavascriptInterface
    fun getBackendUrl(): String = backendUrlProvider().ifBlank { "http://10.0.2.2:4000" }

    @JavascriptInterface
    fun getStatusJson(): String {
        val state = leaseStore.currentState()
        val remainingGlobal = (state.globalSharedPoolSec - state.globalSharedUsedSec).coerceAtLeast(0L)
        val remainingDevice = (state.deviceDailyCapSec - state.deviceDailyUsedSec).coerceAtLeast(0L)
        val remainingSec = when {
            state.globalSharedPoolSec > 0L && state.deviceDailyCapSec > 0L -> minOf(remainingGlobal, remainingDevice)
            state.globalSharedPoolSec > 0L -> remainingGlobal
            else -> remainingDevice
        }
        return buildStatusJson(
            tier = tierProvider(),
            remainingPoolSec = remainingSec,
            policyVersion = state.policyVersion,
            vpnActive = AegisQuestVpnService.isVpnActive.get(),
            vpnBlockedCount = AegisQuestVpnService.blockedCount.get(),
            vpnForwardedCount = AegisQuestVpnService.forwardedDnsCount.get(),
            activeRestrictionCount = enforcer.activeRestrictionCount(),
            tamperCount = state.tamperEvents.size,
            enrolled = state.enrolled,
            deviceId = state.deviceId.ifBlank { "unregistered" },
        )
    }

    @JavascriptInterface
    fun getProtectionTier(): String = tierProvider().name

    @JavascriptInterface
    fun launchApp(packageName: String): Boolean {
        val blocked = AegisQuestAccessibilityService.currentPolicy.blockedPackages
        if (!isPackageAllowedToLaunch(packageName, blocked)) {
            return false
        }
        val target = packageName.trim()
        val launchIntent = context.packageManager.getLaunchIntentForPackage(target) ?: return false
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return runCatching {
            context.startActivity(launchIntent)
            true
        }.getOrDefault(false)
    }

    @JavascriptInterface
    fun openEnrollmentWizard() {
        onOpenEnrollmentWizard()
    }

    companion object {
        fun isPackageAllowedToLaunch(
            packageName: String,
            blockedPackages: Set<String>,
        ): Boolean {
            val clean = packageName.trim().lowercase()
            if (clean.isEmpty()) return false
            return blockedPackages.none { it.equals(clean, ignoreCase = true) }
        }

        fun buildStatusJson(
            tier: ProtectionTier,
            remainingPoolSec: Long,
            policyVersion: Long,
            vpnActive: Boolean,
            vpnBlockedCount: Long,
            vpnForwardedCount: Long,
            activeRestrictionCount: Int,
            tamperCount: Int,
            enrolled: Boolean,
            deviceId: String,
        ): String = JSONObject().apply {
            put("ok", true)
            put("platform", "android")
            put("transport", "android-webview")
            put("protectionTier", tier.name)
            put("protectionTierLabel", tier.displayTitle)
            put("remainingPoolSec", remainingPoolSec.coerceAtLeast(0L))
            put("policyVersion", policyVersion)
            put("vpnActive", vpnActive)
            put("vpnBlockedCount", vpnBlockedCount)
            put("vpnForwardedCount", vpnForwardedCount)
            put("activeRestrictionCount", activeRestrictionCount)
            put("tamperCount", tamperCount)
            put("enrolled", enrolled)
            put("deviceId", deviceId)
        }.toString()
    }
}
