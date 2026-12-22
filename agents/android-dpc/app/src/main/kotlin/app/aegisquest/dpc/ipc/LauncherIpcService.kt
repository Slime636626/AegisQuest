package app.aegisquest.dpc.ipc

import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Binder
import android.os.IBinder
import android.os.Parcel
import app.aegisquest.dpc.dpc.DpcHardeningSpec
import app.aegisquest.dpc.dpc.DpcPolicyEnforcer
import app.aegisquest.dpc.engine.AndroidSystemClockSource
import app.aegisquest.dpc.engine.MonotonicLeaseStore
import app.aegisquest.dpc.engine.SharedPrefsLedgerPersistence

/**
 * Signature-verified Binder IPC service allowing the companion launcher
 * (app.aegisquest.launcher) to query enrollment, remaining budget, and tamper status.
 */
class LauncherIpcService : Service() {

    private val binder = object : Binder() {
        override fun onTransact(code: Int, data: Parcel, reply: Parcel?, flags: Int): Boolean {
            if (!isCallerAuthorized(getCallingUid())) {
                throw SecurityException("Caller is not an authorized AegisQuest launcher signature")
            }
            return when (code) {
                TX_GET_STATUS_JSON -> {
                    val store = MonotonicLeaseStore(
                        clock = AndroidSystemClockSource(),
                        persistence = SharedPrefsLedgerPersistence(this@LauncherIpcService),
                    )
                    val enforcer = DpcPolicyEnforcer(this@LauncherIpcService)
                    val payload = store.buildReconnectSyncPayload().apply {
                        put("deviceOwner", enforcer.isDeviceOwner())
                        put("enrolled", store.currentState().enrolled)
                    }
                    reply?.writeNoException()
                    reply?.writeString(payload.toString())
                    true
                }
                else -> super.onTransact(code, data, reply, flags)
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder = binder

    private fun isCallerAuthorized(callingUid: Int): Boolean {
        val packages = packageManager.getPackagesForUid(callingUid) ?: return false
        if (packages.none { it == DpcHardeningSpec.LAUNCHER_PACKAGE_NAME || it == packageName }) {
            return false
        }
        return packageManager.checkSignatures(packageName, packages.first()) == PackageManager.SIGNATURE_MATCH
    }

    companion object {
        const val TX_GET_STATUS_JSON = IBinder.FIRST_CALL_TRANSACTION + 1
    }
}
