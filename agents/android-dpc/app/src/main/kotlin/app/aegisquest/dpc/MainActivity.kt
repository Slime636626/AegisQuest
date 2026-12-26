package app.aegisquest.dpc

import android.app.admin.DevicePolicyManager
import android.content.Intent
import android.net.VpnService
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import app.aegisquest.dpc.crypto.Es256Verifier
import app.aegisquest.dpc.data.AegisLocalStore
import app.aegisquest.dpc.data.FirebaseClient
import app.aegisquest.dpc.domain.AlertSeverity
import app.aegisquest.dpc.domain.AppMode
import app.aegisquest.dpc.domain.AppRule
import app.aegisquest.dpc.domain.ChildProfile
import app.aegisquest.dpc.domain.FamilyAlert
import app.aegisquest.dpc.domain.FamilyState
import app.aegisquest.dpc.domain.QuestItem
import app.aegisquest.dpc.domain.QuestStatus
import app.aegisquest.dpc.domain.QuestSubmissionValidator
import app.aegisquest.dpc.domain.RewardItem
import app.aegisquest.dpc.domain.ScheduleRule
import app.aegisquest.dpc.dpc.AegisQuestDeviceAdminReceiver
import app.aegisquest.dpc.dpc.DpcPolicyEnforcer
import app.aegisquest.dpc.engine.AndroidSystemClockSource
import app.aegisquest.dpc.engine.MonotonicLeaseStore
import app.aegisquest.dpc.engine.SharedPrefsLedgerPersistence
import app.aegisquest.dpc.guard.AegisQuestAccessibilityService
import app.aegisquest.dpc.guard.InstalledAppsScanner
import app.aegisquest.dpc.guard.LockOverlayActivity
import app.aegisquest.dpc.guard.ProtectionTier
import app.aegisquest.dpc.guard.UsageStatsTracker
import app.aegisquest.dpc.sync.BackendSyncClient
import app.aegisquest.dpc.sync.SyncConfig
import app.aegisquest.dpc.sync.SyncStateStore
import app.aegisquest.dpc.sync.SyncStatus
import app.aegisquest.dpc.ui.screens.ChildLauncherScreen
import app.aegisquest.dpc.ui.screens.EnrollmentWizardScreen
import app.aegisquest.dpc.ui.screens.OnboardingScreen
import app.aegisquest.dpc.ui.screens.ParentDashboardScreen
import app.aegisquest.dpc.ui.theme.AegisQuestTheme
import app.aegisquest.dpc.ui.theme.NordicCarbon
import app.aegisquest.dpc.vpn.AegisQuestVpnService
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.UUID
import kotlin.random.Random

