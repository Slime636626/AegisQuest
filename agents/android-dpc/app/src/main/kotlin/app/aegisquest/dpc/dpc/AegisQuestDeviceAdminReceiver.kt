package app.aegisquest.dpc.dpc

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PersistableBundle
import android.util.Log
import app.aegisquest.dpc.crypto.Es256Verifier
import app.aegisquest.dpc.data.AegisLocalStore
import app.aegisquest.dpc.domain.AppRule
import app.aegisquest.dpc.engine.AndroidSystemClockSource
import app.aegisquest.dpc.engine.MonotonicLeaseStore
import app.aegisquest.dpc.engine.SharedPrefsLedgerPersistence
import app.aegisquest.dpc.guard.AegisQuestAccessibilityService
import app.aegisquest.dpc.sync.BackendSyncClient
import app.aegisquest.dpc.sync.SyncConfig
import app.aegisquest.dpc.sync.SyncStateStore
import app.aegisquest.dpc.sync.SyncStatus
import java.security.PublicKey

/**
 * Pure Kotlin result for Break-Glass command verification so JVM unit tests
 * can assert forged-signature rejection without an Android runtime.
 */
data class BreakGlassCommandResult(
    val approved: Boolean,
    val reason: String,
)

/**
 * Shared command dispatcher invoked by both AegisQuestDeviceAdminReceiver (BIND_DEVICE_ADMIN)
 * and DpcCommandReceiver (DUMP — adb shell / system only).
 */
object DpcCommandDispatcher {

    fun verifyBreakGlass(
        deviceId: String,
        nonce: String,
        signature: String,
        publicKey: PublicKey?,
    ): BreakGlassCommandResult {
        if (publicKey == null) {
            return BreakGlassCommandResult(approved = false, reason = "MISSING_SERVER_PUBLIC_KEY")
        }
        if (nonce.isBlank() || signature.isBlank()) {
            return BreakGlassCommandResult(approved = false, reason = "MISSING_NONCE_OR_SIGNATURE")
        }
        val valid = Es256Verifier.verifyBreakGlassUnenroll(deviceId, nonce, signature, publicKey)
        return if (valid) {
            BreakGlassCommandResult(approved = true, reason = "SIGNATURE_VALID")
        } else {
            BreakGlassCommandResult(approved = false, reason = "INVALID_SIGNATURE")
        }
    }

    fun handleApplyTestPolicy(context: Context, intent: Intent) {
        val keepAdbForTest = intent.getBooleanExtra(AegisQuestDeviceAdminReceiver.EXTRA_KEEP_ADB_FOR_TEST, false)
        val suspendedCsv = intent.getStringExtra(AegisQuestDeviceAdminReceiver.EXTRA_SUSPENDED_PACKAGES).orEmpty()
        val suspendedPackages = suspendedCsv
            .split(",")
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .toSet()

        val spec = if (keepAdbForTest) {
            DpcHardeningSpec.forEmulatorTest(suspendedPackages = suspendedPackages)
        } else {
            DpcHardeningSpec.PRODUCTION_HARDENED.copy(suspendedPackages = suspendedPackages)
        }

        Log.i(AegisQuestDeviceAdminReceiver.TAG, "Received ACTION_APPLY_TEST_POLICY (keepAdbForTest=$keepAdbForTest)")
        if (suspendedPackages.isNotEmpty()) {
            AegisQuestAccessibilityService.mergeExternalBlockedPackages(suspendedPackages)
            runCatching {
                val localStore = AegisLocalStore(context)
                val current = localStore.loadFamilyState()
                val existingByPkg = current.appRules.associateBy { it.packageName.lowercase() }
                val updatedRules = current.appRules.map { rule ->
                    if (suspendedPackages.any { it.equals(rule.packageName, ignoreCase = true) }) {
                        rule.copy(blocked = true)
                    } else {
                        rule
                    }
                }.toMutableList()
                for (pkg in suspendedPackages) {
                    if (!existingByPkg.containsKey(pkg.lowercase())) {
                        updatedRules.add(
                            AppRule(
                                packageName = pkg,
                                label = pkg,
                                category = "Aplikácia",
                                blocked = true,
                                dailyCapMinutes = 0,
                            ),
                        )
                    }
                }
                val updatedState = current.copy(appRules = updatedRules)
                localStore.saveFamilyState(updatedState)
                AegisQuestAccessibilityService.syncPolicyFromFamilyState(context, updatedState)
            }
        }
        val report = DpcPolicyEnforcer(context).applyFullHardening(spec)
        Log.i(
            AegisQuestDeviceAdminReceiver.TAG,
            "Test policy applied: deviceOwner=${report.isDeviceOwner}, " +
                "restrictions=${report.appliedRestrictions.size}, " +
                "uninstallBlocked=${report.uninstallBlocked.size}, " +
                "autoTime=${report.autoTimeRequiredSet}, " +
                "alwaysOnVpn=${report.alwaysOnVpnSet}",
        )
    }

