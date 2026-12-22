package app.aegisquest.dpc.dpc

import android.app.admin.DeviceAdminReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.util.Log
import app.aegisquest.dpc.engine.AndroidSystemClockSource
import app.aegisquest.dpc.engine.MonotonicLeaseStore
import app.aegisquest.dpc.engine.SharedPrefsLedgerPersistence

/**
 * Device Admin & Device Owner entry point for AegisQuest DPC.
 * Handles provisioning callbacks and the AC-07 test broadcast ACTION_APPLY_TEST_POLICY.
 */
class AegisQuestDeviceAdminReceiver : DeviceAdminReceiver() {

    override fun onEnabled(context: Context, intent: Intent) {
        super.onEnabled(context, intent)
        Log.i(TAG, "Device admin enabled; checking Device Owner status")
        val enforcer = DpcPolicyEnforcer(context)
        if (enforcer.isDeviceOwner()) {
            enforcer.applyFullHardening()
        }
    }

    override fun onProfileProvisioningComplete(context: Context, intent: Intent) {
        super.onProfileProvisioningComplete(context, intent)
        Log.i(TAG, "Profile provisioning complete; applying full Device Owner hardening")
        DpcPolicyEnforcer(context).applyFullHardening()
    }

    override fun onDisableRequested(context: Context, intent: Intent): CharSequence {
        val store = MonotonicLeaseStore(
            clock = AndroidSystemClockSource(),
            persistence = SharedPrefsLedgerPersistence(context),
        )
        store.recordTamperEvent("DEVICE_ADMIN_DISABLE_REQUESTED")
        return "AegisQuest protection requires a signed parent Break-Glass challenge to disable."
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_APPLY_TEST_POLICY) {
            Log.i(TAG, "Received ACTION_APPLY_TEST_POLICY")
            val report = DpcPolicyEnforcer(context).applyFullHardening()
            Log.i(
                TAG,
                "Test policy applied: deviceOwner=${report.isDeviceOwner}, " +
                    "restrictions=${report.appliedRestrictions.size}, " +
                    "uninstallBlocked=${report.uninstallBlocked.size}, " +
                    "alwaysOnVpn=${report.alwaysOnVpnSet}",
            )
        }
    }

    companion object {
        const val TAG = "AegisQuestDPC"
        const val ACTION_APPLY_TEST_POLICY = "app.aegisquest.dpc.ACTION_APPLY_TEST_POLICY"

        fun getComponentName(context: Context): ComponentName =
            ComponentName(context, AegisQuestDeviceAdminReceiver::class.java)
    }
}
