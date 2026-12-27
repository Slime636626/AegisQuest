package app.aegisquest.dpc

import android.Manifest
import android.app.Activity
import android.app.admin.DevicePolicyManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.VpnService
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast
import androidx.core.content.ContextCompat
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import app.aegisquest.dpc.crypto.Es256Verifier
import app.aegisquest.dpc.crypto.TotpAuthenticator
import app.aegisquest.dpc.data.AegisLocalStore
import app.aegisquest.dpc.data.FirebaseClient
import app.aegisquest.dpc.domain.AlertSeverity
import app.aegisquest.dpc.domain.AppCategorizer
import app.aegisquest.dpc.domain.AppMode
import app.aegisquest.dpc.domain.ChildProfile
import app.aegisquest.dpc.domain.ChildSelfLimitGuard
import app.aegisquest.dpc.domain.CosmeticCatalog
import app.aegisquest.dpc.domain.CosmeticSlot
import app.aegisquest.dpc.domain.CreatedByRole
import app.aegisquest.dpc.domain.DeviceRole
import app.aegisquest.dpc.domain.FamilyAlert
import app.aegisquest.dpc.domain.FamilyState
import app.aegisquest.dpc.domain.HabitGoal
import app.aegisquest.dpc.domain.HolidayCalendarService
import app.aegisquest.dpc.domain.ParentAuditEntry
import app.aegisquest.dpc.domain.ParentMessage
import app.aegisquest.dpc.domain.QuestItem
import app.aegisquest.dpc.domain.QuestStatus
import app.aegisquest.dpc.domain.QuestSubmissionValidator
import app.aegisquest.dpc.domain.RewardItem
import app.aegisquest.dpc.domain.RoutineEvaluator
import app.aegisquest.dpc.domain.ShopStarterPack
import app.aegisquest.dpc.domain.ValuationStatus
import app.aegisquest.dpc.dpc.AegisQuestDeviceAdminReceiver
import app.aegisquest.dpc.dpc.DpcPolicyEnforcer
import app.aegisquest.dpc.engine.AndroidSystemClockSource
import app.aegisquest.dpc.engine.MonotonicLeaseStore
import app.aegisquest.dpc.engine.SharedPrefsLedgerPersistence
import app.aegisquest.dpc.guard.AegisQuestAccessibilityService
import app.aegisquest.dpc.guard.InstalledAppsScanner
import app.aegisquest.dpc.guard.LiveScreenTimeMeter
import app.aegisquest.dpc.guard.LockOverlayActivity
import app.aegisquest.dpc.guard.ParentNotificationDispatcher
import app.aegisquest.dpc.guard.ProtectionTier
import app.aegisquest.dpc.guard.UsageStatsTracker
import app.aegisquest.dpc.sync.BackendSyncClient
import app.aegisquest.dpc.sync.SyncConfig
import app.aegisquest.dpc.sync.SyncStateStore
import app.aegisquest.dpc.sync.SyncStatus
import app.aegisquest.dpc.ui.screens.ChildLauncherScreen
import app.aegisquest.dpc.ui.screens.EnrollmentWizardScreen
import app.aegisquest.dpc.ui.screens.OnboardingFlowHelper
import app.aegisquest.dpc.ui.screens.OnboardingScreen
import app.aegisquest.dpc.ui.screens.ParentDashboardScreen
import app.aegisquest.dpc.ui.theme.AegisQuestTheme
import app.aegisquest.dpc.ui.theme.NordicCarbon
import app.aegisquest.dpc.ui.theme.ThemePreference
import app.aegisquest.dpc.vpn.AegisQuestVpnService
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.Calendar
import java.util.UUID
import kotlin.random.Random

/**
 * 100% Native Jetpack Compose + Material 3 Production Activity for AegisQuest.
 * Zero WebView! Keeps all Dual-Mode enforcement services intact, with:
 * - True DNS-Intercept Local VPN consent via StartActivityForResult launcher
 * - Unified RoutineEvaluator syncing live policy to BOTH AccessibilityService & VpnService
 */
class MainActivity : ComponentActivity() {

    private var openWizardState = mutableStateOf(false)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (intent?.getBooleanExtra(EXTRA_OPEN_WIZARD, false) == true) {
            openWizardState.value = true
        }

        val enforcer = DpcPolicyEnforcer(this)
        val dpm = getSystemService(DevicePolicyManager::class.java)
        val adminComponent = AegisQuestDeviceAdminReceiver.getComponentName(this)
        val leaseStore = MonotonicLeaseStore(
            clock = AndroidSystemClockSource(),
            persistence = SharedPrefsLedgerPersistence(this),
        )
        val syncStore = SyncStateStore(this)
        val localStore = AegisLocalStore(this)
        val firebaseClient = FirebaseClient(this)

        val tierProvider: () -> ProtectionTier = {
            val isDeviceOwner = enforcer.isDeviceOwner()
            val isDeviceAdmin = runCatching { dpm.isAdminActive(adminComponent) }.getOrDefault(false)
            val accessibilityEnabled = AegisQuestAccessibilityService.isServiceConnected.get()
            when {
                isDeviceOwner -> ProtectionTier.FORTRESS_DEVICE_OWNER
                isDeviceAdmin && accessibilityEnabled -> ProtectionTier.STANDARD_GUARD
                else -> ProtectionTier.SETUP_INCOMPLETE
            }
        }

        val initialConfig = syncStore.loadConfig()
        val initialSync = syncStore.loadStatus()
        val initialLease = leaseStore.currentState()

        // Hydrate live enforcement engines immediately on startup
        syncEnginesWithState(localStore.loadFamilyState(), enforcer, startVpnIfEnabled = false)