    fun handleSyncNow(
        context: Context,
        intent: Intent,
        pendingResult: BroadcastReceiver.PendingResult?,
    ) {
        val appContext = context.applicationContext
        val overrideUrl = intent.getStringExtra(AegisQuestDeviceAdminReceiver.EXTRA_BACKEND_URL)

        Thread({
            try {
                val syncStore = SyncStateStore(appContext)
                val cfg = syncStore.loadConfig()
                val backendUrl = overrideUrl?.takeIf { it.isNotBlank() } ?: cfg.backendUrl
                val pubKey = cfg.serverPublicKeySpki.takeIf { it.isNotBlank() }?.let {
                    runCatching { Es256Verifier.loadPublicKeyFromSpkiBase64(it) }.getOrNull()
                }
                val leaseStore = MonotonicLeaseStore(
                    clock = AndroidSystemClockSource(),
                    persistence = SharedPrefsLedgerPersistence(appContext),
                )
                val client = BackendSyncClient(
                    backendUrl = backendUrl,
                    deviceToken = cfg.deviceToken,
                    deviceId = cfg.deviceId.ifBlank { leaseStore.currentState().deviceId },
                    serverPublicKey = pubKey,
                )
                val syncRes = client.syncOfflineLedgerAndTamperEvents(leaseStore)
                if (syncRes.ok) {
                    val status = SyncStatus(
                        lastSyncAtMs = System.currentTimeMillis(),
                        lastResult = "OK",
                        lastError = null,
                        remainingPoolSec = syncRes.remainingPoolSec,
                        activeQuestCount = syncStore.loadStatus().activeQuestCount,
                        policyVersion = syncRes.policyVersion,
                        backendUrl = backendUrl,
                    )
                    syncStore.saveStatus(status)
                    Log.i(
                        AegisQuestDeviceAdminReceiver.TAG_SYNC,
                        "SYNC_OK url=$backendUrl ackSeq=${syncRes.ackSeq} sigVerified=${syncRes.signatureVerified} v=${syncRes.policyVersion}",
                    )
                } else {
                    val status = SyncStatus(
                        lastSyncAtMs = System.currentTimeMillis(),
                        lastResult = "ERROR",
                        lastError = syncRes.error,
                        remainingPoolSec = syncStore.loadStatus().remainingPoolSec,
                        activeQuestCount = syncStore.loadStatus().activeQuestCount,
                        policyVersion = leaseStore.currentState().policyVersion,
                        backendUrl = backendUrl,
                    )
                    syncStore.saveStatus(status)
                    Log.w(AegisQuestDeviceAdminReceiver.TAG_SYNC, "SYNC_FAILED url=$backendUrl error=${syncRes.error}")
                }
            } catch (e: Exception) {
                Log.w(AegisQuestDeviceAdminReceiver.TAG_SYNC, "SYNC_FAILED error=${e.message}")
            } finally {
                pendingResult?.finish()
            }
        }, "aegisquest-sync-now").start()
    }

    fun handleBreakGlassUnenroll(context: Context, intent: Intent) {
        val nonce = intent.getStringExtra(AegisQuestDeviceAdminReceiver.EXTRA_NONCE).orEmpty()
        val signature = intent.getStringExtra(AegisQuestDeviceAdminReceiver.EXTRA_SIGNATURE).orEmpty()
        val pubKeyExtra = intent.getStringExtra(AegisQuestDeviceAdminReceiver.EXTRA_SERVER_PUBKEY)

        val syncStore = SyncStateStore(context)
        val cfg = syncStore.loadConfig()
        val pubKeySpki = pubKeyExtra?.takeIf { it.isNotBlank() } ?: cfg.serverPublicKeySpki
        val pubKey = pubKeySpki.takeIf { it.isNotBlank() }?.let {
            runCatching { Es256Verifier.loadPublicKeyFromSpkiBase64(it) }.getOrNull()
        }

        val leaseStore = MonotonicLeaseStore(
            clock = AndroidSystemClockSource(),
            persistence = SharedPrefsLedgerPersistence(context),
        )
        val deviceId = leaseStore.currentState().deviceId.ifBlank { cfg.deviceId.ifBlank { "unregistered" } }

        val check = verifyBreakGlass(deviceId, nonce, signature, pubKey)
        if (!check.approved) {
            leaseStore.recordTamperEvent("INVALID_BREAK_GLASS_SIGNATURE:${check.reason}")
            Log.w(
                AegisQuestDeviceAdminReceiver.TAG_BREAK_GLASS,
                "REJECTED deviceId=$deviceId reason=${check.reason} nonceLen=${nonce.length}",
            )
            return
        }

        val released = DpcPolicyEnforcer(context).releaseForBreakGlassUnenroll()
        Log.i(AegisQuestDeviceAdminReceiver.TAG_BREAK_GLASS, "APPROVED deviceId=$deviceId released=$released")
    }
}

/**
 * Privileged BroadcastReceiver guarded by android.permission.DUMP (held by adb shell
 * and system only, never third-party apps) so automated test harnesses and diagnostic
 * shells can trigger ACTION_APPLY_TEST_POLICY, ACTION_SYNC_NOW, and ACTION_BREAK_GLASS_UNENROLL.
 */
class DpcCommandReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            AegisQuestDeviceAdminReceiver.ACTION_APPLY_TEST_POLICY ->
                DpcCommandDispatcher.handleApplyTestPolicy(context, intent)
            AegisQuestDeviceAdminReceiver.ACTION_SYNC_NOW ->
                DpcCommandDispatcher.handleSyncNow(context, intent, goAsync())
            AegisQuestDeviceAdminReceiver.ACTION_BREAK_GLASS_UNENROLL ->
                DpcCommandDispatcher.handleBreakGlassUnenroll(context, intent)
        }
    }
}

/**
 * Device Admin & Device Owner entry point for AegisQuest DPC.
 * Handles QR provisioning callbacks, hardening policy broadcasts, live sync,
 * and ES256 Break-Glass unenrollment challenges.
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
        Log.i(TAG, "Profile provisioning complete; reading admin extras & applying hardening")

        @Suppress("DEPRECATION")
        val extras: PersistableBundle? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent.getParcelableExtra(
                DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE,
                PersistableBundle::class.java,
            )
        } else {
            intent.getParcelableExtra(DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE)
        }
        if (extras != null) {
            val syncStore = SyncStateStore(context)
            val current = syncStore.loadConfig()
            val backendUrl = extras.getString(EXTRA_BACKEND_URL) ?: current.backendUrl
            val enrollmentCode = extras.getString(EXTRA_ENROLLMENT_CODE)
            val serverPubKey = extras.getString(EXTRA_SERVER_PUBKEY) ?: current.serverPublicKeySpki
            syncStore.saveConfig(
                current.copy(
                    backendUrl = backendUrl,
                    serverPublicKeySpki = serverPubKey,
                ),
            )
            Log.i(TAG, "Provisioning extras loaded: backendUrl=$backendUrl, hasEnrollCode=${!enrollmentCode.isNullOrBlank()}")
            if (!enrollmentCode.isNullOrBlank()) {
                val appContext = context.applicationContext
                Thread({
                    val pubKey = serverPubKey.takeIf { it.isNotBlank() }?.let {
                        runCatching { Es256Verifier.loadPublicKeyFromSpkiBase64(it) }.getOrNull()
                    }
                    val client = BackendSyncClient(backendUrl = backendUrl, serverPublicKey = pubKey)
                    val leaseStore = MonotonicLeaseStore(
                        clock = AndroidSystemClockSource(),
                        persistence = SharedPrefsLedgerPersistence(appContext),
                    )
                    val res = client.enroll(code = enrollmentCode, leaseStore = leaseStore)
                    if (res.ok) {
                        syncStore.saveConfig(
                            SyncConfig(
                                backendUrl = backendUrl,
                                deviceToken = res.deviceToken.orEmpty(),
                                deviceId = res.deviceId.orEmpty(),
                                serverPublicKeySpki = res.serverPublicKeySpki ?: serverPubKey,
                            ),
                        )
                        Log.i(TAG_SYNC, "QR provisioning enrollment OK: deviceId=${res.deviceId}")
                    } else {
                        Log.w(TAG_SYNC, "QR provisioning enrollment failed: ${res.error}")
                    }
                }, "aegisquest-qr-enroll").start()
            }
        }

        DpcPolicyEnforcer(context).applyFullHardening(DpcHardeningSpec.PRODUCTION_HARDENED)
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
        when (intent.action) {
            ACTION_APPLY_TEST_POLICY -> DpcCommandDispatcher.handleApplyTestPolicy(context, intent)
            ACTION_SYNC_NOW -> DpcCommandDispatcher.handleSyncNow(context, intent, goAsync())
            ACTION_BREAK_GLASS_UNENROLL -> DpcCommandDispatcher.handleBreakGlassUnenroll(context, intent)
        }
    }

    companion object {
        const val TAG = "AegisQuestDPC"
        const val TAG_SYNC = "AegisQuestSync"
        const val TAG_BREAK_GLASS = "AegisQuestBreakGlass"

        const val ACTION_APPLY_TEST_POLICY = "app.aegisquest.dpc.ACTION_APPLY_TEST_POLICY"
        const val ACTION_SYNC_NOW = "app.aegisquest.dpc.ACTION_SYNC_NOW"
        const val ACTION_BREAK_GLASS_UNENROLL = "app.aegisquest.dpc.ACTION_BREAK_GLASS_UNENROLL"

        const val EXTRA_KEEP_ADB_FOR_TEST = "keepAdbForTest"
        const val EXTRA_SUSPENDED_PACKAGES = "suspendedPackages"
        const val EXTRA_BACKEND_URL = "backendUrl"
        const val EXTRA_ENROLLMENT_CODE = "enrollmentCode"
        const val EXTRA_SERVER_PUBKEY = "serverPublicKey"
        const val EXTRA_NONCE = "nonce"
        const val EXTRA_SIGNATURE = "signature"

        fun getComponentName(context: Context): ComponentName =
            ComponentName(context, AegisQuestDeviceAdminReceiver::class.java)
    }
}