/**
 * 100% Native Jetpack Compose + Material 3 Production Activity for AegisQuest.
 * Zero WebView! Keeps all Dual-Mode enforcement services intact.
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

        // Ensure AccessibilityService immediately enforces persisted app rules on startup
        AegisQuestAccessibilityService.syncPolicyFromFamilyState(this, localStore.loadFamilyState())

        setContent {
            AegisQuestTheme {
                val scope = rememberCoroutineScope()
                val showWizard by openWizardState

                var appMode by remember { mutableStateOf(localStore.loadAppMode()) }
                var familyState by remember { mutableStateOf(localStore.loadFamilyState()) }
                var authLoading by remember { mutableStateOf(false) }
                var authError by remember { mutableStateOf<String?>(null) }

                var challengeNonce by remember { mutableStateOf<String?>(null) }
                var syncInProgress by remember { mutableStateOf(false) }
                var syncLabel by remember { mutableStateOf(initialSync.lastResult) }
                var syncError by remember { mutableStateOf(initialSync.lastError) }
                var policyVersion by remember { mutableLongStateOf(initialLease.policyVersion) }
                var remainingPoolSec by remember { mutableLongStateOf(initialSync.remainingPoolSec) }

                fun persistFamily(updated: FamilyState) {
                    familyState = updated
                    localStore.saveFamilyState(updated)
                    // Immediately sync app limits & blocks into live AccessibilityService guard
                    AegisQuestAccessibilityService.syncPolicyFromFamilyState(this@MainActivity, updated)
                    // Mirror parent PIN for LockOverlayActivity
                    getSharedPreferences(LockOverlayActivity.PREFS_GUARD, MODE_PRIVATE)
                        .edit()
                        .putString(LockOverlayActivity.KEY_PARENT_PIN, updated.parentPin)
                        .apply()
                    // Best-effort Firestore sync when signed in
                    val uid = firebaseClient.currentUid()
                    if (uid != null) {
                        scope.launch(Dispatchers.IO) {
                            firebaseClient.syncFamilyState(uid, updated)
                        }
                    }
                }

                fun switchMode(mode: AppMode) {
                    appMode = mode
                    localStore.saveAppMode(mode)
                }

                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(NordicCarbon)
                        .statusBarsPadding()
                        .navigationBarsPadding(),
                ) {
                    if (showWizard) {
                        EnrollmentWizardScreen(
                            activeTier = tierProvider(),
                            isDeviceOwner = enforcer.isDeviceOwner(),
                            isDeviceAdmin = runCatching { dpm.isAdminActive(adminComponent) }.getOrDefault(false),
                            accessibilityEnabled = AegisQuestAccessibilityService.isServiceConnected.get(),
                            usageAccessEnabled = UsageStatsTracker.hasUsageAccess(this@MainActivity),
                            activeRestrictionCount = enforcer.activeRestrictionCount(),
                            isEnrolled = leaseStore.currentState().enrolled,
                            deviceId = leaseStore.currentState().deviceId.ifBlank { "unregistered" },
                            policyVersion = policyVersion,
                            clockIntegrityOk = leaseStore.checkClockDrift(),
                            tamperCount = leaseStore.currentState().tamperEvents.size,
                            vpnActive = AegisQuestVpnService.isVpnActive.get(),
                            vpnBlockedCount = AegisQuestVpnService.blockedCount.get(),
                            vpnForwardedCount = AegisQuestVpnService.forwardedDnsCount.get(),
                            backendUrl = initialConfig.backendUrl.ifBlank { SyncConfig.DEFAULT_BACKEND_URL },
                            syncStatus = syncLabel,
                            syncError = syncError,
                            syncInProgress = syncInProgress,
                            remainingPoolSec = remainingPoolSec,
                            activeQuestCount = familyState.quests.count { it.status == QuestStatus.ACTIVE },
                            challengeNonce = challengeNonce,
                            onBack = { openWizardState.value = false },
                            onEnableDeviceAdmin = {
                                val i = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
                                    putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, adminComponent)
                                    putExtra(
                                        DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                                        "Prevents uninstallation and enables AegisQuest Standard Guard.",
                                    )
                                }
                                runCatching { startActivity(i) }
                            },
                            onOpenAccessibility = {
                                runCatching { startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }
                            },
                            onOpenUsageAccess = {
                                runCatching { startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) }
                            },
                            onStartVpn = {
                                val prepare = VpnService.prepare(this@MainActivity)
                                if (prepare != null) {
                                    runCatching { startActivity(prepare) }
                                } else {
                                    enforcer.ensureVpnStarted()
                                }
                            },
                            onSyncNow = {
                                if (!syncInProgress) {
                                    syncInProgress = true
                                    syncError = null
                                    scope.launch {
                                        val result = withContext(Dispatchers.IO) {
                                            val cfg = syncStore.loadConfig()
                                            val pubKey = cfg.serverPublicKeySpki.takeIf { it.isNotBlank() }?.let {
                                                runCatching { Es256Verifier.loadPublicKeyFromSpkiBase64(it) }.getOrNull()
                                            }
                                            BackendSyncClient(
                                                backendUrl = cfg.backendUrl,
                                                deviceToken = cfg.deviceToken,
                                                deviceId = cfg.deviceId.ifBlank { leaseStore.currentState().deviceId },
                                                serverPublicKey = pubKey,
                                            ).syncOfflineLedgerAndTamperEvents(leaseStore)
                                        }
                                        syncInProgress = false
                                        if (result.ok) {
                                            syncLabel = "OK"
                                            policyVersion = result.policyVersion
                                            remainingPoolSec = result.remainingPoolSec
                                            syncStore.saveStatus(
                                                SyncStatus(
                                                    lastSyncAtMs = System.currentTimeMillis(),
                                                    lastResult = "OK",
                                                    lastError = null,
                                                    remainingPoolSec = result.remainingPoolSec,
                                                    activeQuestCount = familyState.quests.count { it.status == QuestStatus.ACTIVE },
                                                    policyVersion = result.policyVersion,
                                                    backendUrl = initialConfig.backendUrl,
                                                ),
                                            )
                                        } else {
                                            syncLabel = "OFFLINE"
                                            syncError = result.error
                                        }
                                    }
                                }
                            },
                            onGenerateNonce = { challengeNonce = leaseStore.issueBreakGlassNonce() },
                        )
                    } else {
                        when (appMode) {
                            AppMode.ONBOARDING, AppMode.SHIELD_WIZARD -> {
                                OnboardingScreen(
                                    firebaseAvailable = firebaseClient.isAvailable(),
                                    isLoading = authLoading,
                                    errorMessage = authError,
                                    onClearError = { authError = null },
                                    onOpenShieldWizard = { openWizardState.value = true },
                                    onParentGoogleSignIn = { onSuccess ->
                                        authLoading = true
                                        authError = null
                                        scope.launch {
                                            val res = firebaseClient.signInWithGoogle(this@MainActivity)
                                            authLoading = false
                                            if (res.ok && res.uid != null) {
                                                val remote = firebaseClient.loadFamilyState(res.uid)
                                                if (remote != null && remote.isConfigured) {
                                                    persistFamily(remote.copy(parentEmail = res.email.orEmpty()))
                                                    switchMode(AppMode.PARENT_DASHBOARD)
                                                } else {
                                                    persistFamily(familyState.copy(parentEmail = res.email.orEmpty()))
                                                    onSuccess()
                                                }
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
                                                val remote = firebaseClient.loadFamilyState(res.uid)
                                                if (remote != null && remote.isConfigured) {
                                                    persistFamily(remote.copy(parentEmail = res.email ?: email))
                                                    switchMode(AppMode.PARENT_DASHBOARD)
                                                } else {
                                                    persistFamily(familyState.copy(parentEmail = res.email ?: email))
                                                    onSuccess()
                                                }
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
                                            if (res.ok) {
                                                persistFamily(familyState.copy(parentEmail = res.email ?: email))
                                                onSuccess()
                                            } else {
                                                authError = res.error
                                            }
                                        }
                                    },
                                    onCreateFamily = { familyName, childName, childAge, pin ->
                                        val child = ChildProfile(
                                            id = UUID.randomUUID().toString(),
                                            name = childName,
                                            age = childAge,
                                            pairingCode = generatePairingCode(),
                                        )
                                        persistFamily(
                                            familyState.copy(
                                                familyId = familyState.familyId.ifBlank { UUID.randomUUID().toString() },
                                                familyName = familyName,
                                                parentPin = pin,
                                                children = listOf(child),
                                                selectedChildId = child.id,
                                            ),
                                        )
                                        switchMode(AppMode.PARENT_DASHBOARD)
                                    },
                                    onPairChildCode = { code ->
                                        authLoading = true
                                        authError = null
                                        scope.launch {
                                            val localMatch = familyState.children.firstOrNull {
                                                it.pairingCode.equals(code, ignoreCase = true)
                                            }
                                            if (localMatch != null) {
                                                authLoading = false
                                                persistFamily(familyState.copy(selectedChildId = localMatch.id))
                                                switchMode(AppMode.CHILD_LAUNCHER)
                                            } else {
                                                val enrollResult = withContext(Dispatchers.IO) {
                                                    BackendSyncClient(
                                                        backendUrl = initialConfig.backendUrl.ifBlank { SyncConfig.DEFAULT_BACKEND_URL },
                                                    ).enroll(code = code, leaseStore = leaseStore)
                                                }
                                                authLoading = false
                                                if (enrollResult.ok) {
                                                    syncStore.saveConfig(
                                                        initialConfig.copy(
                                                            deviceId = enrollResult.deviceId.orEmpty(),
                                                            deviceToken = enrollResult.deviceToken.orEmpty(),
                                                            serverPublicKeySpki = enrollResult.serverPublicKeySpki.orEmpty(),
                                                        ),
                                                    )
                                                    switchMode(AppMode.CHILD_LAUNCHER)
                                                } else {
                                                    authError = "Kód sa nepodarilo overiť. Skontroluj kód od rodiča."
                                                }
                                            }
                                        }
                                    },
                                )
                            }

                            AppMode.CHILD_LAUNCHER -> {
                                val currentChild = familyState.selectedChild
                                val childQuests = familyState.quests.filter {
                                    it.childId.isBlank() || it.childId == currentChild?.id
                                }
                                ChildLauncherScreen(
                                    child = currentChild,
                                    quests = childQuests,
                                    rewards = familyState.rewards,
                                    appRules = familyState.appRules,
                                    parentPin = familyState.parentPin,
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
                                        Toast.makeText(
                                            this@MainActivity,
                                            "Super! Úloha bola poslaná rodičovi.",
                                            Toast.LENGTH_SHORT,
                                        ).show()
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
                                            } else {
                                                c
                                            }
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
                                    onOpenApp = { packageName ->
                                        val rule = familyState.appRules.firstOrNull {
                                            it.packageName.equals(packageName, ignoreCase = true)
                                        }
                                        val isBlocked = rule != null && (
                                            rule.blocked ||
                                                rule.dailyCapMinutes <= 0 ||
                                                rule.usedMinutesToday >= rule.dailyCapMinutes
                                            )
                                        if (isBlocked) {
                                            val lockIntent = Intent(this@MainActivity, LockOverlayActivity::class.java).apply {
                                                putExtra(LockOverlayActivity.EXTRA_CATEGORY, "APP_BLOCKED")
                                                putExtra(
                                                    LockOverlayActivity.EXTRA_REASON,
                                                    "Rodič nastavil limit pre túto aplikáciu.",
                                                )
                                                putExtra(LockOverlayActivity.EXTRA_TARGET_PACKAGE, packageName)
                                            }
                                            runCatching { startActivity(lockIntent) }
                                        } else {
                                            val launch = packageManager.getLaunchIntentForPackage(packageName)
                                            if (launch != null) {
                                                runCatching { startActivity(launch) }
                                            } else {
                                                Toast.makeText(this@MainActivity, "Táto appka tu ešte nie je.", Toast.LENGTH_SHORT).show()
                                            }
                                        }
                                    },
                                    onEnterParentZone = { switchMode(AppMode.PARENT_DASHBOARD) },
                                )
                            }

                            AppMode.PARENT_DASHBOARD -> {
                                ParentDashboardScreen(
                                    state = familyState,
                                    hasMapsKey = BuildConfig.HAS_MAPS_KEY,
                                    accessibilityGuardConnected = AegisQuestAccessibilityService.isServiceConnected.get(),
                                    tamperEvents = leaseStore.currentState().tamperEvents,
                                    onSelectChild = { id -> persistFamily(familyState.copy(selectedChildId = id)) },
                                    onAddChild = { name, age ->
                                        val c = ChildProfile(
                                            id = UUID.randomUUID().toString(),
                                            name = name,
                                            age = age,
                                            pairingCode = generatePairingCode(),
                                        )
                                        persistFamily(
                                            familyState.copy(
                                                children = familyState.children + c,
                                                selectedChildId = c.id,
                                            ),
                                        )
                                    },
                                    onAdjustDailyLimit = { childId, delta ->
                                        val updated = familyState.children.map { c ->
                                            if (c.id == childId) {
                                                c.copy(dailyLimitMinutes = (c.dailyLimitMinutes + delta).coerceIn(15, 720))
                                            } else {
                                                c
                                            }
                                        }
                                        persistFamily(familyState.copy(children = updated))
                                    },
                                    onToggleAppBlocked = { pkg ->
                                        val updated = familyState.appRules.map { a ->
                                            if (a.packageName == pkg) a.copy(blocked = !a.blocked) else a
                                        }
                                        persistFamily(familyState.copy(appRules = updated))
                                    },
                                    onUpdateAppLimit = { pkg, newLimit ->
                                        val updated = familyState.appRules.map { a ->
                                            if (a.packageName == pkg) a.copy(dailyCapMinutes = newLimit.coerceIn(0, 480)) else a
                                        }
                                        persistFamily(familyState.copy(appRules = updated))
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
                                            persistFamily(familyState.copy(appRules = merged))
                                            Toast.makeText(
                                                this@MainActivity,
                                                "Nájdených aplikácií: ${detected.size}",
                                                Toast.LENGTH_SHORT,
                                            ).show()
                                            // Best-effort upload to backend when paired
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
                                            val lockIntent = Intent(this@MainActivity, LockOverlayActivity::class.java).apply {
                                                putExtra(LockOverlayActivity.EXTRA_CATEGORY, "APP_BLOCKED")
                                                putExtra(
                                                    LockOverlayActivity.EXTRA_REASON,
                                                    "Rodič nastavil limit pre túto aplikáciu.",
                                                )
                                                putExtra(LockOverlayActivity.EXTRA_TARGET_PACKAGE, pkg)
                                            }
                                            runCatching { startActivity(lockIntent) }
                                        }
                                    },
                                    onAddAppRule = { label, pkg, cap ->
                                        persistFamily(
                                            familyState.copy(
                                                appRules = familyState.appRules + AppRule(
                                                    packageName = pkg,
                                                    label = label,
                                                    dailyCapMinutes = cap,
                                                ),
                                            ),
                                        )
                                    },
                                    onAddSchedule = { label, start, end, days ->
                                        persistFamily(
                                            familyState.copy(
                                                schedules = familyState.schedules + ScheduleRule(
                                                    id = UUID.randomUUID().toString(),
                                                    label = label,
                                                    startTime = start,
                                                    endTime = end,
                                                    daysLabel = days,
                                                ),
                                            ),
                                        )
                                    },
                                    onToggleSchedule = { id ->
                                        val updated = familyState.schedules.map { s ->
                                            if (s.id == id) s.copy(active = !s.active) else s
                                        }
                                        persistFamily(familyState.copy(schedules = updated))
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
                                            } else {
                                                c
                                            }
                                        }
                                        persistFamily(familyState.copy(quests = updatedQuests, children = updatedChildren))
                                    },
                                    onRejectQuest = { questId ->
                                        val updatedQuests = familyState.quests.map { q ->
                                            if (q.id == questId) q.copy(status = QuestStatus.REJECTED, photoUri = null) else q
                                        }
                                        persistFamily(familyState.copy(quests = updatedQuests))
                                    },
                                    onCreateReward = { title, cost, mins ->
                                        val r = RewardItem(
                                            id = UUID.randomUUID().toString(),
                                            title = title,
                                            costCoins = cost,
                                            bonusMinutes = mins,
                                        )
                                        persistFamily(familyState.copy(rewards = familyState.rewards + r))
                                    },
                                    onAddGeofence = { zone ->
                                        persistFamily(familyState.copy(geofences = familyState.geofences + zone))
                                    },
                                    onDeleteGeofence = { id ->
                                        persistFamily(familyState.copy(geofences = familyState.geofences.filterNot { it.id == id }))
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
                                            scope.launch(Dispatchers.IO) {
                                                firebaseClient.deleteFamilyData(uid)
                                            }
                                        }
                                        localStore.clearAll()
                                        familyState = FamilyState()
                                        switchMode(AppMode.ONBOARDING)
                                    },
                                    onSignOut = {
                                        firebaseClient.signOut()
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