        setContent {
            var themePreference by remember { mutableStateOf(localStore.loadThemePreference()) }
            AegisQuestTheme(themePreference = themePreference) {
                val scope = rememberCoroutineScope()
                val showWizard by openWizardState

                var appMode by remember { mutableStateOf(localStore.loadAppMode()) }
                var deviceRole by remember { mutableStateOf(localStore.loadDeviceRole()) }
                var developerMode by remember { mutableStateOf(localStore.loadDeveloperMode()) }
                var devFirestoreStatus by remember { mutableStateOf("IDLE") }
                var devLastPullAtMs by remember { mutableLongStateOf(0L) }
                var devLastPushAtMs by remember { mutableLongStateOf(0L) }
                var devLastSyncError by remember { mutableStateOf<String?>(null) }
                var devPingResult by remember { mutableStateOf<String?>(null) }
                var familyState by remember { mutableStateOf(localStore.loadFamilyState()) }
                var authLoading by remember { mutableStateOf(false) }
                var authError by remember { mutableStateOf<String?>(null) }

                var challengeNonce by remember { mutableStateOf<String?>(null) }
                var syncInProgress by remember { mutableStateOf(false) }
                var syncLabel by remember { mutableStateOf(initialSync.lastResult) }
                var syncError by remember { mutableStateOf(initialSync.lastError) }
                var policyVersion by remember { mutableLongStateOf(initialLease.policyVersion) }
                var remainingPoolSec by remember { mutableLongStateOf(initialSync.remainingPoolSec) }

                val vpnActive by AegisQuestVpnService.vpnActiveFlow.collectAsState()
                val vpnBlockedCount by AegisQuestVpnService.blockedCountFlow.collectAsState()
                val lastBlockedDomain by AegisQuestVpnService.lastBlockedDomainFlow.collectAsState()
                val liveDailyUsedSec by LiveScreenTimeMeter.dailyUsedSecondsFlow.collectAsState()
                val liveAppUsedSec by LiveScreenTimeMeter.appUsedSecondsFlow.collectAsState()

                // Keep LiveScreenTimeMeter synced with DeviceRole & active mode (NEVER counts on PARENT_ONLY_DEVICE!)
                LaunchedEffect(appMode, deviceRole) {
                    LiveScreenTimeMeter.ensureLoaded(this@MainActivity)
                    LiveScreenTimeMeter.setDeviceRole(deviceRole)
                    LiveScreenTimeMeter.setActiveAppMode(appMode)
                }
                LaunchedEffect(appMode, deviceRole) {
                    if (appMode == AppMode.CHILD_LAUNCHER && deviceRole != DeviceRole.PARENT_ONLY_DEVICE) {
                        while (true) {
                            kotlinx.coroutines.delay(1_000L)
                            if (!AegisQuestAccessibilityService.isServiceConnected.get()) {
                                LiveScreenTimeMeter.tick(this@MainActivity, deltaSeconds = 1L)
                            }
                        }
                    }
                }

                val notifiedAlertIds = remember { mutableSetOf<String>() }
                val seededInitialAlerts = remember { mutableStateOf(false) }

                val notifPermissionLauncher = rememberLauncherForActivityResult(
                    contract = ActivityResultContracts.RequestPermission(),
                ) { /* User decision respected */ }

                LaunchedEffect(deviceRole, appMode) {
                    if (
                        Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                        deviceRole == DeviceRole.PARENT_ONLY_DEVICE &&
                        appMode == AppMode.PARENT_DASHBOARD
                    ) {
                        val granted = ContextCompat.checkSelfPermission(
                            this@MainActivity,
                            Manifest.permission.POST_NOTIFICATIONS,
                        ) == PackageManager.PERMISSION_GRANTED
                        if (!granted) {
                            notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                        }
                    }
                }

                // Real-time Firebase Firestore listener (zero local server needed!)
                val activeDocId = familyState.familyId.ifBlank { firebaseClient.currentUid().orEmpty() }
                DisposableEffect(activeDocId, appMode) {
                    val reg = if (appMode != AppMode.ONBOARDING && activeDocId.isNotBlank()) {
                        firebaseClient.observeFamilyState(activeDocId) { remote ->
                            if (remote.isConfigured) {
                                devFirestoreStatus = "CONNECTED"
                                devLastPullAtMs = System.currentTimeMillis()
                                devLastSyncError = null
                                if (!seededInitialAlerts.value) {
                                    seededInitialAlerts.value = true
                                    remote.alerts.forEach { notifiedAlertIds.add(it.id) }
                                } else {
                                    remote.alerts.forEach { alert ->
                                        ParentNotificationDispatcher.notifyIfAllowed(
                                            context = this@MainActivity,
                                            deviceRole = deviceRole,
                                            alert = alert,
                                            notifiedIds = notifiedAlertIds,
                                        )
                                    }
                                }
                                familyState = remote
                                localStore.saveFamilyState(remote)
                                syncEnginesWithState(remote, enforcer, startVpnIfEnabled = false)
                            }
                        }
                    } else null
                    onDispose { reg?.remove() }
                }

                // Bug #3 Fix: properly handle VPN consent ActivityResult so VPN starts immediately!
                val vpnPermissionLauncher = rememberLauncherForActivityResult(
                    contract = ActivityResultContracts.StartActivityForResult(),
                ) { result ->
                    if (result.resultCode == Activity.RESULT_OK) {
                        enforcer.ensureVpnStarted()
                        Toast.makeText(this@MainActivity, "Ochrana internetu bola zapnutá.", Toast.LENGTH_SHORT).show()
                    } else {
                        Toast.makeText(this@MainActivity, "Pre zapnutie ochrany internetu je potrebné povolenie.", Toast.LENGTH_SHORT).show()
                    }
                }

                fun requestStartVpn() {
                    val prepare = VpnService.prepare(this@MainActivity)
                    if (prepare != null) {
                        vpnPermissionLauncher.launch(prepare)
                    } else {
                        enforcer.ensureVpnStarted()
                    }
                }

                fun stopVpnService() {
                    runCatching {
                        startService(
                            Intent(this@MainActivity, AegisQuestVpnService::class.java).apply {
                                action = AegisQuestVpnService.ACTION_STOP
                            },
                        )
                    }
                }

                fun persistFamily(updated: FamilyState, pushVpnUpdate: Boolean = true) {
                    val withSecret = if (updated.totpSecret.isBlank()) {
                        updated.copy(totpSecret = TotpAuthenticator.generateSecretBase32())
                    } else updated
                    familyState = withSecret
                    localStore.saveFamilyState(withSecret)
                    if (deviceRole != DeviceRole.PARENT_ONLY_DEVICE) {
                        syncEnginesWithState(withSecret, enforcer, startVpnIfEnabled = false)
                        if (pushVpnUpdate && AegisQuestVpnService.isVpnActive.get()) {
                            runCatching {
                                startService(
                                    Intent(this@MainActivity, AegisQuestVpnService::class.java).apply {
                                        action = AegisQuestVpnService.ACTION_UPDATE_POLICY
                                    },
                                )
                            }
                        }
                    }
                    val docId = withSecret.familyId.ifBlank { firebaseClient.currentUid().orEmpty() }
                    if (docId.isNotBlank() && firebaseClient.currentUid() != null) {
                        scope.launch(Dispatchers.IO) {
                            val res = firebaseClient.syncFamilyState(docId, withSecret)
                            withContext(Dispatchers.Main) {
                                res.onSuccess {
                                    devFirestoreStatus = "CONNECTED"
                                    devLastPushAtMs = System.currentTimeMillis()
                                    devLastSyncError = null
                                }.onFailure { err ->
                                    devFirestoreStatus = "ERROR"
                                    devLastSyncError = err.localizedMessage ?: "Push zlyhal"
                                }
                            }
                        }
                    }
                }

                fun appendAudit(state: FamilyState, actionType: String, summarySk: String, authMethod: String = "ACCOUNT"): FamilyState {
                    val actor = firebaseClient.currentUserEmail() ?: state.parentEmail.ifBlank { "rodič" }
                    val child = state.selectedChild
                    val entry = ParentAuditEntry(
                        id = UUID.randomUUID().toString(),
                        actorEmail = actor,
                        childId = child?.id.orEmpty(),
                        childName = child?.name.orEmpty(),
                        actionType = actionType,
                        summarySk = summarySk,
                        authMethod = authMethod,
                        timestampMs = System.currentTimeMillis(),
                    )
                    return state.copy(auditLog = (listOf(entry) + state.auditLog).take(100))
                }

                fun switchMode(mode: AppMode) {
                    appMode = mode
                    localStore.saveAppMode(mode)
                }

                // Auto-fetch international holidays once (100% Firebase — zero local backend probe!)
                LaunchedEffect(Unit) {
                    if (familyState.holidays.isEmpty()) {
                        val cc = familyState.countryCode.ifBlank { HolidayCalendarService.defaultCountryCode() }
                        val year = Calendar.getInstance().get(Calendar.YEAR)
                        val fetched = HolidayCalendarService.fetchHolidaysForCountry(cc, year)
                        if (fetched.entries.isNotEmpty()) {
                            persistFamily(
                                familyState.copy(countryCode = fetched.countryCode, holidays = fetched.entries),
                                pushVpnUpdate = false,
                            )
                        }
                    }
                }

                val cal = Calendar.getInstance()
                val dayOfWeek = ((cal.get(Calendar.DAY_OF_WEEK) + 5) % 7) + 1
                val effectivePolicy = RoutineEvaluator.evaluate(
                    state = familyState,
                    nowHour = cal.get(Calendar.HOUR_OF_DAY),
                    nowMinute = cal.get(Calendar.MINUTE),
                    dayOfWeek = dayOfWeek,
                )

                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(NordicCarbon)
                        .statusBarsPadding()
                        .navigationBarsPadding(),
                ) {
                    if (showWizard) {
                        val wizardDocId = familyState.familyId.ifBlank { firebaseClient.currentUid() ?: "not-signed-in" }
                        val wizardEnrolled = firebaseClient.currentUid() != null || familyState.isConfigured
                        val wizardPolicyVersion = (familyState.appRules.size + familyState.routines.size + 1).toLong()
                        val wizardRemainingSec = familyState.selectedChild?.remainingSeconds ?: remainingPoolSec
                        val wizardSyncStatus = if (firebaseClient.currentUid() != null) "FIREBASE LIVE" else "OFFLINE"

                        EnrollmentWizardScreen(
                            activeTier = tierProvider(),
                            isDeviceOwner = enforcer.isDeviceOwner(),
                            isDeviceAdmin = runCatching { dpm.isAdminActive(adminComponent) }.getOrDefault(false),
                            accessibilityEnabled = AegisQuestAccessibilityService.isServiceConnected.get(),
                            usageAccessEnabled = UsageStatsTracker.hasUsageAccess(this@MainActivity),
                            activeRestrictionCount = enforcer.activeRestrictionCount(),
                            isEnrolled = wizardEnrolled,
                            deviceId = wizardDocId,
                            policyVersion = wizardPolicyVersion,
                            clockIntegrityOk = leaseStore.checkClockDrift(),
                            tamperCount = leaseStore.currentState().tamperEvents.size,
                            vpnActive = vpnActive,
                            vpnBlockedCount = vpnBlockedCount,
                            vpnForwardedCount = AegisQuestVpnService.forwardedDnsCount.get(),
                            backendUrl = "Firebase Cloud · aegisquest-1a37c (eur3)",
                            syncStatus = if (syncLabel == "FIREBASE LIVE" || syncLabel == "OFFLINE") syncLabel else wizardSyncStatus,
                            syncError = syncError,
                            syncInProgress = syncInProgress,
                            remainingPoolSec = wizardRemainingSec,
                            activeQuestCount = familyState.quests.count { it.status == QuestStatus.ACTIVE },
                            challengeNonce = challengeNonce,
                            onBack = { openWizardState.value = false },
                            onEnableDeviceAdmin = {
                                val i = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
                                    putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, adminComponent)
                                    putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION, "Zabraňuje odinštalovaniu AegisQuest.")
                                }
                                runCatching { startActivity(i) }
                            },
                            onOpenAccessibility = {
                                runCatching { startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }
                            },
                            onOpenUsageAccess = {
                                runCatching { startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) }
                            },
                            onStartVpn = { requestStartVpn() },
                            onSyncNow = {
                                if (!syncInProgress) {
                                    syncInProgress = true
                                    syncError = null
                                    scope.launch {
                                        val docId = familyState.familyId.ifBlank { firebaseClient.currentUid().orEmpty() }
                                        val syncResult = withContext(Dispatchers.IO) {
                                            if (docId.isBlank() || firebaseClient.currentUid() == null) {
                                                Result.failure<FamilyState?>(IllegalStateException("Najprv sa prihlás do Firebase účtu."))
                                            } else {
                                                firebaseClient.syncFamilyState(docId, familyState)
                                                    .map { firebaseClient.loadFamilyState(docId) }
                                            }
                                        }
                                        syncInProgress = false
                                        syncResult.onSuccess { remote ->
                                            if (remote != null && remote.isConfigured) {
                                                familyState = remote
                                                localStore.saveFamilyState(remote)
                                                syncEnginesWithState(remote, enforcer, startVpnIfEnabled = false)
                                            }
                                            syncLabel = "FIREBASE LIVE"
                                            policyVersion = (familyState.appRules.size + familyState.routines.size + 1).toLong()
                                            remainingPoolSec = familyState.selectedChild?.remainingSeconds ?: 0L
                                        }.onFailure { err ->
                                            syncLabel = "OFFLINE"
                                            syncError = err.localizedMessage ?: "Synchronizácia zlyhala."
                                        }
                                    }
                                }
                            },
                            onGenerateNonce = { challengeNonce = leaseStore.issueBreakGlassNonce() },
                        )
                    } else {
                        when (appMode) {
                            AppMode.ONBOARDING, AppMode.SHIELD_WIZARD -> {
                                fun saveDraftFamily(draft: FamilyState) {
                                    familyState = draft
                                    localStore.saveFamilyState(draft)
                                }

                                OnboardingScreen(
                                    firebaseAvailable = firebaseClient.isAvailable(),
                                    isLoading = authLoading,
                                    errorMessage = authError,
                                    signedInEmail = firebaseClient.currentUserEmail() ?: familyState.parentEmail,
                                    existingFamilyName = familyState.familyName,
                                    existingChildren = familyState.children,
                                    onClearError = { authError = null },
                                    onOpenShieldWizard = { openWizardState.value = true },
                                    onParentGoogleSignIn = { onSuccess ->
                                        authLoading = true
                                        authError = null
                                        scope.launch {
                                            val res = firebaseClient.signInWithGoogle(this@MainActivity)
                                            authLoading = false
                                            if (res.ok && res.uid != null) {
                                                deviceRole = DeviceRole.UNCONFIGURED
                                                localStore.saveDeviceRole(DeviceRole.UNCONFIGURED)
                                                val found = firebaseClient.findFamilyForParent(res.uid, res.email.orEmpty())
                                                if (found != null) {
                                                    saveDraftFamily(
                                                        found.second.copy(
                                                            familyId = found.first,
                                                            parentEmail = res.email.orEmpty(),
                                                        ),
                                                    )
                                                } else {
                                                    saveDraftFamily(
                                                        FamilyState(
                                                            familyId = res.uid,
                                                            parentEmail = res.email.orEmpty(),
                                                            countryCode = familyState.countryCode,
                                                            holidays = familyState.holidays,
                                                        ),
                                                    )
                                                }
                                                onSuccess()
                                            } else {
                                                authError = res.error
                                            }
                                        }
                                    },
                                    onParentSignIn = { email, password, onSuccess ->
                                        authLoading = true
                                        authError = null
                                        scope.launch {
                                            val res = firebaseClient.signIn(email, password)
                                            authLoading = false
                                            if (res.ok && res.uid != null) {
                                                deviceRole = DeviceRole.UNCONFIGURED
                                                localStore.saveDeviceRole(DeviceRole.UNCONFIGURED)
                                                val resolvedEmail = res.email ?: email
                                                val found = firebaseClient.findFamilyForParent(res.uid, resolvedEmail)
                                                if (found != null) {
                                                    saveDraftFamily(
                                                        found.second.copy(
                                                            familyId = found.first,
                                                            parentEmail = resolvedEmail,
                                                        ),
                                                    )
                                                } else {
                                                    saveDraftFamily(
                                                        FamilyState(
                                                            familyId = res.uid,
                                                            parentEmail = resolvedEmail,
                                                            countryCode = familyState.countryCode,
                                                            holidays = familyState.holidays,
                                                        ),
                                                    )
                                                }
                                                onSuccess()
                                            } else {
                                                authError = res.error
                                            }
                                        }
                                    },
                                    onParentRegister = { email, password, onSuccess ->
                                        authLoading = true
                                        authError = null
                                        scope.launch {
                                            val res = firebaseClient.register(email, password)
                                            authLoading = false
                                            if (res.ok && res.uid != null) {
                                                deviceRole = DeviceRole.UNCONFIGURED
                                                localStore.saveDeviceRole(DeviceRole.UNCONFIGURED)
                                                saveDraftFamily(
                                                    FamilyState(
                                                        familyId = res.uid,
                                                        parentEmail = res.email ?: email,
                                                        countryCode = familyState.countryCode,
                                                        holidays = familyState.holidays,
                                                    ),
                                                )
                                                onSuccess()
                                            } else {
                                                authError = res.error
                                            }
                                        }
                                    },
                                    onFinishAsParentDevice = {
                                        deviceRole = DeviceRole.PARENT_ONLY_DEVICE
                                        localStore.saveDeviceRole(DeviceRole.PARENT_ONLY_DEVICE)
                                        persistFamily(familyState, pushVpnUpdate = false)
                                        switchMode(AppMode.PARENT_DASHBOARD)
                                    },
                                    onFinishAsChildDevice = { existingChildId, newChildName, newChildAge ->
                                        deviceRole = DeviceRole.CHILD_DEVICE
                                        localStore.saveDeviceRole(DeviceRole.CHILD_DEVICE)
                                        val updated = if (newChildName.trim().isNotEmpty()) {
                                            val child = ChildProfile(
                                                id = UUID.randomUUID().toString(),
                                                name = newChildName.trim(),
                                                age = newChildAge.coerceIn(3, 18),
                                                pairingCode = generatePairingCode(),
                                                cosmeticGems = 50,
                                            )
                                            familyState.copy(
                                                children = familyState.children + child,
                                                selectedChildId = child.id,
                                                categoryLimits = familyState.categoryLimits.ifEmpty { AppCategorizer.defaultCategoryLimits() },
                                            )
                                        } else {
                                            val targetId = existingChildId
                                                ?: familyState.children.firstOrNull()?.id.orEmpty()
                                            familyState.copy(
                                                selectedChildId = targetId,
                                                categoryLimits = familyState.categoryLimits.ifEmpty { AppCategorizer.defaultCategoryLimits() },
                                            )
                                        }
                                        persistFamily(updated)
                                        switchMode(AppMode.CHILD_LAUNCHER)
                                    },
                                    onCreateFamilyAndFinish = { targetRole, familyName, childName, childAge ->
                                        val resolvedRole = if (targetRole == DeviceRole.CHILD_DEVICE) {
                                            DeviceRole.CHILD_DEVICE
                                        } else {
                                            DeviceRole.PARENT_ONLY_DEVICE
                                        }
                                        val famId = firebaseClient.currentUid()
                                            ?: familyState.familyId.ifBlank { UUID.randomUUID().toString() }
                                        val child = ChildProfile(
                                            id = UUID.randomUUID().toString(),
                                            name = childName,
                                            age = childAge.coerceIn(3, 18),
                                            pairingCode = generatePairingCode(),
                                            cosmeticGems = 50,
                                        )
                                        deviceRole = resolvedRole
                                        localStore.saveDeviceRole(resolvedRole)
                                        persistFamily(
                                            familyState.copy(
                                                familyId = famId,
                                                familyName = familyName,
                                                totpSecret = familyState.totpSecret.ifBlank { TotpAuthenticator.generateSecretBase32() },
                                                children = listOf(child),
                                                selectedChildId = child.id,
                                                categoryLimits = familyState.categoryLimits.ifEmpty { AppCategorizer.defaultCategoryLimits() },
                                            ),
                                        )
                                        switchMode(OnboardingFlowHelper.targetModeForRole(resolvedRole))
                                    },
                                    onSignOutToAuth = {
                                        firebaseClient.signOut()
                                        authError = null
                                        deviceRole = DeviceRole.UNCONFIGURED
                                        localStore.saveDeviceRole(DeviceRole.UNCONFIGURED)
                                        saveDraftFamily(
                                            FamilyState(
                                                countryCode = familyState.countryCode,
                                                holidays = familyState.holidays,
                                            ),
                                        )
                                    },
                                )
                            }

                            AppMode.CHILD_LAUNCHER -> {
                                val rawChild = familyState.selectedChild
                                val currentChild = rawChild?.copy(
                                    usedSecondsToday = liveDailyUsedSec,
                                    usedMinutesToday = (liveDailyUsedSec / 60L).toInt(),
                                )
                                val liveAppRules = familyState.appRules.map { r ->
                                    val sec = liveAppUsedSec[r.packageName.lowercase()] ?: r.usedSecondsToday
                                    r.copy(usedSecondsToday = sec, usedMinutesToday = (sec / 60L).toInt())
                                }
                                val childQuests = familyState.quests.filter {
                                    it.childId.isBlank() || it.childId == currentChild?.id
                                }
                                ChildLauncherScreen(
                                    child = currentChild,
                                    quests = childQuests,
                                    rewards = familyState.rewards,
                                    appRules = liveAppRules,
                                    habits = familyState.habits.filter { it.childId.isBlank() || it.childId == currentChild?.id },
                                    parentMessages = familyState.parentMessages.filter { it.childId.isBlank() || it.childId == currentChild?.id },
                                    activeRoutines = effectivePolicy.activeRoutines,
                                    webSafetyActive = familyState.webFilter.enabled && vpnActive,
                                    parentEmail = familyState.parentEmail,
                                    coParentEmails = familyState.coParentEmails,
                                    totpSecret = familyState.totpSecret,
                                    onBuyCosmetic = { itemId ->
                                        val child = currentChild ?: return@ChildLauncherScreen
                                        val item = CosmeticCatalog.byId(itemId) ?: return@ChildLauncherScreen
                                        // Dual Currency: cosmetics spend ONLY cosmeticGems (✨), NEVER parent coins (🪙)!
                                        if (item.id in child.avatar.ownedCosmeticIds || child.cosmeticGems < item.costCoins) return@ChildLauncherScreen
                                        val updatedChildren = familyState.children.map { c ->
                                            if (c.id == child.id) {
                                                val updatedOwned = c.avatar.ownedCosmeticIds + item.id
                                                val updatedAvatar = when (item.slot) {
                                                    CosmeticSlot.HAT -> c.avatar.copy(equippedHat = item.id, ownedCosmeticIds = updatedOwned)
                                                    CosmeticSlot.OUTFIT -> c.avatar.copy(equippedOutfit = item.id, ownedCosmeticIds = updatedOwned)
                                                    CosmeticSlot.PET -> c.avatar.copy(equippedPet = item.id, ownedCosmeticIds = updatedOwned)
                                                    CosmeticSlot.AURA -> c.avatar.copy(equippedAura = item.id, ownedCosmeticIds = updatedOwned)
                                                }
                                                c.copy(cosmeticGems = c.cosmeticGems - item.costCoins, avatar = updatedAvatar)
                                            } else c
                                        }
                                        persistFamily(familyState.copy(children = updatedChildren))
                                        Toast.makeText(this@MainActivity, "Získané: ${item.nameSk}!", Toast.LENGTH_SHORT).show()
                                    },
                                    onEquipCosmetic = { item ->
                                        val child = currentChild ?: return@ChildLauncherScreen
                                        if (item.id !in child.avatar.ownedCosmeticIds) return@ChildLauncherScreen
                                        val updatedChildren = familyState.children.map { c ->
                                            if (c.id == child.id) {
                                                val updatedAvatar = when (item.slot) {
                                                    CosmeticSlot.HAT -> c.avatar.copy(equippedHat = item.id)
                                                    CosmeticSlot.OUTFIT -> c.avatar.copy(equippedOutfit = item.id)
                                                    CosmeticSlot.PET -> c.avatar.copy(equippedPet = item.id)
                                                    CosmeticSlot.AURA -> c.avatar.copy(equippedAura = item.id)
                                                }
                                                c.copy(avatar = updatedAvatar)
                                            } else c
                                        }
                                        persistFamily(familyState.copy(children = updatedChildren))
                                    },
                                    onSelectHeroClass = { cls ->
                                        val child = currentChild ?: return@ChildLauncherScreen
                                        val updatedChildren = familyState.children.map { c ->
                                            if (c.id == child.id) c.copy(avatar = c.avatar.copy(baseClass = cls)) else c
                                        }
                                        persistFamily(familyState.copy(children = updatedChildren))
                                    },
                                    onSetSelfDailyLimit = { requested ->
                                        val child = currentChild ?: return@ChildLauncherScreen
                                        val clamped = requested?.coerceIn(15, child.dailyLimitMinutes.coerceAtLeast(15))
                                        val updatedChildren = familyState.children.map { c ->
                                            if (c.id == child.id) c.copy(childSelfDailyLimitMinutes = clamped) else c
                                        }
                                        persistFamily(familyState.copy(children = updatedChildren))
                                    },
                                    onSetSelfAppLimit = { pkg, requestedCap ->
                                        val updatedRules = familyState.appRules.map { r ->
                                            if (r.packageName == pkg) {
                                                val clamped = ChildSelfLimitGuard.clampChildSelfCap(
                                                    parentBlocked = r.blocked,
                                                    parentUnlimited = r.unlimited,
                                                    parentCapMinutes = r.dailyCapMinutes,
                                                    requestedChildCap = requestedCap,
                                                )
                                                r.copy(childSelfCapMinutes = clamped)
                                            } else r
                                        }
                                        persistFamily(familyState.copy(appRules = updatedRules))
                                        Toast.makeText(this@MainActivity, "Tvoj vlastný limit bol uložený!", Toast.LENGTH_SHORT).show()
                                    },
                                    onCreateChildHabit = { title, kind ->
                                        val h = HabitGoal(
                                            id = UUID.randomUUID().toString(),
                                            childId = currentChild?.id.orEmpty(),
                                            title = title,
                                            kind = kind,
                                            createdBy = CreatedByRole.CHILD,
                                        )
                                        persistFamily(familyState.copy(habits = listOf(h) + familyState.habits))
                                    },
                                    onCheckInHabit = { habitId ->
                                        val today = RoutineEvaluator.todayIsoDate()
                                        val target = familyState.habits.firstOrNull { it.id == habitId } ?: return@ChildLauncherScreen
                                        if (today in target.completedDates) return@ChildLauncherScreen
                                        val updatedHabits = familyState.habits.map { h ->
                                            if (h.id == habitId) {
                                                h.copy(completedDates = h.completedDates + today, streakDays = h.streakDays + 1)
                                            } else h
                                        }
                                        val cid = target.childId.ifBlank { currentChild?.id.orEmpty() }
                                        val updatedChildren = familyState.children.map { c ->
                                            if (c.id == cid) {
                                                val bonuses = CosmeticCatalog.computeBonusMultipliers(c.avatar)
                                                val xpGain = bonuses.boostXp(target.rewardXp)
                                                val coinGain = bonuses.boostCoins(target.effectiveRewardCoins)
                                                val newXp = c.xp + xpGain
                                                c.copy(
                                                    xp = newXp,
                                                    coins = c.coins + coinGain,
                                                    level = (newXp / 100) + 1,
                                                    heroEnergy = (c.heroEnergy + 1).coerceAtMost(10),
                                                )
                                            } else c
                                        }
                                        persistFamily(familyState.copy(habits = updatedHabits, children = updatedChildren))
                                        Toast.makeText(this@MainActivity, "+${target.rewardXp} XP · +${target.effectiveRewardCoins} Coins · +1 Energia!", Toast.LENGTH_SHORT).show()
                                    },
                                    onIncrementHabitProgress = { habitId, delta ->
                                        val updatedHabits = familyState.habits.map { h ->
                                            if (h.id == habitId) h.copy(progressToday = (h.progressToday + delta).coerceAtLeast(0)) else h
                                        }
                                        persistFamily(familyState.copy(habits = updatedHabits))
                                    },
                                    onToggleGoalMilestone = { habitId, milestoneId ->
                                        val updatedHabits = familyState.habits.map { h ->
                                            if (h.id == habitId) {
                                                h.copy(milestones = h.milestones.map { ms -> if (ms.id == milestoneId) ms.copy(done = !ms.done) else ms })
                                            } else h
                                        }
                                        persistFamily(familyState.copy(habits = updatedHabits))
                                    },
                                    onMiniGameComplete = { baseXp, baseGems ->
                                        val child = currentChild ?: return@ChildLauncherScreen
                                        val today = RoutineEvaluator.todayIsoDate()
                                        // Dual Currency: mini-game awards XP + cosmeticGems (✨), ZERO parent coins (🪙)!
                                        val updatedChildren = familyState.children.map { c ->
                                            if (c.id == child.id) {
                                                val plays = if (c.lastMiniGameDate == today) c.miniGamePlaysToday + 1 else 1
                                                val bonuses = CosmeticCatalog.computeBonusMultipliers(c.avatar)
                                                val newXp = c.xp + bonuses.boostXp(baseXp)
                                                val gemGain = bonuses.boostCoins(baseGems)
                                                c.copy(
                                                    xp = newXp,
                                                    cosmeticGems = c.cosmeticGems + gemGain,
                                                    level = (newXp / 100) + 1,
                                                    heroEnergy = (c.heroEnergy - 1).coerceAtLeast(0),
                                                    miniGamePlaysToday = plays,
                                                    lastMiniGameDate = today,
                                                )
                                            } else c
                                        }
                                        persistFamily(familyState.copy(children = updatedChildren))
                                    },
                                    onDeleteHabit = { habitId ->
                                        val target = familyState.habits.firstOrNull { it.id == habitId } ?: return@ChildLauncherScreen
                                        if (!ChildSelfLimitGuard.canChildDeleteHabit(target)) return@ChildLauncherScreen
                                        persistFamily(familyState.copy(habits = familyState.habits.filterNot { it.id == habitId }))
                                    },
                                    onAckMessage = { msgId ->
                                        val updated = familyState.parentMessages.map { m ->
                                            if (m.id == msgId) m.copy(acknowledgedAtMs = System.currentTimeMillis()) else m
                                        }
                                        persistFamily(familyState.copy(parentMessages = updated))
                                    },
                                    onSubmitQuest = { questId, photoUri ->
                                        val target = familyState.quests.firstOrNull { it.id == questId } ?: return@ChildLauncherScreen
                                        val validation = QuestSubmissionValidator.validate(target, photoUri)
                                        if (!validation.allowed) {
                                            Toast.makeText(
                                                this@MainActivity,
                                                validation.errorMessageSk ?: QuestSubmissionValidator.SUBMIT_BLOCKED_SK,
                                                Toast.LENGTH_SHORT,
                                            ).show()
                                            return@ChildLauncherScreen
                                        }
                                        val updatedQuests = familyState.quests.map { q ->
                                            if (q.id == questId) {
                                                q.copy(
                                                    status = QuestStatus.PENDING_APPROVAL,
                                                    photoUri = photoUri,
                                                    submittedAtMs = System.currentTimeMillis(),
                                                )
                                            } else {
                                                q
                                            }
                                        }
                                        persistFamily(familyState.copy(quests = updatedQuests))
                                        Toast.makeText(this@MainActivity, "Super! Úloha bola poslaná rodičovi.", Toast.LENGTH_SHORT).show()
                                    },
                                    onRedeemReward = { rewardId ->
                                        val reward = familyState.rewards.firstOrNull { it.id == rewardId } ?: return@ChildLauncherScreen
                                        val child = currentChild ?: return@ChildLauncherScreen
                                        if (child.coins < reward.costCoins) return@ChildLauncherScreen
                                        val updatedChildren = familyState.children.map { c ->
                                            if (c.id == child.id) {
                                                c.copy(
                                                    coins = c.coins - reward.costCoins,
                                                    dailyLimitMinutes = c.dailyLimitMinutes + reward.bonusMinutes,
                                                )
                                            } else c
                                        }
                                        val updatedRewards = familyState.rewards.map { r ->
                                            if (r.id == rewardId) r.copy(redeemedCount = r.redeemedCount + 1) else r
                                        }
                                        persistFamily(familyState.copy(children = updatedChildren, rewards = updatedRewards))
                                        Toast.makeText(this@MainActivity, "Odmena odomknutá!", Toast.LENGTH_SHORT).show()
                                    },
                                    onAskParent = { message ->
                                        val alert = FamilyAlert(
                                            id = UUID.randomUUID().toString(),
                                            title = currentChild?.name?.ifBlank { "Dieťa" } ?: "Správa od dieťaťa",
                                            message = message,
                                            timestampMs = System.currentTimeMillis(),
                                            severity = AlertSeverity.INFO,
                                        )
                                        persistFamily(familyState.copy(alerts = listOf(alert) + familyState.alerts))
                                    },
                                    onRequestMoreTime = { targetPkg, targetLabel, requestedMinutes, message ->
                                        val alert = FamilyAlert(
                                            id = UUID.randomUUID().toString(),
                                            title = currentChild?.name?.ifBlank { "Dieťa" } ?: "Dieťa",
                                            message = message.trim().ifBlank { "Prosím o +$requestedMinutes min." },
                                            timestampMs = System.currentTimeMillis(),
                                            severity = AlertSeverity.WARNING,
                                            resolved = false,
                                            kind = "TIME_REQUEST",
                                            childId = currentChild?.id.orEmpty(),
                                            targetPackageName = targetPkg,
                                            targetAppLabel = targetLabel ?: "Denný limit",
                                            requestedMinutes = requestedMinutes.coerceIn(1, 180),
                                        )
                                        persistFamily(familyState.copy(alerts = listOf(alert) + familyState.alerts))
                                    },
                                    onEnterParentZone = { actorEmail, authMethod ->
                                        persistFamily(appendAudit(familyState, "PARENT_UNLOCK", "Vstup do rodičovskej zóny", authMethod))
                                        switchMode(AppMode.PARENT_DASHBOARD)
                                    },
                                )
                            }

                            AppMode.PARENT_DASHBOARD -> {
                                val liveParentState = familyState.copy(
                                    children = familyState.children.map { c ->
                                        if (c.id == familyState.selectedChildId) {
                                            c.copy(usedSecondsToday = liveDailyUsedSec, usedMinutesToday = (liveDailyUsedSec / 60L).toInt())
                                        } else c
                                    },
                                    appRules = familyState.appRules.map { r ->
                                        val sec = liveAppUsedSec[r.packageName.lowercase()] ?: r.usedSecondsToday
                                        r.copy(usedSecondsToday = sec, usedMinutesToday = (sec / 60L).toInt())
                                    },
                                )
                                ParentDashboardScreen(
                                    state = liveParentState,
                                    deviceRole = deviceRole,
                                    hasMapsKey = BuildConfig.HAS_MAPS_KEY,
                                    accessibilityGuardConnected = AegisQuestAccessibilityService.isServiceConnected.get(),
                                    vpnActive = vpnActive,
                                    vpnBlockedCount = vpnBlockedCount,
                                    lastBlockedDomain = lastBlockedDomain,
                                    activeRoutinesCount = effectivePolicy.activeRoutines.size,
                                    tamperEvents = leaseStore.currentState().tamperEvents,
                                    onSelectChild = { id -> persistFamily(familyState.copy(selectedChildId = id)) },
                                    onAddChild = { name, age ->
                                        val code = generatePairingCode()
                                        val c = ChildProfile(
                                            id = UUID.randomUUID().toString(),
                                            name = name,
                                            age = age,
                                            pairingCode = code,
                                            cosmeticGems = 50,
                                        )
                                        val updated = appendAudit(
                                            familyState.copy(children = familyState.children + c, selectedChildId = c.id),
                                            "ADD_CHILD",
                                            "Pridané dieťa: $name",
                                        )
                                        persistFamily(updated)
                                        if (firebaseClient.currentUid() != null) {
                                            scope.launch(Dispatchers.IO) {
                                                firebaseClient.publishPairingCode(code, updated.familyId, c.id, updated.familyName)
                                            }
                                        }
                                    },
                                    onGrantCoins = { childId, amount ->
                                        val updated = familyState.copy(
                                            children = familyState.children.map { c ->
                                                if (c.id == childId) c.copy(coins = c.coins + amount) else c
                                            },
                                        )
                                        persistFamily(appendAudit(updated, "GRANT_COINS", "Pridaných +$amount Time Gems od rodiča"))
                                        Toast.makeText(this@MainActivity, "+$amount 💎 Time Gems pridaných!", Toast.LENGTH_SHORT).show()
                                    },
                                    onAddCoParent = { email ->
                                        if (email !in familyState.coParentEmails) {
                                            persistFamily(appendAudit(familyState.copy(coParentEmails = familyState.coParentEmails + email), "ADD_COPARENT", "Pridaný spolurodič: $email"))
                                        }
                                    },
                                    onRemoveCoParent = { email ->
                                        persistFamily(appendAudit(familyState.copy(coParentEmails = familyState.coParentEmails - email), "REMOVE_COPARENT", "Odobraný spolurodič: $email"))
                                    },
                                    onAdjustDailyLimit = { childId, delta ->
                                        val updated = familyState.children.map { c ->
                                            if (c.id == childId) c.copy(dailyLimitMinutes = (c.dailyLimitMinutes + delta).coerceIn(15, 720)) else c
                                        }
                                        persistFamily(familyState.copy(children = updated))
                                    },
                                    onToggleAppBlocked = { pkg ->
                                        val updated = familyState.appRules.map { a ->
                                            if (a.packageName == pkg) a.copy(blocked = !a.blocked) else a
                                        }
                                        persistFamily(familyState.copy(appRules = updated))
                                    },
                                    onUpdateAppLimit = { pkg, newLimit, unlimited ->
                                        val updated = familyState.appRules.map { a ->
                                            if (a.packageName == pkg) {
                                                a.copy(
                                                    dailyCapMinutes = if (unlimited) 0 else newLimit.coerceIn(0, 480),
                                                    unlimited = unlimited,
                                                )
                                            } else a
                                        }
                                        persistFamily(familyState.copy(appRules = updated))
                                    },
                                    onChangeAppCategory = { pkg, cat ->
                                        val updated = familyState.appRules.map { a ->
                                            if (a.packageName == pkg) a.copy(appCategory = cat, category = cat.labelSk) else a
                                        }
                                        persistFamily(familyState.copy(appRules = updated))
                                    },
                                    onUpdateCategoryLimit = { newLimit ->
                                        val updatedLimits = (familyState.categoryLimits.filterNot { it.category == newLimit.category } + newLimit)
                                        val isUnlimited = newLimit.dailyLimitMinutes < 0
                                        val updatedApps = familyState.appRules.map { a ->
                                            if (a.appCategory == newLimit.category) {
                                                a.copy(
                                                    dailyCapMinutes = if (isUnlimited) 0 else newLimit.dailyLimitMinutes,
                                                    unlimited = isUnlimited,
                                                    blocked = newLimit.blocked,
                                                )
                                            } else a
                                        }
                                        persistFamily(familyState.copy(categoryLimits = updatedLimits, appRules = updatedApps))
                                    },
                                    onAutoCategorizeApps = {
                                        val (categorized, limits) = AppCategorizer.autoCategorizeAndApplyPreset(
                                            rules = familyState.appRules,
                                            existingCategoryLimits = familyState.categoryLimits,
                                            applyDefaultLimits = true,
                                        )
                                        persistFamily(familyState.copy(appRules = categorized, categoryLimits = limits))
                                        Toast.makeText(this@MainActivity, "Aplikácie boli automaticky roztriedené.", Toast.LENGTH_SHORT).show()
                                    },
                                    onScanInstalledApps = {
                                        scope.launch {
                                            val detected = withContext(Dispatchers.IO) {
                                                InstalledAppsScanner.scanInstalledApps(this@MainActivity)
                                            }
                                            val merged = InstalledAppsScanner.mergeDetectedAppsWithRules(
                                                detected = detected,
                                                existingRules = familyState.appRules,
                                            )
                                            val (categorized, limits) = AppCategorizer.autoCategorizeAndApplyPreset(
                                                rules = merged,
                                                existingCategoryLimits = familyState.categoryLimits,
                                                applyDefaultLimits = familyState.categoryLimits.isEmpty(),
                                            )
                                            persistFamily(familyState.copy(appRules = categorized, categoryLimits = limits))
                                            Toast.makeText(this@MainActivity, "Nájdených aplikácií: ${detected.size}", Toast.LENGTH_SHORT).show()
                                            val cfg = syncStore.loadConfig()
                                            if (cfg.deviceId.isNotBlank() && detected.isNotEmpty()) {
                                                launch(Dispatchers.IO) {
                                                    BackendSyncClient(
                                                        backendUrl = cfg.backendUrl,
                                                        deviceToken = cfg.deviceToken,
                                                        deviceId = cfg.deviceId,
                                                    ).uploadInstalledApps(detected)
                                                }
                                            }
                                        }
                                    },
                                    onOpenAccessibilitySettings = {
                                        runCatching { startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }
                                    },
                                    onTestBlockApp = { pkg ->
                                        val launch = packageManager.getLaunchIntentForPackage(pkg)
                                        if (launch != null) {
                                            runCatching { startActivity(launch) }
                                        } else {
                                            startActivity(
                                                Intent(this@MainActivity, LockOverlayActivity::class.java).apply {
                                                    putExtra(LockOverlayActivity.EXTRA_CATEGORY, "APP_BLOCKED")
                                                    putExtra(LockOverlayActivity.EXTRA_REASON, "Rodič nastavil limit pre túto aplikáciu.")
                                                    putExtra(LockOverlayActivity.EXTRA_TARGET_PACKAGE, pkg)
                                                },
                                            )
                                        }
                                    },
                                    onToggleWebShield = { enable ->
                                        persistFamily(familyState.copy(webFilter = familyState.webFilter.copy(enabled = enable)))
                                        if (enable) requestStartVpn() else stopVpnService()
                                    },
                                    onToggleWebService = { serviceId ->
                                        val current = familyState.webFilter.blockedServices
                                        val next = if (serviceId in current) current - serviceId else current + serviceId
                                        persistFamily(familyState.copy(webFilter = familyState.webFilter.copy(blockedServices = next)))
                                    },
                                    onAddBlockedDomain = { domain ->
                                        persistFamily(
                                            familyState.copy(
                                                webFilter = familyState.webFilter.copy(
                                                    blockedDomains = familyState.webFilter.blockedDomains + domain,
                                                ),
                                            ),
                                        )
                                    },
                                    onRemoveBlockedDomain = { domain ->
                                        persistFamily(
                                            familyState.copy(
                                                webFilter = familyState.webFilter.copy(
                                                    blockedDomains = familyState.webFilter.blockedDomains - domain,
                                                ),
                                            ),
                                        )
                                    },
                                    onToggleRoutine = { id ->
                                        val updated = familyState.routines.map { r ->
                                            if (r.id == id) r.copy(enabled = !r.enabled) else r
                                        }
                                        persistFamily(familyState.copy(routines = updated))
                                    },
                                    onSaveRoutine = { routine ->
                                        val exists = familyState.routines.any { it.id == routine.id }
                                        val updated = if (exists) {
                                            familyState.routines.map { if (it.id == routine.id) routine else it }
                                        } else {
                                            familyState.routines + routine
                                        }
                                        persistFamily(familyState.copy(routines = updated))
                                    },
                                    onDeleteRoutine = { id ->
                                        persistFamily(familyState.copy(routines = familyState.routines.filterNot { it.id == id }))
                                    },
                                    onSyncHolidays = { cc ->
                                        scope.launch {
                                            val year = Calendar.getInstance().get(Calendar.YEAR)
                                            val res = HolidayCalendarService.fetchHolidaysForCountry(cc, year)
                                            val customVacs = familyState.holidays.filter {
                                                it.kind == app.aegisquest.dpc.domain.HolidayKind.FAMILY_VACATION
                                            }
                                            persistFamily(
                                                familyState.copy(
                                                    countryCode = res.countryCode,
                                                    holidays = res.entries + customVacs,
                                                ),
                                                pushVpnUpdate = false,
                                            )
                                            Toast.makeText(
                                                this@MainActivity,
                                                "Načítaných záznamov (${res.countryCode}): ${res.entries.size}",
                                                Toast.LENGTH_SHORT,
                                            ).show()
                                        }
                                    },
                                    onAddCustomVacation = { entry ->
                                        persistFamily(
                                            familyState.copy(holidays = familyState.holidays + entry),
                                            pushVpnUpdate = false,
                                        )
                                        Toast.makeText(this@MainActivity, "Dovolenka pridaná.", Toast.LENGTH_SHORT).show()
                                    },
                                    onAddGeofence = { zone ->
                                        persistFamily(familyState.copy(geofences = familyState.geofences + zone))
                                    },
                                    onDeleteGeofence = { id ->
                                        persistFamily(familyState.copy(geofences = familyState.geofences.filterNot { it.id == id }))
                                    },
                                    onCreateQuest = { title, desc, xp, coins, mins, requiresPhoto ->
                                        val q = QuestItem(
                                            id = UUID.randomUUID().toString(),
                                            childId = familyState.selectedChildId,
                                            title = title,
                                            description = desc,
                                            rewardXp = xp,
                                            rewardCoins = coins,
                                            rewardMinutes = mins,
                                            requiresPhotoProof = requiresPhoto,
                                        )
                                        persistFamily(familyState.copy(quests = listOf(q) + familyState.quests))
                                    },
                                    onApproveQuest = { questId ->
                                        val target = familyState.quests.firstOrNull { it.id == questId } ?: return@ParentDashboardScreen
                                        val updatedQuests = familyState.quests.map { q ->
                                            if (q.id == questId) q.copy(status = QuestStatus.APPROVED) else q
                                        }
                                        val targetChildId = target.childId.ifBlank { familyState.selectedChildId }
                                        val updatedChildren = familyState.children.map { c ->
                                            if (c.id == targetChildId) {
                                                val newXp = c.xp + target.rewardXp
                                                c.copy(
                                                    xp = newXp,
                                                    coins = c.coins + target.rewardCoins,
                                                    level = (newXp / 100) + 1,
                                                    dailyLimitMinutes = c.dailyLimitMinutes + target.rewardMinutes,
                                                )
                                            } else c
                                        }
                                        persistFamily(familyState.copy(quests = updatedQuests, children = updatedChildren))
                                    },
                                    onRejectQuest = { questId ->
                                        val updatedQuests = familyState.quests.map { q ->
                                            if (q.id == questId) q.copy(status = QuestStatus.REJECTED, photoUri = null) else q
                                        }
                                        persistFamily(familyState.copy(quests = updatedQuests))
                                    },
                                    onApproveTimeRequest = { alertId ->
                                        val req = familyState.alerts.firstOrNull { it.id == alertId && !it.resolved }
                                            ?: return@ParentDashboardScreen
                                        val mins = req.requestedMinutes.coerceAtLeast(1)
                                        val updatedAlerts = familyState.alerts.map { a ->
                                            if (a.id == alertId) a.copy(resolved = true) else a
                                        }
                                        val updatedState = if (req.targetPackageName.isNullOrBlank()) {
                                            val targetChildId = req.childId.ifBlank { familyState.selectedChildId }
                                            familyState.copy(
                                                alerts = updatedAlerts,
                                                children = familyState.children.map { c ->
                                                    if (c.id == targetChildId) {
                                                        c.copy(dailyLimitMinutes = (c.dailyLimitMinutes + mins).coerceIn(15, 720))
                                                    } else c
                                                },
                                            )
                                        } else {
                                            familyState.copy(
                                                alerts = updatedAlerts,
                                                appRules = familyState.appRules.map { r ->
                                                    if (r.packageName == req.targetPackageName) {
                                                        r.copy(
                                                            blocked = false,
                                                            dailyCapMinutes = (r.dailyCapMinutes + mins).coerceIn(0, 480),
                                                        )
                                                    } else r
                                                },
                                            )
                                        }
                                        persistFamily(
                                            appendAudit(
                                                updatedState,
                                                "APPROVE_TIME_REQUEST",
                                                "Schválených +$mins min (${req.targetAppLabel ?: "Denný limit"})",
                                            ),
                                        )
                                        Toast.makeText(this@MainActivity, "Schválené +$mins min!", Toast.LENGTH_SHORT).show()
                                    },
                                    onRejectTimeRequest = { alertId ->
                                        val updatedAlerts = familyState.alerts.map { a ->
                                            if (a.id == alertId) a.copy(resolved = true) else a
                                        }
                                        persistFamily(
                                            appendAudit(
                                                familyState.copy(alerts = updatedAlerts),
                                                "REJECT_TIME_REQUEST",
                                                "Žiadosť o čas zamietnutá",
                                            ),
                                        )
                                        Toast.makeText(this@MainActivity, "Žiadosť bola zamietnutá.", Toast.LENGTH_SHORT).show()
                                    },
                                    onCreateReward = { title, cost, mins ->
                                        val r = RewardItem(
                                            id = UUID.randomUUID().toString(),
                                            title = title,
                                            costCoins = cost,
                                            bonusMinutes = mins,
                                        )
                                        persistFamily(familyState.copy(rewards = ShopStarterPack.upsertReward(familyState.rewards, r)))
                                    },
                                    onAddStarterPack = {
                                        val updated = ShopStarterPack.addStarterPack(familyState.rewards)
                                        val added = updated.size - familyState.rewards.size
                                        persistFamily(familyState.copy(rewards = updated))
                                        Toast.makeText(
                                            this@MainActivity,
                                            if (added > 0) "Pridaných $added odmien zo Starter Packu!" else "Všetky odmeny zo Starter Packu už existujú.",
                                            Toast.LENGTH_SHORT,
                                        ).show()
                                    },
                                    onUpdateReward = { reward ->
                                        persistFamily(familyState.copy(rewards = ShopStarterPack.upsertReward(familyState.rewards, reward)))
                                        Toast.makeText(this@MainActivity, "Odmena bola upravená.", Toast.LENGTH_SHORT).show()
                                    },
                                    onDeleteReward = { rewardId ->
                                        persistFamily(familyState.copy(rewards = ShopStarterPack.deleteReward(familyState.rewards, rewardId)))
                                        Toast.makeText(this@MainActivity, "Odmena bola odstránená.", Toast.LENGTH_SHORT).show()
                                    },
                                    developerMode = developerMode,
                                    onToggleDeveloperMode = { enabled ->
                                        developerMode = enabled
                                        localStore.saveDeveloperMode(enabled)
                                    },
                                    themePreference = themePreference,
                                    onChangeThemePreference = { pref ->
                                        themePreference = pref
                                        localStore.saveThemePreference(pref)
                                    },
                                    devAuthUid = firebaseClient.currentUid().orEmpty(),
                                    devAuthEmail = firebaseClient.currentUserEmail().orEmpty(),
                                    devFirestoreStatus = devFirestoreStatus,
                                    devLastPullAtMs = devLastPullAtMs,
                                    devLastPushAtMs = devLastPushAtMs,
                                    devLastSyncError = devLastSyncError,
                                    devPingResult = devPingResult,
                                    onTestSyncPing = {
                                        val docId = familyState.familyId.ifBlank { firebaseClient.currentUid().orEmpty() }
                                        if (docId.isBlank() || firebaseClient.currentUid() == null) {
                                            devPingResult = "ERR: Nie si prihlásený"
                                        } else {
                                            val startMs = System.currentTimeMillis()
                                            scope.launch(Dispatchers.IO) {
                                                val res = firebaseClient.syncFamilyState(docId, familyState)
                                                    .map { firebaseClient.loadFamilyState(docId) }
                                                val rtt = System.currentTimeMillis() - startMs
                                                withContext(Dispatchers.Main) {
                                                    res.onSuccess {
                                                        devFirestoreStatus = "CONNECTED"
                                                        devLastPushAtMs = System.currentTimeMillis()
                                                        devLastPullAtMs = System.currentTimeMillis()
                                                        devLastSyncError = null
                                                        devPingResult = "OK (${rtt} ms)"
                                                    }.onFailure { err ->
                                                        devFirestoreStatus = "ERROR"
                                                        devLastSyncError = err.localizedMessage ?: "Ping zlyhal"
                                                        devPingResult = "ERR (${rtt} ms)"
                                                    }
                                                }
                                            }
                                        }
                                    },
                                    onSendParentMessage = { childId, text ->
                                        val msg = ParentMessage(
                                            id = UUID.randomUUID().toString(),
                                            childId = childId,
                                            text = text,
                                            createdAtMs = System.currentTimeMillis(),
                                        )
                                        persistFamily(familyState.copy(parentMessages = listOf(msg) + familyState.parentMessages))
                                        Toast.makeText(this@MainActivity, "Odkaz bol odoslaný dieťaťu.", Toast.LENGTH_SHORT).show()
                                    },
                                    onCreateParentHabit = { childId, title, note, kind, xp, coins ->
                                        val h = HabitGoal(
                                            id = UUID.randomUUID().toString(),
                                            childId = childId,
                                            title = title,
                                            kind = kind,
                                            createdBy = CreatedByRole.PARENT,
                                            valuationStatus = if (coins > 0) ValuationStatus.VALUED_WITH_COINS else ValuationStatus.TRACKING_ONLY,
                                            parentNote = note.ifBlank { null },
                                            rewardXp = xp,
                                            rewardCoins = coins,
                                        )
                                        persistFamily(familyState.copy(habits = listOf(h) + familyState.habits))
                                    },
                                    onValuateHabit = { habitId, rewardCoins, trackingOnly ->
                                        val updated = familyState.habits.map { h ->
                                            if (h.id == habitId) {
                                                h.copy(
                                                    rewardCoins = if (trackingOnly) 0 else rewardCoins,
                                                    valuationStatus = if (trackingOnly || rewardCoins == 0) ValuationStatus.TRACKING_ONLY else ValuationStatus.VALUED_WITH_COINS,
                                                )
                                            } else h
                                        }
                                        persistFamily(familyState.copy(habits = updated))
                                        Toast.makeText(this@MainActivity, "Ohodnotenie bolo uložené.", Toast.LENGTH_SHORT).show()
                                    },
                                    onDeleteParentHabit = { habitId ->
                                        persistFamily(familyState.copy(habits = familyState.habits.filterNot { it.id == habitId }))
                                    },
                                    onUpdatePin = { newPin ->
                                        persistFamily(familyState.copy(parentPin = newPin))
                                        Toast.makeText(this@MainActivity, "PIN bol zmenený.", Toast.LENGTH_SHORT).show()
                                    },
                                    onSwitchToChildMode = { switchMode(AppMode.CHILD_LAUNCHER) },
                                    onOpenShieldWizard = { openWizardState.value = true },
                                    onExportGdpr = {
                                        val json = firebaseClient.exportFamilyJson(familyState)
                                        val share = Intent(Intent.ACTION_SEND).apply {
                                            type = "application/json"
                                            putExtra(Intent.EXTRA_TEXT, json)
                                            putExtra(Intent.EXTRA_SUBJECT, "AegisQuest GDPR Export")
                                        }
                                        runCatching { startActivity(Intent.createChooser(share, "Exportovať údaje")) }
                                    },
                                    onDeleteGdpr = {
                                        val uid = firebaseClient.currentUid()
                                        if (uid != null) {
                                            scope.launch(Dispatchers.IO) { firebaseClient.deleteFamilyData(uid) }
                                        }
                                        localStore.clearAll()
                                        developerMode = false
                                        localStore.saveDeveloperMode(false)
                                        familyState = FamilyState()
                                        stopVpnService()
                                        switchMode(AppMode.ONBOARDING)
                                    },
                                    onSignOut = {
                                        firebaseClient.signOut()
                                        developerMode = false
                                        localStore.saveDeveloperMode(false)
                                        switchMode(AppMode.ONBOARDING)
                                    },
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    private fun syncEnginesWithState(
        state: FamilyState,
        enforcer: DpcPolicyEnforcer,
        startVpnIfEnabled: Boolean,
    ) {
        val cal = Calendar.getInstance()
        val dayOfWeek = ((cal.get(Calendar.DAY_OF_WEEK) + 5) % 7) + 1
        val effective = RoutineEvaluator.evaluate(
            state = state,
            nowHour = cal.get(Calendar.HOUR_OF_DAY),
            nowMinute = cal.get(Calendar.MINUTE),
            dayOfWeek = dayOfWeek,
        )
        AegisQuestAccessibilityService.currentPolicy = AegisQuestAccessibilityService.currentPolicy.copy(
            blockedPackages = effective.blockedPackages,
            perAppLimitsMinutes = effective.perAppLimitsMinutes,
            perAppUsedMinutes = effective.perAppUsedMinutes,
        )
        AegisQuestVpnService.updatePolicy(effective.webPolicy)
        if (startVpnIfEnabled && state.webFilter.enabled) {
            enforcer.ensureVpnStarted()
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.getBooleanExtra(EXTRA_OPEN_WIZARD, false)) {
            openWizardState.value = true
        }
    }

    private fun generatePairingCode(): String =
        (100000 + Random.nextInt(900000)).toString()

    companion object {
        const val EXTRA_OPEN_WIZARD = "open_wizard"
    }
}
