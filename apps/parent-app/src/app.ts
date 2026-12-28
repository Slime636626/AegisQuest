import { SERVICE_SIGNATURES } from '@shared-core/services';
import { t, gl, type Locale } from './lib/i18n';
import { icons } from './components/icons';
import {
  mountGoogleGeofenceMap,
  type GoogleGeofenceMapHandle,
  type GeofenceZone as MapGeofenceZone,
} from './components/GoogleGeofenceMap';
import { createEmptyGuardState } from './data/empty-state';
import { ParentApiClient, type EnrollmentTokenResponse } from './lib/api-client';
import {
  isFirebaseConfigured,
  firebaseAuthRequest,
  signInWithGooglePopup,
  signInWithEmailSdk,
  signUpWithEmailSdk,
  signOutFirebaseSdk,
  subscribeAuthState,
  findFamilyForParentInFirestore,
  subscribeFamilyFromFirestore,
  saveFamilyToFirestore,
  deleteFamilyFromFirestore,
  readFirebaseConfig,
  readGoogleMapsApiKey,
} from './lib/firebase-config';
import {
  type RawAndroidFamilyState,
  androidStateToGuardState,
  createInitialAndroidFamily,
  applyAppLimits,
  applyCategoryLimits,
  applyRecommendedCategoryLimits,
  applyWebFilter,
  applyRoutines,
  applyTimeRequestDecision,
  applyQuestDecision,
  addQuest as addAndroidQuest,
  applyHabitValuation,
  applyParentMessage,
  applyGrantCoins,
  applyCoParentUpdate,
  applyAddChild,
  applyAddStarterPack,
  applyUpsertShopReward,
  applyDeleteShopReward,
  applyDailyLimitToAllChildren,
  adjustDailyLimitForAllChildren,
  applyGrantTimeGemsToAllChildren,
  applyChildAppOverride,
  applyAppLimitsToAllChildren,
  applyUpdateChildProfile,
  applyRemoveChild,
} from './lib/firestore-state-adapter';
import {
  generateTotpSecretBase32,
  generateTotpCode,
  secondsRemainingInWindow,
  buildOtpAuthUri,
} from './lib/totp';
import {
  APP_VERSION,
  TapUnlockDetector,
  UnlockAttemptGuard,
  readExpectedDevKeyHash,
} from './lib/developer-gate';
import {
  type ThemePreference,
  loadThemePreference,
  saveThemePreference,
  applyThemeToDocument,
} from './lib/theme';
import { renderPixelHeroSvg } from './components/pixel-art';
import {
  type GuardState,
  type ChildProfile,
  type QuestProofItem,
  type AskParentItem,
  type TamperEvent,
  type InstalledAppInfo,
  type AppLimitRule,
  type CategoryLimit,
  type Routine,
  type WebFilterPolicy,
  type HolidayMatchRule,
  type HabitGoalItem,
  type ParentMessageItem,
  type RewardShopItem,
  SUPPORTED_COUNTRIES,
  WEB_FILTER_PRESETS,
  buildDefaultCategoryLimits,
  buildRoutineTemplates,
  remainingTimeColorTier,
  upsertRoutine,
  poolPercent,
  totalOverdraftMinutes,
  formatOverdraftAlert,
  formatLiveCountdown,
  reviewQuestProof,
  reviewAskRequest,
  testDomainPolicy,
  mergeInstalledAppsWithLimits,
  upsertAppLimitRule,
  buildGdprExportPayload,
  buildBreakGlassSignature,
  getEnrollmentCommand,
  ANDROID_APK_URL,
  WINDOWS_ZIP_URL,
  LINUX_TAR_URL,
  GITHUB_RELEASES_PAGE,
} from './lib/guard-logic';
import {
  type RoutineDraft,
  createEmptyRoutineDraft,
  routineToDraft,
  draftToRoutine,
} from './lib/routine-editor';

function esc(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

interface LocationPingView {
  childName: string;
  lat: number;
  lng: number;
  recordedAt: string;
}

function asArray(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
}

function mapOverviewChildren(rawChildren: Record<string, unknown>[]): ChildProfile[] {
  return rawChildren.map((c, idx) => {
    const id = String(c.childId ?? c.id ?? `child-${idx}`);
    const name = String(c.name ?? 'Child');
    const age = Number(c.age ?? 10);
    const sharedUsed = Number(
      (c.sharedPool && typeof c.sharedPool === 'object'
        ? (c.sharedPool as Record<string, unknown>).usedMinutes
        : c.usedMinutes) ?? 0,
    );
    const sharedLimit = Number(
      (c.sharedPool && typeof c.sharedPool === 'object'
        ? (c.sharedPool as Record<string, unknown>).limitMinutes
        : c.dailyLimitMinutes) ?? 120,
    );
    const rawDevices = asArray(c.devices);
    const devices = rawDevices.map((d, di) => {
      const platRaw = String(d.platform ?? 'android').toLowerCase();
      const platform = (['android', 'windows', 'linux', 'apple', 'smart-tv'].includes(platRaw)
        ? platRaw
        : platRaw === 'ios' || platRaw === 'macos'
          ? 'apple'
          : 'android') as ChildProfile['devices'][number]['platform'];
      return {
        id: String(d.deviceId ?? d.id ?? `dev-${idx}-${di}`),
        name: String(d.name ?? d.label ?? `${platform.toUpperCase()} Device`),
        platform,
        online: Boolean(d.online ?? false),
        lastSeen: String(d.lastSeen ?? '—'),
        devicePool: {
          usedMinutes: Number(
            (d.devicePool && typeof d.devicePool === 'object'
              ? (d.devicePool as Record<string, unknown>).usedMinutes
              : d.usedMinutes) ?? 0,
          ),
          limitMinutes: Number(
            (d.devicePool && typeof d.devicePool === 'object'
              ? (d.devicePool as Record<string, unknown>).limitMinutes
              : d.limitMinutes) ?? 90,
          ),
        },
        offlineOverdraftMinutes: Number(d.offlineOverdraftMinutes ?? 0),
      };
    });
    const avatarObj = c.avatar && typeof c.avatar === 'object' ? (c.avatar as Record<string, unknown>) : null;
    return {
      id,
      name,
      age,
      zone: String(c.zone ?? '—'),
      sharedPool: { usedMinutes: sharedUsed, limitMinutes: sharedLimit || 120 },
      devices,
      childSelfDailyLimitMinutes:
        typeof c.childSelfDailyLimitMinutes === 'number' ? c.childSelfDailyLimitMinutes : null,
      coins: typeof c.coins === 'number' ? c.coins : 0,
      cosmeticGems: typeof c.cosmeticGems === 'number' ? c.cosmeticGems : 50,
      avatarClass: avatarObj && typeof avatarObj.baseClass === 'string' ? avatarObj.baseClass : undefined,
    };
  });
}

function mapOverviewProofs(
  rawSubmissions: Record<string, unknown>[],
  childrenById: Map<string, string>,
): QuestProofItem[] {
  return rawSubmissions.map((s, idx) => {
    const statusRaw = String(s.status ?? 'PENDING').toUpperCase();
    const status: QuestProofItem['status'] =
      statusRaw === 'APPROVED' ? 'approved' : statusRaw === 'REJECTED' || statusRaw === 'DENIED' ? 'denied' : 'pending';
    const childId = String(s.childId ?? '');
    const proofBase64 = typeof s.proofBase64 === 'string' && s.proofBase64.length > 0 ? s.proofBase64 : undefined;
    const proofMime = typeof s.proofMime === 'string' ? s.proofMime : 'image/jpeg';
    const proofDataUrl =
      typeof s.proofDataUrl === 'string'
        ? s.proofDataUrl
        : typeof s.proofUrl === 'string'
          ? s.proofUrl
          : proofBase64
            ? proofBase64.startsWith('data:')
              ? proofBase64
              : `data:${proofMime};base64,${proofBase64}`
            : undefined;
    const qType = String(s.questType ?? s.type ?? 'CHORE').toUpperCase();
    const questType: QuestProofItem['questType'] =
      qType === 'READING' ? 'READING' : qType === 'EDUCATION' || qType === 'HOMEWORK' ? 'EDUCATION' : 'CHORE';

    return {
      id: String(s.submissionId ?? s.id ?? `sub-${idx}`),
      questId: typeof s.questId === 'string' ? s.questId : undefined,
      submissionId: typeof s.submissionId === 'string' ? s.submissionId : undefined,
      childName: String(s.childName ?? childrenById.get(childId) ?? 'Child'),
      title: String(s.questTitle ?? s.title ?? 'Quest Submission'),
      questType,
      rewardCoins: Number(s.coinsReward ?? s.rewardCoins ?? 0),
      rewardMinutes: Number(s.minutesReward ?? s.rewardMinutes ?? 0),
      proofCaption: String(s.note ?? s.proofCaption ?? ''),
      proofDataUrl,
      requiresPhotoProof: s.requiresPhotoProof !== false,
      submittedAt: String(s.submittedAt ?? '').slice(11, 16) || 'Now',
      status,
      parentComment: String(s.parentComment ?? s.comment ?? ''),
    };
  });
}

function mapOverviewExceptions(
  rawExceptions: Record<string, unknown>[],
  childrenById: Map<string, string>,
): AskParentItem[] {
  return rawExceptions.map((ex, idx) => {
    const statusRaw = String(ex.status ?? 'PENDING').toUpperCase();
    const status: AskParentItem['status'] =
      statusRaw === 'APPROVED' ? 'approved' : statusRaw === 'REJECTED' || statusRaw === 'DENIED' ? 'denied' : 'pending';
    const childId = String(ex.childId ?? '');
    return {
      id: String(ex.requestId ?? ex.id ?? `ex-${idx}`),
      childName: String(ex.childName ?? childrenById.get(childId) ?? 'Child'),
      appName: String(ex.appName ?? 'App'),
      requestedMinutes: Number(ex.requestedMinutes ?? 15),
      reason: String(ex.reason ?? ''),
      submittedAt: String(ex.createdAt ?? ex.submittedAt ?? '').slice(11, 16) || 'Now',
      status,
      parentComment: String(ex.parentComment ?? ''),
    };
  });
}

export function mountParentApp(root: HTMLElement): void {
  const api = new ParentApiClient();
  const firebaseConfig = readFirebaseConfig();
  const firebaseReady = isFirebaseConfigured(firebaseConfig);
  const mapsApiKey = readGoogleMapsApiKey();

  let state: GuardState = createEmptyGuardState();
  let toastTimer: number | undefined;
  const draftComments = new Map<string, string>();

  let isLive = false;
  let sseConnected = false;
  let stopSse: (() => void) | null = null;
  let authModalOpen = false;
  let authMode: 'login' | 'register' = 'login';
  let authError: string | null = null;
  let enrollResult: EnrollmentTokenResponse | null = null;
  let breakGlassNonce = '';
  let recentPings: LocationPingView[] = [];
  let questRequiresPhoto = true;
  let rulesSegment: 'apps' | 'web' = 'apps';
  let geofenceMapHandle: GoogleGeofenceMapHandle | null = null;
  let editingDraft: RoutineDraft | null = null;
  let routineEditorAdvancedOpen = false;
  let selectedCountry = 'SK';
  const draftValuationCoins = new Map<string, number>();
  let currentTotpCode = '------';
  let totpSecondsLeft = secondsRemainingInWindow();
  let activeFamilyId: string | null = null;
  let activeUserUid: string | null = null;
  let activeUserEmail = '';
  let rawFamilyState: RawAndroidFamilyState | null = null;
  let unsubFirestore: (() => void) | null = null;

  let developerMode = false;
  let themePreference: ThemePreference = loadThemePreference();
  applyThemeToDocument(themePreference);
  try {
    developerMode = globalThis.localStorage?.getItem('aegisquest_dev_mode') === '1';
  } catch {
    developerMode = false;
  }
  let firestoreStatus: 'IDLE' | 'CONNECTED' | 'ERROR' = 'IDLE';
  let lastPullAt = '—';
  let lastPushAt = '—';
  let lastLatencyMs: number | null = null;
  let lastSyncError = '';
  const syncLogs: string[] = [];
  let editingReward: RewardShopItem | null = null;
  const devTapDetector = new TapUnlockDetector();
  const devAttemptGuard = new UnlockAttemptGuard();
  let devUnlockModalOpen = false;
  let devUnlockError: string | null = null;

  const lockDeveloperMode = (): void => {
    developerMode = false;
    devUnlockModalOpen = false;
    devUnlockError = null;
    try {
      globalThis.localStorage?.removeItem('aegisquest_dev_mode');
    } catch {
      // ignore
    }
  };
  let selectedChildScope = 'ALL';
  let addChildFormOpen = false;
  let editingChildId: string | null = null;

  const pushSyncLog = (msg: string): void => {
    const stamp = new Date().toISOString().slice(11, 19);
    syncLogs.unshift(`[${stamp}] ${msg}`);
    if (syncLogs.length > 20) syncLogs.length = 20;
  };

  const commitRawState = async (nextRaw: RawAndroidFamilyState): Promise<void> => {
    rawFamilyState = nextRaw;
    state = {
      ...androidStateToGuardState(nextRaw, state.locale),
      activeTab: state.activeTab,
      enrollmentPlatform: state.enrollmentPlatform,
    };
    render();
    if (firebaseReady && activeFamilyId) {
      const started = performance.now();
      try {
        await saveFamilyToFirestore(
          activeFamilyId,
          {
            ownerUid: String(nextRaw.ownerUid ?? activeUserUid ?? activeFamilyId),
            familyName: String(nextRaw.familyName ?? 'Family'),
            parentEmail: String(nextRaw.parentEmail ?? activeUserEmail),
            coParentEmails: Array.isArray(nextRaw.coParentEmails)
              ? nextRaw.coParentEmails.map(String)
              : [],
            totpSecret: typeof nextRaw.totpSecret === 'string' ? nextRaw.totpSecret : undefined,
            stateJson: JSON.stringify(nextRaw),
          },
          firebaseConfig,
        );
        lastLatencyMs = Math.round(performance.now() - started);
        lastPushAt = new Date().toISOString().slice(11, 19);
        firestoreStatus = 'CONNECTED';
        lastSyncError = '';
        pushSyncLog(`PUSH OK (${lastLatencyMs} ms) → families/${activeFamilyId}`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        firestoreStatus = 'ERROR';
        lastSyncError = msg;
        pushSyncLog(`PUSH ERROR: ${msg}`);
        showToast(`Sync error: ${msg}`);
      }
      if (state.activeTab === 'settings') render();
    }
  };

  const attachFirestoreFamily = (familyId: string): void => {
    if (unsubFirestore) {
      unsubFirestore();
      unsubFirestore = null;
    }
    activeFamilyId = familyId;
    firestoreStatus = 'CONNECTED';
    pushSyncLog(`SUBSCRIBE → families/${familyId}`);
    unsubFirestore = subscribeFamilyFromFirestore(
      familyId,
      (docData) => {
        isLive = true;
        sseConnected = true;
        firestoreStatus = 'CONNECTED';
        lastPullAt = new Date().toISOString().slice(11, 19);
        pushSyncLog(`PULL OK ← families/${familyId}`);
        if (typeof docData.stateJson === 'string' && docData.stateJson.trim().startsWith('{')) {
          try {
            const parsed = JSON.parse(docData.stateJson) as RawAndroidFamilyState;
            rawFamilyState = parsed;
            state = {
              ...androidStateToGuardState(parsed, state.locale),
              activeTab: state.activeTab,
              enrollmentPlatform: state.enrollmentPlatform,
            };
            void refreshTotpCode().then(() => render());
            return;
          } catch {
            // Fall through to render
          }
        }
        render();
      },
      firebaseConfig,
      (err) => {
        firestoreStatus = 'ERROR';
        lastSyncError = err.message || String(err);
        pushSyncLog(`LISTENER ERROR: ${lastSyncError}`);
        showToast(`Sync error: ${lastSyncError}`);
        render();
      },
    );
  };

  const ensureTotpSecret = (): string => {
    if (!state.totpSecret || state.totpSecret.length < 16) {
      state = { ...state, totpSecret: generateTotpSecretBase32() };
    }
    return state.totpSecret ?? '';
  };

  const refreshTotpCode = async (): Promise<void> => {
    const secret = ensureTotpSecret();
    currentTotpCode = await generateTotpCode(secret);
    totpSecondsLeft = secondsRemainingInWindow();
  };

  const recordAudit = (
    actionType: string,
    summarySk: string,
    childId?: string,
    childName?: string,
  ): void => {
    const actorEmail = api.getSession()?.email ?? 'parent@aegisquest.local';
    state = {
      ...state,
      auditLog: [
        {
          id: `aud-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
          actorEmail,
          childId,
          childName,
          actionType,
          summarySk,
          authMethod: 'WEB_SESSION',
          timestampMs: Date.now(),
        },
        ...(state.auditLog ?? []),
      ].slice(0, 100),
    };
  };

  const destroyGeofenceMap = (): void => {
    if (geofenceMapHandle) {
      geofenceMapHandle.destroy();
      geofenceMapHandle = null;
    }
  };

  const mountGeofenceMapIfVisible = (): void => {
    destroyGeofenceMap();
    if (state.activeTab !== 'location') return;
    const host = root.querySelector<HTMLElement>('#google-geofence-map-host');
    if (!host) return;

    const mapZones: MapGeofenceZone[] = state.zones.map((z) => ({
      id: z.id,
      name: z.name,
      type:
        z.zoneType === 'SCHOOL'
          ? 'school'
          : z.zoneType === 'RESTRICTED'
            ? 'restricted'
            : 'home',
      lat: z.lat ?? 48.1486,
      lng: z.lng ?? 17.1077,
      radiusMeters: z.radiusMeters,
      active: true,
    }));

    const childLocations = recentPings.map((p, idx) => ({
      childId: `ping-${idx}`,
      name: p.childName,
      lat: p.lat,
      lng: p.lng,
      updatedAt: p.recordedAt,
    }));

    geofenceMapHandle = mountGoogleGeofenceMap(host, {
      apiKey: mapsApiKey,
      language: state.locale,
      region: state.locale === 'sk' ? 'SK' : 'US',
      theme: 'light',
      zones: mapZones,
      childLocations,
      onAddZone: (zone) => {
        const zoneType =
          zone.type === 'school'
            ? 'SCHOOL'
            : zone.type === 'restricted'
              ? 'RESTRICTED'
              : 'HOME';
        state = {
          ...state,
          zones: [
            ...state.zones,
            {
              id: zone.id,
              name: zone.name,
              radiusMeters: zone.radiusMeters,
              cx: 0,
              cy: 0,
              lat: zone.lat,
              lng: zone.lng,
              zoneType,
              activeChildren: [],
            },
          ],
        };
        if (api.getToken()) {
          void api.createGeofence({
            name: zone.name,
            lat: zone.lat,
            lng: zone.lng,
            radiusMeters: zone.radiusMeters,
            zoneType,
          });
        }
      },
      onDeleteZone: (zoneId) => {
        state = {
          ...state,
          zones: state.zones.filter((z) => z.id !== zoneId),
        };
        if (api.getToken()) {
          void api.deleteGeofence(zoneId);
        }
      },
    });
  };

  const showToast = (msg: string): void => {
    state = { ...state, toast: msg };
    render();
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      state = { ...state, toast: null };
      render();
    }, 2800);
  };

  const pendingCount = (): number =>
    state.questProofs.filter((q) => q.status === 'pending').length +
    state.askRequests.filter((a) => a.status === 'pending').length;

  const disconnectSse = (): void => {
    if (stopSse) {
      stopSse();
      stopSse = null;
    }
    sseConnected = false;
  };

  const refreshOverview = async (silent = false): Promise<void> => {
    const res = await api.getOverview();
    if (!res.ok || !res.data) {
      if (res.offline) {
        isLive = false;
        if (!silent) showToast(gl(state.locale, 'offlineMode'));
      } else if (res.status === 401) {
        api.logout();
        disconnectSse();
        isLive = false;
      }
      render();
      return;
    }

    isLive = true;
    const data = res.data;
    const rawChildren = asArray(data.children);
    const nextChildren = mapOverviewChildren(rawChildren);
    const childrenById = new Map<string, string>(nextChildren.map((c) => [c.id, c.name]));

    const detectedByPkg = new Map<string, InstalledAppInfo>();
    for (const c of rawChildren) {
      for (const d of asArray(c.devices)) {
        for (const app of asArray(d.installedApps)) {
          const packageName = String(app.packageName ?? '').trim();
          if (!packageName) continue;
          const prev = detectedByPkg.get(packageName);
          const usedMinutesToday = Number(app.usedMinutesToday ?? 0);
          if (!prev || usedMinutesToday >= (prev.usedMinutesToday ?? 0)) {
            detectedByPkg.set(packageName, {
              packageName,
              label: String(app.label ?? packageName),
              category: String(app.category ?? 'App'),
              isSystemApp: Boolean(app.isSystemApp ?? false),
              usedMinutesToday,
              lastDetectedAt: typeof app.lastDetectedAt === 'string' ? app.lastDetectedAt : undefined,
            });
          }
        }
      }
    }
    const nextInstalledApps = [...detectedByPkg.values()].sort((a, b) =>
      a.label.localeCompare(b.label),
    );

    const nextProofs = mapOverviewProofs(
      asArray(data.pendingSubmissions ?? data.submissions ?? data.questSubmissions),
      childrenById,
    );
    const nextExceptions = mapOverviewExceptions(
      asArray(data.pendingExceptions ?? data.exceptions),
      childrenById,
    );

    const nextTamper: TamperEvent[] = asArray(data.tamperEvents).map((ev, idx) => ({
      id: String(ev.id ?? `tm-${idx}`),
      deviceName: String(ev.deviceName ?? ev.deviceId ?? 'Device'),
      severity: String(ev.severity ?? 'MEDIUM').toUpperCase() === 'HIGH' ? 'HIGH' : 'MEDIUM',
      message: String(ev.message ?? ev.type ?? 'Tamper event'),
      timestamp: String(ev.timestamp ?? ev.recordedAt ?? '').slice(11, 16) || 'Now',
    }));

    recentPings = asArray(data.locationPings).slice(-5).reverse().map((p) => ({
      childName: childrenById.get(String(p.childId ?? '')) ?? String(p.childName ?? 'Child'),
      lat: Number(p.lat ?? 0),
      lng: Number(p.lng ?? 0),
      recordedAt: String(p.recordedAt ?? '').slice(11, 19) || 'Now',
    }));

    const rulesObj = data.rules && typeof data.rules === 'object' ? (data.rules as Record<string, unknown>) : null;
    const nextNetworkPolicy = rulesObj
      ? {
          ...state.networkPolicy,
          browserMode:
            rulesObj.browserMode === 'ALLOWLIST_ONLY'
              ? ('ALLOWLIST_ONLY' as const)
              : ('BLOCKLIST_PLUS_SERVICES' as const),
          blockedServices: Array.isArray(rulesObj.blockedServices)
            ? rulesObj.blockedServices.map(String)
            : state.networkPolicy.blockedServices,
          allowlistDomains: Array.isArray(rulesObj.allowlistDomains)
            ? rulesObj.allowlistDomains.map(String)
            : state.networkPolicy.allowlistDomains,
          blockedDomains: Array.isArray(rulesObj.blockedDomains)
            ? rulesObj.blockedDomains.map(String)
            : state.networkPolicy.blockedDomains,
        }
      : state.networkPolicy;

    const rawZones = asArray(data.geofences ?? data.zones);
    const nextZones = rawZones.map((z, idx) => ({
      id: String(z.id ?? z.zoneId ?? `zone-${idx}`),
      name: String(z.name ?? 'Zone'),
      radiusMeters: Number(z.radiusMeters ?? 150),
      cx: 0,
      cy: 0,
      lat: Number(z.lat ?? 48.1486),
      lng: Number(z.lng ?? 17.1077),
      zoneType:
        z.zoneType === 'SCHOOL' || z.zoneType === 'RESTRICTED'
          ? z.zoneType
          : ('HOME' as const),
      activeChildren: Array.isArray(z.activeChildren) ? z.activeChildren.map(String) : [],
    }));

    const rawAppLimits: AppLimitRule[] =
      rulesObj && Array.isArray(rulesObj.appLimits)
        ? asArray(rulesObj.appLimits).map((r) => ({
            packageName: String(r.packageName ?? ''),
            label: String(r.label ?? r.packageName ?? ''),
            category: typeof r.category === 'string' ? r.category : undefined,
            blocked: Boolean(r.blocked),
            dailyLimitMinutes: Math.max(0, Number(r.dailyLimitMinutes ?? 60)),
            childSelfCapMinutes:
              typeof r.childSelfCapMinutes === 'number' ? r.childSelfCapMinutes : null,
            updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : undefined,
          })).filter((r) => r.packageName.length > 0)
        : (state.appLimits ?? []);
    const nextAppLimits = mergeInstalledAppsWithLimits(nextInstalledApps, rawAppLimits);

    const defaults = buildDefaultCategoryLimits();
    const nextCategoryLimits: CategoryLimit[] =
      rulesObj && Array.isArray(rulesObj.categoryLimits) && rulesObj.categoryLimits.length > 0
        ? asArray(rulesObj.categoryLimits).map((cl) => {
            const def = defaults.find((d) => d.category === String(cl.category));
            return {
              category: String(cl.category ?? 'OTHER') as CategoryLimit['category'],
              labelSk: String(cl.labelSk ?? def?.labelSk ?? cl.category ?? 'Ostatné'),
              labelEn: String(def?.labelEn ?? cl.category ?? 'Other'),
              dailyLimitMinutes: Number(cl.dailyLimitMinutes ?? def?.dailyLimitMinutes ?? 60),
              blocked: Boolean(cl.blocked),
              updatedAt: typeof cl.updatedAt === 'string' ? cl.updatedAt : undefined,
            };
          })
        : (state.categoryLimits && state.categoryLimits.length > 0 ? state.categoryLimits : defaults);

    const wfObj =
      rulesObj && rulesObj.webFilter && typeof rulesObj.webFilter === 'object'
        ? (rulesObj.webFilter as Record<string, unknown>)
        : null;
    const nextWebFilter: WebFilterPolicy = wfObj
      ? {
          enabled: wfObj.enabled !== false,
          safeSearch: wfObj.safeSearch !== false,
          blockedServices: Array.isArray(wfObj.blockedServices)
            ? wfObj.blockedServices.map(String)
            : nextNetworkPolicy.blockedServices,
          blockedDomains: Array.isArray(wfObj.blockedDomains)
            ? wfObj.blockedDomains.map(String)
            : nextNetworkPolicy.blockedDomains,
          allowlistDomains: Array.isArray(wfObj.allowlistDomains)
            ? wfObj.allowlistDomains.map(String)
            : nextNetworkPolicy.allowlistDomains,
          browserMode:
            wfObj.browserMode === 'ALLOWLIST_ONLY' ? 'ALLOWLIST_ONLY' : 'BLOCKLIST_PLUS_SERVICES',
        }
      : {
          enabled: state.webFilter?.enabled ?? true,
          safeSearch: state.webFilter?.safeSearch ?? true,
          blockedServices: nextNetworkPolicy.blockedServices,
          blockedDomains: nextNetworkPolicy.blockedDomains,
          allowlistDomains: nextNetworkPolicy.allowlistDomains,
          browserMode: nextNetworkPolicy.browserMode,
        };

    const nextRoutines: Routine[] = Array.isArray(data.routines)
      ? (data.routines as Routine[])
      : (state.routines ?? []);
    const nextHabits: HabitGoalItem[] = Array.isArray(data.habits)
      ? (data.habits as HabitGoalItem[])
      : (state.habits ?? []);
    const nextMessages: ParentMessageItem[] = Array.isArray(data.parentMessages)
      ? (data.parentMessages as ParentMessageItem[])
      : (state.parentMessages ?? []);

    const firstDevice = nextChildren.flatMap((c) => c.devices)[0];
    state = {
      ...state,
      children: nextChildren,
      questProofs: nextProofs,
      askRequests: nextExceptions,
      tamperLog: nextTamper,
      networkPolicy: nextNetworkPolicy,
      installedApps: nextInstalledApps,
      appLimits: nextAppLimits,
      categoryLimits: nextCategoryLimits,
      webFilter: nextWebFilter,
      routines: nextRoutines,
      habits: nextHabits,
      parentMessages: nextMessages,
      zones: nextZones,
      selectedDeviceForBreakGlass:
        nextChildren.flatMap((c) => c.devices).some((d) => d.id === state.selectedDeviceForBreakGlass)
          ? state.selectedDeviceForBreakGlass
          : (firstDevice?.id ?? ''),
    };
    render();
  };

  const connectRealtime = (): void => {
    disconnectSse();
    if (!api.getToken()) return;
    stopSse = api.subscribeRealtime(
      (ev) => {
        void refreshOverview(true);
        if (ev.type === 'TAMPER_EVENT') showToast('Tamper alert received');
        else if (ev.type === 'QUEST_SUBMITTED') showToast('New quest proof submitted');
      },
      (connected) => {
        sseConnected = connected;
        render();
      },
    );
  };

  const syncPolicyToBackend = async (): Promise<void> => {
    if (!api.getToken()) return;
    const res = await api.updateServices({
      blockedServices: state.networkPolicy.blockedServices,
      browserMode: state.networkPolicy.browserMode,
      allowlistDomains: state.networkPolicy.allowlistDomains,
      blockedDomains: state.networkPolicy.blockedDomains,
    });
    if (!res.ok && res.offline) showToast(gl(state.locale, 'offlineMode'));
  };

  const renderEmptyFamilySetup = (): string => {
    const L = state.locale;
    return `
      <section class="card">
        <div class="row" style="flex-wrap:wrap">
          <div>
            <h2 class="card-title">${icons.shield(18)} ${esc(gl(L, 'emptyFamilyTitle'))}</h2>
            <p style="margin:4px 0 0;font-size:14px;color:var(--text-muted)">${esc(gl(L, 'emptyFamilySubtitle'))}</p>
          </div>
        </div>
        <div class="grid-2">
          <div class="card" style="box-shadow:none;background:var(--bg-canvas)">
            <strong style="font-size:14px">${esc(gl(L, 'createFamilyTitle'))}</strong>
            <input id="setup-family-name" class="input" placeholder="${esc(gl(L, 'familyNamePlaceholder'))}" />
            <button class="btn btn-primary" data-action="create-family">${esc(gl(L, 'createFamilyBtn'))}</button>
          </div>
          <div class="card" style="box-shadow:none;background:var(--bg-canvas)">
            <strong style="font-size:14px">${esc(gl(L, 'addChildTitle'))}</strong>
            <div style="display:flex;flex-direction:column;gap:8px">
              <input id="setup-child-name" class="input" placeholder="${esc(gl(L, 'childNamePlaceholder'))}" />
              <div class="aq-slider-group">
                <div class="aq-slider-header">
                  <label class="aq-slider-label" for="setup-child-age">${esc(gl(L, 'childAgePlaceholder'))}</label>
                  <span class="slider-val tabular" data-slider-badge-for="setup-child-age">10 ${esc(gl(L, 'ageUnit'))}</span>
                </div>
                <input id="setup-child-age" class="aq-slider" type="range" min="3" max="18" step="1" value="10" data-slider-unit=" ${esc(gl(L, 'ageUnit'))}" />
              </div>
            </div>
            <button class="btn btn-safe" data-action="add-child">${esc(gl(L, 'addChildBtn'))}</button>
          </div>
        </div>
      </section>
    `;
  };

  const formatTotpDisplay = (code: string): string =>
    code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;

  const renderTotpCard = (L: Locale): string => {
    const pct = Math.max(0, Math.min(100, (totpSecondsLeft / 300) * 100));
    return `
      <section class="card" aria-label="${esc(gl(L, 'totpCardTitle'))}">
        <div class="row" style="flex-wrap:wrap">
          <h2 class="card-title">${icons.key(18)} ${esc(gl(L, 'totpCardTitle'))}</h2>
          <span class="status-pill pill-pending tabular" data-live-totp-secs>Platný ešte ${esc(formatLiveCountdown(totpSecondsLeft))} (${totpSecondsLeft}s)</span>
        </div>
        <div class="live-totp-track">
          <div class="live-totp-fill" data-live-totp-bar style="width:${pct.toFixed(1)}%"></div>
        </div>
        <div class="row" style="flex-wrap:wrap">
          <span class="tabular" data-live-totp-code style="font-size:28px;font-weight:800;letter-spacing:0.14em;color:var(--text-guard)">
            ${esc(formatTotpDisplay(currentTotpCode))}
          </span>
          <button class="btn" data-action="copy-totp-uri">${esc(gl(L, 'totpCopyUriBtn'))}</button>
        </div>
      </section>
    `;
  };

  const renderOverview = (): string => {
    const L = state.locale;
    if (!api.getToken() && !activeUserUid) {
      return `
        <section class="card" style="max-width:540px">
          <h2 class="card-title">${icons.shield(20)} ${esc(gl(L, 'welcomeTitle'))}</h2>
          <p style="margin:0;font-size:14px;color:var(--text-muted)">${esc(gl(L, 'welcomeSubtitle'))}</p>
          <div class="row-wrap">
            <button class="btn btn-primary" data-action="open-auth">${esc(gl(L, 'signIn'))}</button>
            <button class="btn" data-action="open-register">${esc(gl(L, 'register'))}</button>
          </div>
        </section>
      `;
    }

    if (state.children.length === 0) {
      return renderEmptyFamilySetup();
    }

    const overdraft = totalOverdraftMinutes(state.children);
    const totalDevices = state.children.reduce((s, c) => s + c.devices.length, 0);
    const onlineDevices = state.children.reduce(
      (s, c) => s + c.devices.filter((d) => d.online).length,
      0,
    );

    const activeRoutinesCount = (state.routines ?? []).filter((r) => r.enabled).length;
    const webEnabled = state.webFilter?.enabled !== false;

    return `
      ${
        overdraft > 0
          ? `<div class="alert-banner" role="alert">
               ${icons.alert(18)}
               <span>${esc(formatOverdraftAlert(L, overdraft))}</span>
             </div>`
          : ''
      }
      <section class="card" style="flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap">
        <div class="row-wrap">
          <div class="brand-mark">${icons.shield(20)}</div>
          <div>
            <div style="font-size:15px;font-weight:700">${esc(gl(L, 'webShieldLabel'))}</div>
            <div style="font-size:12px;color:var(--text-muted)">
              ${webEnabled ? esc(gl(L, 'webShieldOn')) : esc(gl(L, 'webShieldOff'))}
              · ${activeRoutinesCount} ${esc(gl(L, 'activeRoutinesLabel'))}
            </div>
          </div>
        </div>
        <button
          class="toggle ${webEnabled ? 'on' : ''}"
          data-action="toggle-web-shield"
          role="switch"
          aria-checked="${webEnabled}"
          aria-label="${esc(gl(L, 'webShieldLabel'))}"
        ></button>
      </section>

      <div class="grid-4">
        <div class="card">
          <span class="kpi-label">${esc(gl(L, 'activeChildren'))}</span>
          <span class="kpi-value tabular">${state.children.length}</span>
        </div>
        <div class="card">
          <span class="kpi-label">${esc(gl(L, 'pendingApprovals'))}</span>
          <span class="kpi-value tabular" style="color: var(--pending)">${pendingCount()}</span>
        </div>
        <div class="card">
          <span class="kpi-label">${esc(gl(L, 'devicesOnline'))}</span>
          <span class="kpi-value tabular" style="color: var(--safe)">${onlineDevices}/${totalDevices}</span>
        </div>
        <div class="card">
          <span class="kpi-label">${esc(gl(L, 'blockedServices'))}</span>
          <span class="kpi-value tabular">${state.networkPolicy.blockedServices.length}</span>
        </div>
      </div>

      <div class="grid-2">
        ${state.children
          .map((child) => {
            const sp = poolPercent(child.sharedPool);
            const rem = Math.max(0, child.sharedPool.limitMinutes - child.sharedPool.usedMinutes);
            const spTier = remainingTimeColorTier(rem, child.sharedPool.limitMinutes);
            const spBarClass = `time-bar-${spTier}`;
            return `
              <section class="card" aria-label="${esc(child.name)}">
                <div class="row">
                  <div class="row-wrap" style="flex:1;min-width:0">
                    <div class="pixel-hero-frame" aria-hidden="true">${renderPixelHeroSvg(child.avatar, 64)}</div>
                    <div>
                      <h2 class="card-title">${esc(child.name)} · ${child.age}y</h2>
                      <div style="font-size:12px;color:var(--text-muted)">
                        ${icons.mapPin(13)} ${esc(child.zone)}
                        ${child.avatarClass ? ` · <span class="status-pill pill-neutral" style="padding:2px 8px;font-size:11px">${esc(child.avatarClass)}</span>` : ''}
                        ${
                          typeof child.childSelfDailyLimitMinutes === 'number' &&
                          child.childSelfDailyLimitMinutes < child.sharedPool.limitMinutes
                            ? ` <span class="status-pill pill-safe" style="padding:2px 8px;font-size:11px">${esc(gl(L, 'childSelfLimitBadge'))}: ${child.childSelfDailyLimitMinutes}m</span>`
                            : ''
                        }
                      </div>
                      <div style="font-size:11px;color:var(--text-muted);margin-top:2px" data-live-sync-age>
                        ${state.stateUpdatedAtMs ? `Posledná synchronizácia pred ${Math.max(0, Math.floor((Date.now() - state.stateUpdatedAtMs) / 1000))}s` : ''}
                      </div>
                    </div>
                  </div>
                  <span class="status-pill ${spTier === 'red' ? 'pill-danger' : spTier === 'amber' ? 'pill-pending' : 'pill-safe'} tabular" data-live-child-rem="${esc(child.id)}">
                    ${esc(formatLiveCountdown(Math.max(0, child.sharedPool.limitMinutes * 60 - (child.usedSecondsToday ?? child.sharedPool.usedMinutes * 60))))}
                  </span>
                </div>

                <div class="row-wrap" style="justify-content:space-between;padding-top:4px">
                  <div class="row-wrap">
                    <span class="status-pill pill-neutral tabular">🪙 ${child.cosmeticGems ?? 50} ${esc(gl(L, 'cosmeticGemsLabel'))}</span>
                    <span class="status-pill pill-pending tabular">💎 ${child.coins ?? 0} ${esc(gl(L, 'parentCoinsLabel'))}</span>
                  </div>
                  <div class="row-wrap">
                    <button class="chip" style="cursor:pointer" data-action="grant-coins" data-id="${esc(child.id)}" data-amount="10">+10 💎</button>
                    <button class="chip" style="cursor:pointer" data-action="grant-coins" data-id="${esc(child.id)}" data-amount="25">+25 💎</button>
                    <button class="btn" data-action="open-child-manage" data-id="${esc(child.id)}">${esc(gl(L, 'manageChildBtn'))}</button>
                  </div>
                </div>

                <div class="progress-wrap">
                  <div class="row" style="font-size:12px">
                    <strong>${esc(gl(L, 'sharedPool'))}</strong>
                    <span class="tabular" style="color:var(--text-muted)">${sp}%</span>
                  </div>
                  <div class="progress-track">
                    <div class="progress-fill ${spBarClass}" data-live-child-bar="${esc(child.id)}" style="width:${sp}%"></div>
                  </div>
                </div>

                <div style="display:flex;flex-direction:column;gap:8px;padding-top:4px;border-top:1px solid var(--border)">
                  ${
                    child.devices.length === 0
                      ? `<div style="font-size:12px;color:var(--text-muted)">${esc(gl(L, 'noDevicesYet'))}</div>`
                      : child.devices
                          .map((dev) => {
                            const dp = poolPercent(dev.devicePool);
                            const dpColor =
                              dp >= 100 ? 'var(--danger)' : dp >= 80 ? 'var(--pending)' : 'var(--text-guard)';
                            return `
                              <div class="row-wrap" style="justify-content:space-between;padding-top:4px">
                  <div class="row-wrap">
                    <span class="status-pill pill-neutral tabular">🪙 ${child.cosmeticGems ?? 50} ${esc(gl(L, 'cosmeticGemsLabel'))}</span>
                    <span class="status-pill pill-pending tabular">💎 ${child.coins ?? 0} ${esc(gl(L, 'parentCoinsLabel'))}</span>
                  </div>
                  <div class="row-wrap">
                    <button class="chip" style="cursor:pointer" data-action="grant-coins" data-id="${esc(child.id)}" data-amount="10">+10 💎</button>
                    <button class="chip" style="cursor:pointer" data-action="grant-coins" data-id="${esc(child.id)}" data-amount="25">+25 💎</button>
                    <button class="btn" data-action="open-child-manage" data-id="${esc(child.id)}">${esc(gl(L, 'manageChildBtn'))}</button>
                  </div>
                </div>

                <div class="progress-wrap">
                                <div class="row" style="font-size:13px">
                                  <span style="display:inline-flex;align-items:center;gap:6px">
                                    <span style="width:8px;height:8px;border-radius:50%;background:${dev.online ? 'var(--safe)' : 'var(--danger)'}"></span>
                                    <strong>${esc(dev.name)}</strong>
                                    <span class="status-pill pill-neutral">${esc(dev.platform)}</span>
                                  </span>
                                  <span class="tabular" style="font-size:12px;color:var(--text-muted)">
                                    ${esc(gl(L, 'perDevicePool'))}: ${dev.devicePool.usedMinutes}/${dev.devicePool.limitMinutes}m
                                  </span>
                                </div>
                                <div class="progress-track">
                                  <div class="progress-fill" style="width:${dp}%;background:${dpColor}"></div>
                                </div>
                              </div>
                            `;
                          })
                          .join('')
                  }
                </div>
              </section>
            `;
          })
          .join('')}
      </div>

      <section class="card" aria-label="${esc(gl(L, 'parentMessageCardTitle'))}">
        <h2 class="card-title">${icons.inbox(18)} ${esc(gl(L, 'parentMessageCardTitle'))}</h2>
        <div class="row" style="flex-wrap:wrap">
          <select id="pm-child-select" class="select" style="max-width:180px">
            ${state.children.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}
          </select>
          <input id="pm-text-input" class="input" style="flex:1;min-width:220px" placeholder="${esc(gl(L, 'parentMessagePlaceholder'))}" />
          <button class="btn btn-primary" data-action="send-parent-message">${esc(gl(L, 'sendParentMessageBtn'))}</button>
        </div>
      </section>

      <div class="grid-2">
        ${renderTotpCard(L)}

        <section class="card" aria-label="${esc(gl(L, 'coParentsTitle'))}">
          <h2 class="card-title">${icons.shield(18)} ${esc(gl(L, 'coParentsTitle'))}</h2>
          <div class="row-wrap">
            ${(state.coParentEmails ?? []).map((em) => `<span class="chip">${esc(em)}</span>`).join('')}
          </div>
          <div class="row">
            <input id="coparent-email-input" class="input" type="email" placeholder="${esc(gl(L, 'coParentPlaceholder'))}" />
            <button class="btn btn-safe" data-action="add-coparent">${esc(gl(L, 'addCoParentBtn'))}</button>
          </div>
        </section>
      </div>

      <section class="card" aria-label="${esc(gl(L, 'auditLogTitle'))}">
        <h2 class="card-title">${icons.clock(18)} ${esc(gl(L, 'auditLogTitle'))}</h2>
        ${
          (state.auditLog ?? []).length === 0
            ? `<div style="font-size:13px;color:var(--text-muted)">${esc(gl(L, 'noAuditYet'))}</div>`
            : `<div class="table-wrap">
                 <table>
                   <thead><tr><th>Time</th><th>Parent</th><th>Action</th></tr></thead>
                   <tbody>
                     ${(state.auditLog ?? [])
                       .slice(0, 10)
                       .map(
                         (a) => `<tr>
                                   <td class="tabular">${new Date(a.timestampMs).toISOString().slice(11, 19)}</td>
                                   <td><strong>${esc(a.actorEmail)}</strong></td>
                                   <td>${esc(a.summarySk)}</td>
                                 </tr>`,
                       )
                       .join('')}
                   </tbody>
                 </table>
               </div>`
        }
      </section>
    `;
  };

  const renderInbox = (): string => {
    const L = state.locale;
    return `
      ${
        state.children.length > 0
          ? `<section class="card">
               <h2 class="card-title">${icons.check(18)} ${esc(gl(L, 'createQuestTitle'))}</h2>
               <div class="grid-3">
                 <select id="quest-child-select" class="select">
                   ${state.children.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}
                 </select>
                 <input id="quest-title-input" class="input" placeholder="${esc(gl(L, 'questTitlePlaceholder'))}" />
                 <select id="quest-type-select" class="select">
                   <option value="CHORE">CHORE</option>
                   <option value="HOMEWORK">HOMEWORK</option>
                   <option value="READING">READING</option>
                   <option value="EXERCISE">EXERCISE</option>
                   <option value="HABIT">HABIT</option>
                 </select>
               </div>
                 <div class="row-wrap" style="justify-content:space-between;align-items:flex-end;gap:14px">
                   <div class="row-wrap" style="flex:1;gap:16px">
                     <div class="aq-slider-group" style="max-width:220px">
                       <div class="aq-slider-header">
                         <label class="aq-slider-label" for="quest-coins-input">${esc(gl(L, 'parentCoinsLabel'))}</label>
                         <span class="slider-val tabular" data-slider-badge-for="quest-coins-input">30 💎</span>
                       </div>
                       <input id="quest-coins-input" class="aq-slider" type="range" min="5" max="100" step="5" value="30" data-slider-unit=" 💎" />
                     </div>
                     <div class="aq-slider-group" style="max-width:220px">
                       <div class="aq-slider-header">
                         <label class="aq-slider-label" for="quest-xp-input">XP</label>
                         <span class="slider-val tabular" data-slider-badge-for="quest-xp-input">50 XP</span>
                       </div>
                       <input id="quest-xp-input" class="aq-slider" type="range" min="10" max="200" step="10" value="50" data-slider-unit=" XP" />
                     </div>
                     <label style="display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:600;cursor:pointer;min-height:44px">
                       <input id="quest-requires-photo" type="checkbox" ${questRequiresPhoto ? 'checked' : ''} />
                       ${esc(gl(L, 'requiresPhotoLabel'))}
                     </label>
                   </div>
                   <button class="btn btn-primary aq-slider-btn" data-action="create-quest">${esc(gl(L, 'createQuestBtn'))}</button>
                 </div>
             </section>`
          : ''
      }

      <section class="card">
        <h2 class="card-title">${icons.camera(18)} ${esc(gl(L, 'questProofs'))}</h2>
        ${
          state.questProofs.length === 0
            ? `<div style="font-size:13px;color:var(--text-muted)">${esc(gl(L, 'noProofsYet'))}</div>`
            : `<div class="grid-2">
                 ${state.questProofs
                   .map((item) => {
                     const badgeClass =
                       item.status === 'approved'
                         ? 'pill-safe'
                         : item.status === 'denied'
                           ? 'pill-danger'
                           : 'pill-pending';
                     const badgeLabel = gl(L, item.status);
                     return `
                       <article class="card" style="box-shadow:none;background:var(--bg-canvas)">
                         <div class="row">
                           <div>
                             <div style="font-size:12px;font-weight:600;color:var(--text-muted)">${esc(item.childName)} · ${esc(item.questType)} · ${esc(item.submittedAt)}</div>
                             <h3 style="margin:2px 0 0;font-size:15px">${esc(item.title)}</h3>
                           </div>
                           <div class="row-wrap">
                             ${
                               item.requiresPhotoProof !== false
                                 ? `<span class="status-pill pill-neutral">${icons.camera(12)} ${esc(gl(L, 'photoRequiredBadge'))}</span>`
                                 : ''
                             }
                             <span class="status-pill ${badgeClass}">${esc(badgeLabel)}</span>
                           </div>
                         </div>

                         <div class="proof-preview">
                           ${
                             item.proofDataUrl
                               ? `<img class="proof-thumb" style="object-fit:cover" src="${esc(item.proofDataUrl)}" alt="${esc(gl(L, 'photoProofAlt'))}" />`
                               : `<div class="proof-thumb">${icons.camera(22)}</div>`
                           }
                           <div style="font-size:13px">
                             <div>${esc(item.proofCaption)}</div>
                             <div style="margin-top:4px;font-size:12px;color:var(--safe);font-weight:600" class="tabular">
                               +${item.rewardCoins} Coins · +${item.rewardMinutes} min
                             </div>
                           </div>
                         </div>

                         ${
                           item.status === 'pending'
                             ? `
                               <input
                                 class="input"
                                 data-comment-id="${esc(item.id)}"
                                 placeholder="${esc(gl(L, 'commentPlaceholder'))}"
                                 value="${esc(draftComments.get(item.id) ?? '')}"
                               />
                               <div class="row-wrap">
                                 <button class="btn btn-safe" data-action="approve-quest" data-id="${esc(item.id)}">
                                   ${icons.check(15)} ${esc(t(L, 'common.approve'))}
                                 </button>
                                 <button class="btn btn-danger" data-action="deny-quest" data-id="${esc(item.id)}">
                                   ${icons.x(15)} ${esc(t(L, 'common.deny'))}
                                 </button>
                               </div>
                             `
                             : item.parentComment
                               ? `<div style="font-size:12px;color:var(--text-muted)">Note: ${esc(item.parentComment)}</div>`
                               : ''
                         }
                       </article>
                     `;
                   })
                   .join('')}
               </div>`
        }
      </section>

      <section class="card">
        <h2 class="card-title">${icons.clock(18)} ${esc(gl(L, 'askRequests'))}</h2>
        ${
          state.askRequests.length === 0
            ? `<div style="font-size:13px;color:var(--text-muted)">${esc(gl(L, 'noRequestsYet'))}</div>`
            : state.askRequests
                .map((req) => {
                  const badgeClass =
                    req.status === 'approved'
                      ? 'pill-safe'
                      : req.status === 'denied'
                        ? 'pill-danger'
                        : 'pill-pending';
                  return `
                    <div class="row" style="flex-wrap:wrap;padding:10px 0;border-bottom:1px solid var(--border)">
                      <div>
                        <strong>${esc(req.childName)}</strong> requested
                        <strong>+${req.requestedMinutes} min</strong> for <strong>${esc(req.appName)}</strong>
                        <div style="font-size:13px;color:var(--text-muted)">"${esc(req.reason)}" · ${esc(req.submittedAt)}</div>
                      </div>
                      <div class="row-wrap">
                        ${
                          req.status === 'pending'
                            ? `
                              <button class="btn btn-safe" data-action="approve-ask" data-id="${esc(req.id)}">
                                ${icons.check(15)} ${esc(t(L, 'common.approve'))}
                              </button>
                              <button class="btn btn-danger" data-action="deny-ask" data-id="${esc(req.id)}">
                                ${icons.x(15)} ${esc(t(L, 'common.deny'))}
                              </button>
                            `
                            : `<span class="status-pill ${badgeClass}">${esc(gl(L, req.status))}</span>`
                        }
                      </div>
                    </div>
                  `;
                })
                .join('')
        }
      </section>

      <section class="card" aria-label="${esc(gl(L, 'habitsSectionTitle'))}">
        <h2 class="card-title">${icons.check(18)} ${esc(gl(L, 'habitsSectionTitle'))}</h2>
        ${
          (() => {
            const pending = (state.habits ?? []).filter(
              (h) => h.valuationStatus === 'PENDING_PARENT_VALUATION',
            );
            if (pending.length === 0) return '';
            return `
              <div class="card" style="box-shadow:none;background:var(--pending-soft);border-color:var(--gold)">
                <strong style="font-size:13px">${esc(gl(L, 'valuationQueueTitle'))} (${pending.length})</strong>
                <div style="display:flex;flex-direction:column;gap:10px">
                  ${pending
                    .map((h) => {
                      const coinsVal = draftValuationCoins.get(h.habitId) ?? h.rewardCoins ?? 10;
                      return `
                        <div class="routine-card" style="background:var(--bg-surface)">
                          <div class="row" style="flex-wrap:wrap">
                            <strong>
                              ${esc(h.icon)} ${esc(h.title)}
                              <span class="status-pill pill-neutral" style="margin-left:6px">
                                ${h.kind === 'GOAL' ? esc(gl(L, 'kindGoalBadge')) : esc(gl(L, 'kindHabitBadge'))}
                              </span>
                            </strong>
                            <div class="row-wrap">
                              <button class="chip" style="cursor:pointer" data-action="val-preset" data-id="${esc(h.habitId)}" data-coins="0">${esc(gl(L, 'weightNone'))}</button>
                              <button class="chip" style="cursor:pointer" data-action="val-preset" data-id="${esc(h.habitId)}" data-coins="10">${esc(gl(L, 'weightLight'))}</button>
                              <button class="chip" style="cursor:pointer" data-action="val-preset" data-id="${esc(h.habitId)}" data-coins="20">${esc(gl(L, 'weightMedium'))}</button>
                              <button class="chip" style="cursor:pointer" data-action="val-preset" data-id="${esc(h.habitId)}" data-coins="40">${esc(gl(L, 'weightHeavy'))}</button>
                              <div class="aq-slider-group" style="max-width:200px;min-width:140px">
                                <div class="aq-slider-header">
                                  <label class="aq-slider-label" for="val-coins-${esc(h.habitId)}">${esc(gl(L, 'parentCoinsLabel'))}</label>
                                  <span class="slider-val tabular" data-slider-badge-for="val-coins-${esc(h.habitId)}">${coinsVal} 💎</span>
                                </div>
                                <input id="val-coins-${esc(h.habitId)}" class="aq-slider" type="range" min="0" max="100" step="5" data-val-coins-id="${esc(h.habitId)}" data-slider-unit=" 💎" value="${coinsVal}" />
                              </div>
                              <button class="btn btn-safe aq-slider-btn" data-action="val-confirm" data-id="${esc(h.habitId)}">${esc(gl(L, 'valuationConfirmBtn'))}</button>
                            </div>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </div>
            `;
          })()
        }
        ${
          state.children.length > 0
            ? `<div class="row" style="flex-wrap:wrap">
                 <select id="habit-child-select" class="select" style="max-width:160px">
                   ${state.children.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}
                 </select>
                 <input id="habit-title-input" class="input" style="flex:1;min-width:180px" placeholder="${esc(gl(L, 'habitTitlePlaceholder'))}" />
                 <input id="habit-note-input" class="input" style="flex:1;min-width:180px" placeholder="${esc(gl(L, 'habitNotePlaceholder'))}" />
                 <div class="aq-slider-group" style="max-width:180px">
                   <div class="aq-slider-header">
                     <label class="aq-slider-label" for="habit-xp-input">XP</label>
                     <span class="slider-val tabular" data-slider-badge-for="habit-xp-input">25 XP</span>
                   </div>
                   <input id="habit-xp-input" class="aq-slider" type="range" min="10" max="150" step="5" value="25" data-slider-unit=" XP" />
                 </div>
                 <div class="aq-slider-group" style="max-width:180px">
                   <div class="aq-slider-header">
                     <label class="aq-slider-label" for="habit-coins-input">${esc(gl(L, 'parentCoinsLabel'))}</label>
                     <span class="slider-val tabular" data-slider-badge-for="habit-coins-input">15 💎</span>
                   </div>
                   <input id="habit-coins-input" class="aq-slider" type="range" min="0" max="100" step="5" value="15" data-slider-unit=" 💎" />
                 </div>
                 <button class="btn btn-safe aq-slider-btn" data-action="create-habit">${esc(gl(L, 'createHabitBtn'))}</button>
               </div>`
            : ''
        }
        ${
          (state.habits ?? []).length === 0
            ? `<div style="font-size:13px;color:var(--text-muted)">${esc(gl(L, 'noHabitsYet'))}</div>`
            : `<div class="grid-2">
                 ${(state.habits ?? [])
                   .map(
                     (h) => `
                       <div class="routine-card">
                         <div class="row">
                           <strong>
                             ${esc(h.icon)} ${esc(h.title)}
                             <span class="status-pill pill-neutral" style="margin-left:6px">
                               ${h.kind === 'GOAL' ? esc(gl(L, 'kindGoalBadge')) : esc(gl(L, 'kindHabitBadge'))}
                             </span>
                           </strong>
                           <div class="row-wrap">
                             <span class="status-pill pill-pending tabular">🔥 ${h.streakDays}d</span>
                             <button class="btn btn-danger" data-action="delete-habit" data-id="${esc(h.habitId)}">${esc(gl(L, 'deleteRoutineBtn'))}</button>
                           </div>
                         </div>
                         <div style="font-size:12px;color:var(--text-muted)">
                           ${h.createdBy === 'PARENT' ? 'Parent' : 'Child'} · +${h.rewardXp} XP · +${h.rewardCoins} coins
                           ${h.parentNote ? ` · "${esc(h.parentNote)}"` : ''}
                         </div>
                       </div>
                     `,
                   )
                   .join('')}
               </div>`
        }
      </section>
    `;
  };

  const renderRules = (): string => {
    const L = state.locale;
    const pol = state.networkPolicy;
    const webFilter = state.webFilter ?? {
      enabled: true,
      safeSearch: true,
      blockedServices: pol.blockedServices,
      blockedDomains: pol.blockedDomains,
      allowlistDomains: pol.allowlistDomains,
      browserMode: pol.browserMode,
    };
    const blockedSet = new Set(webFilter.blockedServices);
    const appUsageByPkg = new Map<string, number>();
    for (const app of state.installedApps ?? []) {
      appUsageByPkg.set(app.packageName, app.usedMinutesToday ?? 0);
    }
    const appLimits = mergeInstalledAppsWithLimits(state.installedApps ?? [], state.appLimits ?? []);
    const categoryLimits =
      state.categoryLimits && state.categoryLimits.length > 0
        ? state.categoryLimits
        : buildDefaultCategoryLimits();

    return `
      <div class="row" style="flex-wrap:wrap">
        <div class="segmented-control" role="tablist" aria-label="Apps and Web Filter">
          <button class="seg-btn ${rulesSegment === 'apps' ? 'active' : ''}" data-action="rules-segment" data-segment="apps">
            ${esc(gl(L, 'segmentApps'))}
          </button>
          <button class="seg-btn ${rulesSegment === 'web' ? 'active' : ''}" data-action="rules-segment" data-segment="web">
            ${esc(gl(L, 'segmentWeb'))}
          </button>
        </div>
      </div>

      ${
        rulesSegment === 'apps'
          ? `
            <section class="card" aria-label="${esc(gl(L, 'categoryLimitsTitle'))}">
              <div class="row" style="flex-wrap:wrap">
                <h2 class="card-title">${icons.rules(18)} ${esc(gl(L, 'categoryLimitsTitle'))}</h2>
                <div class="row-wrap">
                  <button class="btn btn-primary aq-slider-btn" data-action="apply-category-presets">${esc(gl(L, 'applyPresetsBtn'))}</button>
                  <button class="btn aq-slider-btn" data-action="save-categories">${esc(gl(L, 'saveCategoriesBtn'))}</button>
                </div>
              </div>
              <div class="grid-2">
                ${categoryLimits
                  .map((cl) => {
                    const label = L === 'sk' ? cl.labelSk : cl.labelEn;
                    const isUnlimited = cl.dailyLimitMinutes < 0;
                    const isBlocked = Boolean(cl.blocked) && !isUnlimited;
                    const sliderVal = isUnlimited ? 240 : Math.max(15, Math.min(240, cl.dailyLimitMinutes || 60));
                    const valueText = isBlocked
                      ? esc(gl(L, 'appBlockedLabel'))
                      : isUnlimited
                        ? esc(gl(L, 'unlimitedAllowedPill'))
                        : `${cl.dailyLimitMinutes} min`;
                    const sliderId = `cat-slider-${cl.category}`;
                    return `
                      <div class="card" style="box-shadow:none;background:var(--bg-canvas);padding:14px">
                        <div class="row" style="flex-wrap:wrap">
                          <label for="${esc(sliderId)}" style="font-size:13px;font-weight:600">${esc(label)}</label>
                          <span class="status-pill ${isBlocked ? 'pill-danger' : 'pill-safe'} tabular" data-slider-badge-for="${esc(sliderId)}">${valueText}</span>
                        </div>
                        <div class="aq-slider-row">
                          <input
                            id="${esc(sliderId)}"
                            class="aq-slider"
                            style="flex:1;min-width:120px"
                            type="range"
                            min="15"
                            max="240"
                            step="15"
                            value="${sliderVal}"
                            data-category-slider="${esc(cl.category)}"
                            data-slider-unit=" min"
                            ${isUnlimited ? 'disabled' : ''}
                            aria-label="${esc(label)} daily limit"
                          />
                          <button
                            class="btn aq-slider-btn ${isUnlimited ? 'btn-safe' : ''}"
                            data-action="cat-toggle-unlimited"
                            data-cat="${esc(cl.category)}"
                            aria-pressed="${isUnlimited}"
                          >
                            ${esc(gl(L, 'unlimitedToggleLabel'))}
                          </button>
                          <button
                            class="btn btn-primary aq-slider-btn"
                            data-action="cat-confirm"
                            data-cat="${esc(cl.category)}"
                          >
                            ${esc(gl(L, 'confirmBtn'))}
                          </button>
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            </section>

            <section class="card" aria-label="${esc(gl(L, 'installedAppsTitle'))}">
              <div class="row" style="flex-wrap:wrap">
                <div>
                  <h2 class="card-title">${icons.devices(18)} ${esc(gl(L, 'installedAppsTitle'))}</h2>
                  <div style="font-size:12px;color:var(--text-muted)">${esc(gl(L, 'installedAppsSubtitle'))}</div>
                </div>
                ${
                  appLimits.length > 0
                    ? `<button class="btn btn-primary aq-slider-btn" data-action="save-app-limits">${esc(gl(L, 'saveAppLimitsBtn'))}</button>`
                    : ''
                }
              </div>
              ${
                appLimits.length === 0
                  ? `<div style="font-size:13px;color:var(--text-muted)">${esc(gl(L, 'noInstalledAppsYet'))}</div>`
                  : `<div style="display:flex;flex-direction:column;gap:10px">
                       ${appLimits
                         .map((rule) => {
                           const usedToday = appUsageByPkg.get(rule.packageName) ?? 0;
                           const isBlocked = Boolean(rule.blocked);
                           const isUnlimited = !isBlocked && Boolean(rule.unlimited || rule.dailyLimitMinutes < 0);
                           const sliderVal = rule.dailyLimitMinutes > 0 ? Math.max(15, Math.min(240, rule.dailyLimitMinutes)) : 60;
                           const rem = isUnlimited ? 1 : Math.max(0, rule.dailyLimitMinutes - usedToday);
                           const tier = isBlocked ? 'red' : isUnlimited ? 'green' : remainingTimeColorTier(rem, rule.dailyLimitMinutes);
                           const pct = isBlocked || isUnlimited
                             ? 100
                             : Math.min(100, Math.round((rem / Math.max(1, rule.dailyLimitMinutes)) * 100));
                           const sliderId = `app-slider-${rule.packageName.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
                           const badgeText = isBlocked
                             ? esc(gl(L, 'appBlockedLabel'))
                             : isUnlimited
                               ? esc(gl(L, 'unlimitedAllowedPill'))
                               : `${sliderVal} min`;
                           return `
                             <div class="service-tile ${isBlocked ? 'blocked' : ''}" style="flex-direction:column;align-items:stretch;gap:10px">
                               <div class="row" style="flex-wrap:wrap">
                                 <div style="min-width:180px;flex:1">
                                   <div style="font-size:13px;font-weight:600">
                                     <label for="${esc(sliderId)}">${esc(rule.label)}</label>
                                     ${rule.category ? `<span class="status-pill pill-neutral" style="margin-left:6px">${esc(rule.category)}</span>` : ''}
                                     <span class="status-pill ${isBlocked ? 'pill-danger' : 'pill-safe'} tabular" style="margin-left:6px" data-slider-badge-for="${esc(sliderId)}">${badgeText}</span>
                                     ${
                                       typeof rule.childSelfCapMinutes === 'number' &&
                                       rule.childSelfCapMinutes > 0 &&
                                       !isUnlimited &&
                                       rule.childSelfCapMinutes < rule.dailyLimitMinutes
                                         ? `<span class="status-pill pill-safe" style="margin-left:6px">${esc(gl(L, 'childSelfLimitBadge'))}: ${rule.childSelfCapMinutes}m</span>`
                                         : ''
                                     }
                                   </div>
                                   <div style="font-size:11px;color:var(--text-muted)">
                                     ${developerMode ? `${esc(rule.packageName)} · ` : ''}<span class="tabular">${usedToday} ${esc(gl(L, 'usedTodaySuffix'))}</span>
                                     ${
                                       !isBlocked && !isUnlimited
                                         ? ` · <span class="tabular" style="font-weight:600;color:var(--gold-bright)" data-live-app-rem="${esc(rule.packageName)}">${esc(formatLiveCountdown(Math.max(0, rule.dailyLimitMinutes * 60 - (rule.usedSecondsToday ?? usedToday * 60))))}</span>`
                                         : ''
                                     }
                                   </div>
                                 </div>
                                 <div class="aq-slider-row">
                                   <input
                                     id="${esc(sliderId)}"
                                     class="aq-slider"
                                     style="width:150px"
                                     type="range"
                                     min="15"
                                     max="240"
                                     step="5"
                                     data-app-limit-pkg="${esc(rule.packageName)}"
                                     data-app-limit-label="${esc(rule.label)}"
                                     data-slider-unit=" min"
                                     aria-label="${esc(rule.label)} daily limit"
                                     ${isUnlimited || isBlocked ? 'disabled' : ''}
                                     value="${sliderVal}"
                                   />
                                   <button
                                     class="btn aq-slider-btn ${isUnlimited ? 'btn-safe' : ''}"
                                     data-action="app-toggle-unlimited"
                                     data-pkg="${esc(rule.packageName)}"
                                     data-label="${esc(rule.label)}"
                                     aria-pressed="${isUnlimited}"
                                   >
                                     ${esc(gl(L, 'unlimitedToggleLabel'))}
                                   </button>
                                   <button
                                     class="btn btn-primary aq-slider-btn"
                                     data-action="app-limit-confirm"
                                     data-pkg="${esc(rule.packageName)}"
                                     data-label="${esc(rule.label)}"
                                     data-slider-id="${esc(sliderId)}"
                                   >
                                     ${esc(gl(L, 'confirmBtn'))}
                                   </button>
                                   <button
                                     class="btn aq-slider-btn ${isBlocked ? 'btn-danger' : 'btn-safe'}"
                                     data-action="toggle-app-block"
                                     data-pkg="${esc(rule.packageName)}"
                                     data-label="${esc(rule.label)}"
                                   >
                                     ${isBlocked ? esc(gl(L, 'appBlockedLabel')) : esc(gl(L, 'appAllowedLabel'))}
                                   </button>
                                 </div>
                               </div>
                               <div class="progress-track">
                                 <div class="progress-fill time-bar-${tier}" data-live-app-bar="${esc(rule.packageName)}" style="width:${pct}%"></div>
                               </div>
                             </div>
                           `;
                         })
                         .join('')}
                     </div>`
              }
            </section>
          `
          : `
            <section class="card">
              <div class="row" style="flex-wrap:wrap">
                <div>
                  <h2 class="card-title">${icons.shield(18)} ${esc(gl(L, 'webShieldLabel'))}</h2>
                  <div style="font-size:12px;color:var(--text-muted)">
                    ${webFilter.enabled ? esc(gl(L, 'webShieldOn')) : esc(gl(L, 'webShieldOff'))}
                  </div>
                </div>
                <div class="row-wrap">
                  <button
                    class="toggle ${webFilter.enabled ? 'on' : ''}"
                    data-action="toggle-web-shield"
                    role="switch"
                    aria-checked="${webFilter.enabled}"
                    aria-label="${esc(gl(L, 'webShieldLabel'))}"
                  ></button>
                  <button class="btn btn-primary" data-action="save-web-filter">${esc(gl(L, 'saveWebFilterBtn'))}</button>
                </div>
              </div>

              <div style="font-size:13px;font-weight:600;color:var(--text-muted)">${esc(gl(L, 'webPresetsTitle'))}</div>
              <div class="row-wrap">
                ${WEB_FILTER_PRESETS.map((p) => {
                  const isBlocked = blockedSet.has(p.id);
                  return `<button class="preset-chip ${isBlocked ? 'blocked' : ''}" data-action="toggle-service" data-id="${esc(p.id)}">
                            ${isBlocked ? '✕' : '○'} ${esc(L === 'sk' ? p.labelSk : p.labelEn)}
                          </button>`;
                }).join('')}
              </div>

              <div class="row" style="padding-top:8px;border-top:1px solid var(--border)">
                <input id="block-input" class="input" placeholder="${esc(gl(L, 'blockSitePlaceholder'))}" />
                <button class="btn btn-danger" data-action="add-block">${esc(gl(L, 'blockSiteBtn'))}</button>
              </div>
              <div class="row-wrap">
                ${pol.blockedDomains
                  .map(
                    (d) => `<span class="chip">${esc(d)} <button class="chip-remove" data-action="remove-block" data-domain="${esc(d)}" aria-label="Remove ${esc(d)}">×</button></span>`,
                  )
                  .join('')}
              </div>
            </section>

            <section class="card" aria-label="${esc(gl(L, 'blockedPagePreviewTitle'))}">
              <h3 class="card-title">${icons.shield(18)} ${esc(gl(L, 'blockedPagePreviewTitle'))}</h3>
              <div style="background:#141413;color:#FAFAF9;border-radius:16px;padding:28px 24px;text-align:center;border:1px solid #343430;display:flex;flex-direction:column;align-items:center;gap:12px">
                <div style="width:52px;height:52px;border-radius:14px;background:#20201E;border:2px solid #EAB308;display:grid;place-items:center;color:#EAB308">
                  ${icons.shield(28)}
                </div>
                <div style="font-size:18px;font-weight:700">${esc(gl(L, 'blockedPageHeading'))}</div>
                <span style="padding:5px 14px;border-radius:999px;border:1px solid #EAB308;color:#FACC15;font-size:12px;font-weight:700">
                  ${esc(pol.blockedDomains[0] ?? 'tiktok.com')}
                </span>
                <p style="margin:0;max-width:420px;font-size:13px;color:#A8A8A2">${esc(gl(L, 'blockedPageBody'))}</p>
                <span style="margin-top:4px;padding:8px 18px;border-radius:10px;background:#EAB308;color:#141413;font-size:13px;font-weight:700">
                  ${esc(gl(L, 'blockedPageBackBtn'))}
                </span>
              </div>
            </section>
          `
      }
    `;
  };

  const renderLocation = (): string => {
    const L = state.locale;
    const templates = buildRoutineTemplates();
    const routines = state.routines ?? [];
    const holidays = state.holidays ?? [];
    const pubCount = holidays.filter((h) => h.kind === 'PUBLIC_HOLIDAY').length;
    const schCount = holidays.filter((h) => h.kind === 'SCHOOL_HOLIDAY' || h.kind === 'FAMILY_VACATION').length;
    const dayNames = L === 'sk' ? ['Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne'] : ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

    return `
      <section class="card">
        <div class="row" style="flex-wrap:wrap">
          <h2 class="card-title">${icons.clock(18)} ${esc(gl(L, 'routinesNav'))}</h2>
          <div class="row-wrap">
            <select id="holiday-country-select" class="select" style="width:auto">
              ${SUPPORTED_COUNTRIES.map(
                (c) => `<option value="${c.code}" ${selectedCountry === c.code ? 'selected' : ''}>${c.code} · ${esc(L === 'sk' ? c.labelSk : c.labelEn)}</option>`,
              ).join('')}
            </select>
            <button class="btn" data-action="load-holidays">${esc(gl(L, 'loadHolidaysBtn'))}</button>
            <button class="btn btn-primary" data-action="new-routine">${esc(gl(L, 'newRoutineBtn'))}</button>
          </div>
        </div>
        ${
          holidays.length > 0
            ? `<div class="status-pill pill-safe" style="align-self:flex-start">${esc(selectedCountry)} · ${pubCount} public · ${schCount} school</div>`
            : ''
        }

        <div style="font-size:12px;font-weight:600;color:var(--text-muted)">${esc(gl(L, 'quickStartTemplates'))}</div>
        <div class="grid-3">
          ${templates
            .map(
              (tpl) => `
                <article class="routine-card routine-card-clickable" data-action="open-template-editor" data-template-id="${esc(tpl.routineId)}">
                  <div class="row">
                    <strong style="font-size:14px">${esc(tpl.icon)} ${esc(tpl.name)}</strong>
                    <button class="btn btn-safe" data-action="add-routine-template" data-template-id="${esc(tpl.routineId)}">+</button>
                  </div>
                  <div class="row-wrap">
                    ${tpl.conditions
                      .map((c) => {
                        const text =
                          c.type === 'TIME_WINDOW'
                            ? `${c.start}–${c.end}`
                            : c.type === 'DAYS_OF_WEEK'
                              ? c.days.map((d) => dayNames[d - 1] ?? d).join(' ')
                              : c.type === 'CALENDAR_DAY'
                                ? `${c.publicHolidayRule === 'SKIP_ON' || c.schoolHolidayRule === 'SKIP_ON' ? 'Skip holidays' : 'Holidays'}`
                                : c.type === 'LOCATION_GEOFENCE'
                                  ? c.zoneName
                                  : c.label;
                        return `<span class="chip">${esc(text)}</span>`;
                      })
                      .join('')}
                  </div>
                </article>
              `,
            )
            .join('')}
        </div>
      </section>

      ${
        routines.length > 0
          ? `<section class="card">
               <h2 class="card-title">${icons.rules(18)} ${esc(gl(L, 'activeRoutinesLabel'))}</h2>
               <div class="grid-2">
                 ${routines
                   .map(
                     (r) => `
                       <article class="routine-card routine-card-clickable ${r.enabled ? '' : 'disabled'}">
                         <div class="row" style="flex-wrap:wrap">
                           <strong style="cursor:pointer" data-action="edit-routine" data-id="${esc(r.routineId)}">${esc(r.icon)} ${esc(r.name)}</strong>
                           <div class="row-wrap">
                             <button
                               class="toggle ${r.enabled ? 'on' : ''}"
                               data-action="toggle-routine"
                               data-id="${esc(r.routineId)}"
                               role="switch"
                               aria-checked="${r.enabled}"
                             ></button>
                             <button class="btn" data-action="edit-routine" data-id="${esc(r.routineId)}">
                               ${esc(gl(L, 'editRoutineBtn'))}
                             </button>
                             <button class="btn btn-danger" data-action="delete-routine" data-id="${esc(r.routineId)}">
                               ${esc(gl(L, 'deleteRoutineBtn'))}
                             </button>
                           </div>
                         </div>
                         <div class="row-wrap">
                           ${r.conditions
                             .map((c) => {
                               const text =
                                 c.type === 'TIME_WINDOW'
                                   ? `${c.start}–${c.end}`
                                   : c.type === 'DAYS_OF_WEEK'
                                     ? c.days.map((d) => dayNames[d - 1] ?? d).join(' ')
                                     : c.type === 'CALENDAR_DAY'
                                       ? `Pub:${c.publicHolidayRule} / Sch:${c.schoolHolidayRule}`
                                       : c.type === 'LOCATION_GEOFENCE'
                                         ? c.zoneName
                                         : c.label;
                               return `<span class="chip">${esc(text)}</span>`;
                             })
                             .join('')}
                         </div>
                       </article>
                     `,
                   )
                   .join('')}
               </div>
             </section>`
          : ''
      }

      <section class="card">
        <div class="row">
          <h2 class="card-title">${icons.mapPin(18)} ${esc(gl(L, 'geofenceZones'))}</h2>
          <span class="status-pill ${mapsApiKey ? 'pill-safe' : 'pill-pending'}">
            ${mapsApiKey ? 'Google Maps API' : 'Manual Zone Mode'}
          </span>
        </div>
        <div id="google-geofence-map-host" style="min-height:360px;border-radius:var(--radius-md);overflow:hidden;border:1px solid var(--border)"></div>
        ${
          recentPings.length > 0
            ? `<div class="table-wrap">
                 <table>
                   <thead><tr><th>Time</th><th>Child</th><th>Coords</th></tr></thead>
                   <tbody>
                     ${recentPings
                       .map(
                         (p) => `<tr>
                                   <td class="tabular">${esc(p.recordedAt)}</td>
                                   <td><strong>${esc(p.childName)}</strong></td>
                                   <td class="tabular">${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}</td>
                                 </tr>`,
                       )
                       .join('')}
                   </tbody>
                 </table>
               </div>`
            : ''
        }
      </section>

      <section class="card">
        <h2 class="card-title">${icons.shield(18)} ${esc(gl(L, 'gdprSection'))}</h2>
        <p style="margin:0;font-size:14px;color:var(--text-muted)">${esc(gl(L, 'gdprDesc'))}</p>
        <div class="row-wrap">
          <button class="btn btn-primary" data-action="gdpr-export">
            ${icons.download(16)} ${esc(t(L, 'parent.gdprExport'))}
          </button>
          <button class="btn btn-danger" data-action="gdpr-open-erase">
            ${icons.trash(16)} ${esc(t(L, 'parent.gdprErase'))}
          </button>
        </div>
        ${
          state.gdprEraseCompleted
            ? `<div class="status-pill pill-danger" style="align-self:flex-start">Erasure request processed via /api/gdpr/erase</div>`
            : ''
        }
      </section>
    `;
  };

  const renderChildren = (): string => {
    const L = state.locale;
    const baseApps = mergeInstalledAppsWithLimits(state.installedApps ?? [], state.appLimits ?? []);
    const activeChild =
      selectedChildScope === 'ALL'
        ? null
        : state.children.find((c) => c.id === selectedChildScope) ?? null;

    if (selectedChildScope !== 'ALL' && !activeChild) {
      selectedChildScope = 'ALL';
    }

    const scopeBar = `
      <section class="card" style="padding:14px 18px">
        <div class="row-wrap" style="justify-content:space-between">
          <div class="row-wrap">
            <button
              class="btn ${selectedChildScope === 'ALL' ? 'btn-primary' : ''}"
              data-action="select-child-scope"
              data-scope="ALL"
            >
              ${esc(gl(L, 'allChildrenScope'))}
            </button>
            ${state.children
              .map(
                (c) => `
                  <button
                    class="btn ${selectedChildScope === c.id ? 'btn-primary' : ''}"
                    data-action="select-child-scope"
                    data-scope="${esc(c.id)}"
                  >
                    ${esc(c.name)} · ${c.age}y
                  </button>
                `,
              )
              .join('')}
          </div>
          <button class="btn btn-safe" data-action="toggle-add-child-form">${esc(gl(L, 'addChildScopeBtn'))}</button>
        </div>
        ${
          addChildFormOpen
            ? `<div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:12px;padding-top:12px;border-top:1px solid var(--border)">
                 <input id="children-new-name" class="input" style="flex:1;min-width:180px" placeholder="${esc(gl(L, 'childNamePlaceholder'))}" />
                 <div class="aq-slider-group" style="max-width:200px">
                   <div class="aq-slider-header">
                     <label class="aq-slider-label" for="children-new-age">${esc(gl(L, 'childAgePlaceholder'))}</label>
                     <span class="slider-val tabular" data-slider-badge-for="children-new-age">10 ${esc(gl(L, 'ageUnit'))}</span>
                   </div>
                   <input id="children-new-age" class="aq-slider" type="range" min="3" max="18" step="1" value="10" data-slider-unit=" ${esc(gl(L, 'ageUnit'))}" />
                 </div>
                 <button class="btn btn-primary aq-slider-btn" data-action="children-add-child">${esc(gl(L, 'addChildBtn'))}</button>
               </div>`
            : ''
        }
      </section>
    `;

    if (!activeChild) {
      return `
        ${scopeBar}
        <section class="card">
          <h2 class="card-title">${icons.clock(18)} ${esc(gl(L, 'bulkDailyLimitTitle'))}</h2>
          <div class="row-wrap">
            ${[60, 90, 120, 180]
              .map(
                (m) => `<button class="chip" style="cursor:pointer" data-action="bulk-limit-preset" data-minutes="${m}">${m} min</button>`,
              )
              .join('')}
            <button class="btn" data-action="bulk-limit-delta" data-delta="-15">−15 min</button>
            <button class="btn" data-action="bulk-limit-delta" data-delta="15">+15 min</button>
          <div class="aq-slider-row">
            <div class="aq-slider-group" style="min-width:200px;max-width:340px">
              <div class="aq-slider-header">
                <label class="aq-slider-label" for="bulk-limit-input">${esc(gl(L, 'bulkDailyLimitTitle'))}</label>
                <span class="slider-val tabular" data-slider-badge-for="bulk-limit-input">120 min</span>
              </div>
              <input id="bulk-limit-input" class="aq-slider" type="range" min="15" max="480" step="5" value="120" data-slider-unit=" min" />
            </div>
            <button class="btn btn-primary aq-slider-btn" data-action="bulk-limit-apply">${esc(gl(L, 'confirmBtn'))}</button>
          </div>
          <div class="row-wrap" style="padding-top:8px;border-top:1px solid var(--border)">
            <span style="font-size:13px;color:var(--text-muted)">${esc(gl(L, 'parentCoinsLabel'))}:</span>
            <button class="chip" style="cursor:pointer" data-action="bulk-grant-gems" data-amount="10">+10 💎</button>
            <button class="chip" style="cursor:pointer" data-action="bulk-grant-gems" data-amount="25">+25 💎</button>
          </div>
        </section>

        <section class="card">
          <div class="row" style="flex-wrap:wrap">
            <h2 class="card-title">${icons.devices(18)} ${esc(gl(L, 'bulkAppRulesTitle'))}</h2>
            ${
              baseApps.length > 0
                ? `<button class="btn btn-primary" data-action="bulk-apps-apply">${esc(gl(L, 'applyToAllBtn'))}</button>`
                : ''
            }
          </div>
          ${
            baseApps.length === 0
              ? `<div style="font-size:13px;color:var(--text-muted)">${esc(gl(L, 'noAppsForChildYet'))}</div>`
              : `<div style="display:flex;flex-direction:column;gap:8px">
                   ${baseApps
                     .map((rule) => {
                       const isBlocked = Boolean(rule.blocked);
                       const isUnlimited = !isBlocked && Boolean(rule.unlimited || rule.dailyLimitMinutes < 0);
                       const sliderVal = rule.dailyLimitMinutes > 0 ? Math.max(15, Math.min(240, rule.dailyLimitMinutes)) : 60;
                       const sliderId = `bulk-app-slider-${rule.packageName.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
                       const badgeText = isBlocked
                         ? esc(gl(L, 'appBlockedLabel'))
                         : isUnlimited
                           ? esc(gl(L, 'unlimitedAllowedPill'))
                           : `${sliderVal} min`;
                       return `
                         <div class="service-tile ${isBlocked ? 'blocked' : ''}" style="flex-wrap:wrap">
                           <div>
                             <div style="font-size:13px;font-weight:600">
                               <label for="${esc(sliderId)}">${esc(rule.label)}</label>
                               <span class="status-pill ${isBlocked ? 'pill-danger' : 'pill-safe'} tabular" style="margin-left:6px" data-slider-badge-for="${esc(sliderId)}">${badgeText}</span>
                             </div>
                             ${
                               developerMode
                                 ? `<div style="font-size:11px;color:var(--text-muted)">${esc(rule.packageName)}</div>`
                                 : ''
                             }
                           </div>
                           <div class="aq-slider-row">
                             <input
                               id="${esc(sliderId)}"
                               class="aq-slider"
                               style="width:150px"
                               type="range"
                               min="15"
                               max="240"
                               step="5"
                               data-bulk-app-pkg="${esc(rule.packageName)}"
                               data-slider-unit=" min"
                               ${isUnlimited || isBlocked ? 'disabled' : ''}
                               value="${sliderVal}"
                             />
                             <button
                               class="btn aq-slider-btn ${isUnlimited ? 'btn-safe' : ''}"
                               data-action="app-toggle-unlimited"
                               data-pkg="${esc(rule.packageName)}"
                               data-label="${esc(rule.label)}"
                               aria-pressed="${isUnlimited}"
                             >
                               ${esc(gl(L, 'unlimitedToggleLabel'))}
                             </button>
                             <button
                               class="btn btn-primary aq-slider-btn"
                               data-action="app-limit-confirm"
                               data-pkg="${esc(rule.packageName)}"
                               data-label="${esc(rule.label)}"
                               data-slider-id="${esc(sliderId)}"
                             >
                               ${esc(gl(L, 'confirmBtn'))}
                             </button>
                             <button
                               class="btn aq-slider-btn ${isBlocked ? 'btn-danger' : 'btn-safe'}"
                               data-action="toggle-app-block"
                               data-pkg="${esc(rule.packageName)}"
                               data-label="${esc(rule.label)}"
                             >
                               ${isBlocked ? esc(gl(L, 'appBlockedLabel')) : esc(gl(L, 'appAllowedLabel'))}
                             </button>
                           </div>
                         </div>
                       `;
                     })
                     .join('')}
                 </div>`
          }
        </section>

        ${
          state.children.length === 0
            ? `<section class="card"><div style="font-size:13px;color:var(--text-muted)">${esc(gl(L, 'noChildrenAddedYet'))}</div></section>`
            : `<div class="grid-2">
                 ${state.children
                   .map((c) => {
                     const pct = poolPercent(c.sharedPool);
                     const rem = Math.max(0, c.sharedPool.limitMinutes - c.sharedPool.usedMinutes);
                     const tier = remainingTimeColorTier(rem, c.sharedPool.limitMinutes);
                     return `
                       <article class="card">
                         <div class="row">
                           <div class="row-wrap" style="flex:1;min-width:0">
                             <div class="pixel-hero-frame" aria-hidden="true">${renderPixelHeroSvg(c.avatar, 64)}</div>
                             <div>
                               <h3 class="card-title">${esc(c.name)} · ${c.age}y</h3>
                               <div class="row-wrap" style="margin-top:6px">
                                 <span class="status-pill pill-neutral tabular">🪙 ${c.cosmeticGems ?? 50} Coins</span>
                                 <span class="status-pill pill-pending tabular">💎 ${c.coins ?? 0} Time Gems</span>
                               </div>
                             </div>
                           </div>
                           <span class="status-pill ${tier === 'red' ? 'pill-danger' : tier === 'amber' ? 'pill-pending' : 'pill-safe'} tabular" data-live-child-rem="${esc(c.id)}">
                             ${esc(formatLiveCountdown(Math.max(0, c.sharedPool.limitMinutes * 60 - (c.usedSecondsToday ?? c.sharedPool.usedMinutes * 60))))}
                           </span>
                         </div>
                         <div class="progress-track">
                           <div class="progress-fill time-bar-${tier}" data-live-child-bar="${esc(c.id)}" style="width:${pct}%"></div>
                         </div>
                         <div class="row" style="justify-content:flex-end">
                           <button class="btn btn-primary" data-action="select-child-scope" data-scope="${esc(c.id)}">
                             ${esc(gl(L, 'setRulesBtn'))}
                           </button>
                         </div>
                       </article>
                     `;
                   })
                   .join('')}
               </div>`
        }
      `;
    }

    const overridesByPkg = new Map<string, AppLimitRule>();
    for (const o of activeChild.appOverrides ?? []) {
      overridesByPkg.set(o.packageName, o);
    }
    const mergedChildApps = baseApps.map((r) => overridesByPkg.get(r.packageName) ?? r);
    const pct = poolPercent(activeChild.sharedPool);
    const rem = Math.max(0, activeChild.sharedPool.limitMinutes - activeChild.sharedPool.usedMinutes);
    const tier = remainingTimeColorTier(rem, activeChild.sharedPool.limitMinutes);
    const isEditingThis = editingChildId === activeChild.id;

    return `
      ${scopeBar}
      <section class="card">
        <div class="row" style="flex-wrap:wrap">
          ${
            isEditingThis
              ? `<div class="row-wrap" style="flex:1;align-items:flex-end;gap:12px">
                   <input id="edit-child-name" class="input" style="max-width:220px" value="${esc(activeChild.name)}" />
                   <div class="aq-slider-group" style="max-width:200px">
                     <div class="aq-slider-header">
                       <label class="aq-slider-label" for="edit-child-age">${esc(gl(L, 'childAgePlaceholder'))}</label>
                       <span class="slider-val tabular" data-slider-badge-for="edit-child-age">${activeChild.age} ${esc(gl(L, 'ageUnit'))}</span>
                     </div>
                     <input id="edit-child-age" class="aq-slider" type="range" min="3" max="18" step="1" value="${activeChild.age}" data-slider-unit=" ${esc(gl(L, 'ageUnit'))}" />
                   </div>
                   <button class="btn btn-primary aq-slider-btn" data-action="save-child-profile" data-id="${esc(activeChild.id)}">${esc(gl(L, 'saveChildBtn'))}</button>
                   <button class="btn aq-slider-btn" data-action="cancel-edit-child">${esc(t(L, 'common.cancel'))}</button>
                 </div>`
              : `<div>
                   <h2 class="card-title">${esc(activeChild.name)} · ${activeChild.age}y</h2>
                   <div class="row-wrap" style="margin-top:6px">
                     <span class="status-pill pill-neutral tabular">🪙 ${activeChild.cosmeticGems ?? 50} Coins</span>
                     <span class="status-pill pill-pending tabular">💎 ${activeChild.coins ?? 0} Time Gems</span>
                     <button class="chip" style="cursor:pointer" data-action="grant-coins" data-id="${esc(activeChild.id)}" data-amount="10">+10 💎</button>
                     <button class="chip" style="cursor:pointer" data-action="grant-coins" data-id="${esc(activeChild.id)}" data-amount="25">+25 💎</button>
                   </div>
                 </div>
                 <div class="row-wrap">
                   <button class="btn" data-action="start-edit-child" data-id="${esc(activeChild.id)}">${esc(gl(L, 'editChildBtn'))}</button>
                   <button class="btn btn-danger" data-action="remove-child" data-id="${esc(activeChild.id)}">${esc(gl(L, 'deleteChildBtn'))}</button>
                 </div>`
          }
        </div>
        <div class="progress-track">
          <div class="progress-fill time-bar-${tier}" style="width:${pct}%"></div>
        </div>
      </section>

      <section class="card">
        <h2 class="card-title">${icons.clock(18)} ${esc(gl(L, 'individualDailyLimitTitle'))}</h2>
        <div class="row-wrap">
          ${[60, 90, 120, 180]
            .map(
              (m) => `<button class="chip" style="cursor:pointer" data-action="child-limit-preset" data-id="${esc(activeChild.id)}" data-minutes="${m}">${m} min</button>`,
            )
            .join('')}
          <button class="btn" data-action="child-limit-delta" data-id="${esc(activeChild.id)}" data-delta="-15">−15 min</button>
          <button class="btn" data-action="child-limit-delta" data-id="${esc(activeChild.id)}" data-delta="15">+15 min</button>
          <div class="aq-slider-row">
            <div class="aq-slider-group" style="min-width:200px;max-width:340px">
              <div class="aq-slider-header">
                <label class="aq-slider-label" for="child-limit-input">${esc(gl(L, 'individualDailyLimitTitle'))}</label>
                <span class="slider-val tabular" data-slider-badge-for="child-limit-input">${Math.max(15, Math.min(480, activeChild.sharedPool.limitMinutes))} min</span>
              </div>
              <input id="child-limit-input" class="aq-slider" type="range" min="15" max="480" step="5" value="${Math.max(15, Math.min(480, activeChild.sharedPool.limitMinutes))}" data-slider-unit=" min" />
            </div>
            <button class="btn btn-primary aq-slider-btn" data-action="child-limit-apply" data-id="${esc(activeChild.id)}">${esc(gl(L, 'confirmBtn'))}</button>
          </div>
      </section>

      <section class="card">
        <h2 class="card-title">${icons.devices(18)} ${esc(gl(L, 'individualAppRulesTitle'))}</h2>
        ${
          mergedChildApps.length === 0
            ? `<div style="font-size:13px;color:var(--text-muted)">${esc(gl(L, 'noAppsForChildYet'))}</div>`
            : `<div style="display:flex;flex-direction:column;gap:8px">
                 ${mergedChildApps
                   .map((rule) => {
                     const isBlocked = Boolean(rule.blocked);
                     const isUnlimited = !isBlocked && Boolean(rule.unlimited || rule.dailyLimitMinutes < 0);
                     const sliderVal = rule.dailyLimitMinutes > 0 ? Math.max(15, Math.min(240, rule.dailyLimitMinutes)) : 60;
                     const sliderId = `child-app-slider-${activeChild.id}-${rule.packageName.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
                     const badgeText = isBlocked
                       ? esc(gl(L, 'appBlockedLabel'))
                       : isUnlimited
                         ? esc(gl(L, 'unlimitedAllowedPill'))
                         : `${sliderVal} min`;
                     return `
                       <div class="service-tile ${isBlocked ? 'blocked' : ''}" style="flex-wrap:wrap">
                         <div>
                           <div style="font-size:13px;font-weight:600">
                             <label for="${esc(sliderId)}">${esc(rule.label)}</label>
                             <span class="status-pill ${isBlocked ? 'pill-danger' : 'pill-safe'} tabular" style="margin-left:6px" data-slider-badge-for="${esc(sliderId)}">${badgeText}</span>
                           </div>
                           ${
                             developerMode
                               ? `<div style="font-size:11px;color:var(--text-muted)">${esc(rule.packageName)}</div>`
                               : ''
                           }
                         </div>
                         <div class="aq-slider-row">
                           <input
                             id="${esc(sliderId)}"
                             class="aq-slider"
                             style="width:150px"
                             type="range"
                             min="15"
                             max="240"
                             step="5"
                             data-child-app-limit-id="${esc(activeChild.id)}"
                             data-child-app-limit-pkg="${esc(rule.packageName)}"
                             data-child-app-limit-label="${esc(rule.label)}"
                             data-slider-unit=" min"
                             ${isUnlimited || isBlocked ? 'disabled' : ''}
                             value="${sliderVal}"
                           />
                           <button
                             class="btn aq-slider-btn ${isUnlimited ? 'btn-safe' : ''}"
                             data-action="child-app-toggle-unlimited"
                             data-id="${esc(activeChild.id)}"
                             data-pkg="${esc(rule.packageName)}"
                             data-label="${esc(rule.label)}"
                             aria-pressed="${isUnlimited}"
                           >
                             ${esc(gl(L, 'unlimitedToggleLabel'))}
                           </button>
                           <button
                             class="btn btn-primary aq-slider-btn"
                             data-action="child-app-confirm"
                             data-id="${esc(activeChild.id)}"
                             data-pkg="${esc(rule.packageName)}"
                             data-label="${esc(rule.label)}"
                             data-slider-id="${esc(sliderId)}"
                           >
                             ${esc(gl(L, 'confirmBtn'))}
                           </button>
                           <button
                             class="btn aq-slider-btn ${isBlocked ? 'btn-danger' : 'btn-safe'}"
                             data-action="child-toggle-app-block"
                             data-id="${esc(activeChild.id)}"
                             data-pkg="${esc(rule.packageName)}"
                             data-label="${esc(rule.label)}"
                           >
                             ${isBlocked ? esc(gl(L, 'appBlockedLabel')) : esc(gl(L, 'appAllowedLabel'))}
                           </button>
                         </div>
                       </div>
                     `;
                   })
                   .join('')}
               </div>`
        }
      </section>

      <section class="card">
        <h2 class="card-title">${icons.inbox(18)} ${esc(gl(L, 'parentMessageCardTitle'))}</h2>
        <div class="row" style="flex-wrap:wrap">
          <input id="child-pm-text" class="input" style="flex:1;min-width:220px" placeholder="${esc(gl(L, 'parentMessagePlaceholder'))}" />
          <button class="btn btn-primary" data-action="child-send-message" data-id="${esc(activeChild.id)}">${esc(gl(L, 'sendParentMessageBtn'))}</button>
        </div>
      </section>
    `;
  };

  const renderShop = (): string => {
    const L = state.locale;
    const rewards = state.rewards ?? [];
    return `
      <section class="card">
        <div class="row" style="flex-wrap:wrap">
          <h2 class="card-title">${icons.gift ? icons.gift(18) : icons.check(18)} ${esc(gl(L, 'navShop'))}</h2>
          <div class="row-wrap">
            <button class="btn btn-safe" data-action="shop-add-starter-pack">${esc(gl(L, 'shopAddStarterPack'))}</button>
            <button class="btn btn-primary" data-action="shop-new-reward">${esc(gl(L, 'shopNewReward'))}</button>
          </div>
        </div>
        ${
          rewards.length === 0
            ? `<div style="font-size:13px;color:var(--text-muted)">${esc(gl(L, 'shopEmpty'))}</div>`
            : `<div class="grid-2">
                 ${rewards
                   .map(
                     (rw) => `
                       <article class="routine-card">
                         <div class="row" style="flex-wrap:wrap">
                           <strong>${esc(rw.title)}</strong>
                           <span class="status-pill pill-pending tabular">💎 ${rw.costCoins} Time Gems</span>
                         </div>
                         ${rw.description ? `<div style="font-size:13px;color:var(--text-muted)">${esc(rw.description)}</div>` : ''}
                         <div class="row" style="flex-wrap:wrap">
                           <span class="status-pill pill-neutral tabular">${rw.bonusMinutes > 0 ? `+${rw.bonusMinutes} min` : 'Real-world'}</span>
                           <div class="row-wrap">
                             <button class="btn" data-action="shop-edit-reward" data-id="${esc(rw.id)}">${esc(gl(L, 'shopEditBtn'))}</button>
                             <button class="btn btn-danger" data-action="shop-delete-reward" data-id="${esc(rw.id)}">${esc(gl(L, 'shopDeleteBtn'))}</button>
                           </div>
                         </div>
                       </article>
                     `,
                   )
                   .join('')}
               </div>`
        }
      </section>
    `;
  };

  const renderSettings = (): string => {
    const L = state.locale;
    return `
      <section class="card" aria-label="${esc(gl(L, 'appearanceTitle'))}">
        <div class="row" style="flex-wrap:wrap">
          <div>
            <h2 class="card-title">${esc(gl(L, 'appearanceTitle'))}</h2>
            <p style="margin:4px 0 0;font-size:13px;color:var(--text-muted)">${esc(gl(L, 'appearanceDesc'))}</p>
          </div>
          <div class="segmented-control" role="radiogroup" aria-label="${esc(gl(L, 'appearanceTitle'))}">
            <button class="seg-btn ${themePreference === 'system' ? 'active' : ''}" data-action="set-theme" data-theme="system" role="radio" aria-checked="${themePreference === 'system'}" style="min-height:40px">${esc(gl(L, 'themeSystem'))}</button>
            <button class="seg-btn ${themePreference === 'light' ? 'active' : ''}" data-action="set-theme" data-theme="light" role="radio" aria-checked="${themePreference === 'light'}" style="min-height:40px">${esc(gl(L, 'themeLight'))}</button>
            <button class="seg-btn ${themePreference === 'dark' ? 'active' : ''}" data-action="set-theme" data-theme="dark" role="radio" aria-checked="${themePreference === 'dark'}" style="min-height:40px">${esc(gl(L, 'themeDark'))}</button>
          </div>
        </div>
      </section>

      ${renderTotpCard(L)}

      ${
        developerMode
          ? `<section class="card">
               <div class="row" style="flex-wrap:wrap">
                 <h2 class="card-title">Developer Diagnostics</h2>
                 <div class="row-wrap">
                   <button class="btn btn-primary" data-action="dev-test-ping">Test Sync Ping</button>
                   <button class="btn btn-danger" data-action="lock-dev-mode">${esc(gl(L, 'devLockHideBtn'))}</button>
                 </div>
               </div>
               <div class="grid-2" style="font-size:13px">
                 <div><strong>Auth UID:</strong> ${esc(activeUserUid ?? '—')}</div>
                 <div><strong>Auth Email:</strong> ${esc(activeUserEmail || '—')}</div>
                 <div><strong>Firestore Status:</strong> <span class="status-pill ${firestoreStatus === 'CONNECTED' ? 'pill-safe' : firestoreStatus === 'ERROR' ? 'pill-danger' : 'pill-neutral'}">${firestoreStatus}</span></div>
                 <div><strong>Doc Path:</strong> ${esc(activeFamilyId ? `families/${activeFamilyId}` : '—')}</div>
                 <div><strong>Last Pull:</strong> ${esc(lastPullAt)}</div>
                 <div><strong>Last Push:</strong> ${esc(lastPushAt)}</div>
                 <div><strong>Last Latency:</strong> ${lastLatencyMs !== null ? `${lastLatencyMs} ms` : '—'}</div>
                 <div><strong>Last Error:</strong> ${esc(lastSyncError || 'none')}</div>
               </div>
               <div class="code-block">${esc(syncLogs.length > 0 ? syncLogs.join('\n') : 'No sync events yet.')}</div>
               <details class="editor-details">
                 <summary><span>Raw stateJson</span><span>▾</span></summary>
                 <div class="code-block">${esc(rawFamilyState ? JSON.stringify(rawFamilyState, null, 2) : '{}')}</div>
               </details>
             </section>`
          : ''
      }

      <section class="card">
        <h2 class="card-title">${icons.shield(18)} ${esc(gl(L, 'gdprSection'))}</h2>
        <p style="margin:0;font-size:14px;color:var(--text-muted)">${esc(gl(L, 'gdprDesc'))}</p>
        <div class="row-wrap">
          <button class="btn btn-primary" data-action="gdpr-export">
            ${icons.download(16)} ${esc(t(L, 'parent.gdprExport'))}
          </button>
          <button class="btn btn-danger" data-action="gdpr-open-erase">
            ${icons.trash(16)} ${esc(t(L, 'parent.gdprErase'))}
          </button>
        </div>
      </section>

      <div style="text-align:center;padding:8px 0">
        <button
          data-action="version-tap"
          style="background:transparent;border:none;color:var(--text-muted);font-size:12px;opacity:0.65;cursor:default;padding:4px 8px"
        >AegisQuest v${APP_VERSION}</button>
      </div>
    `;
  };

  const renderDevices = (): string => {
    const L = state.locale;
    const platforms: GuardState['enrollmentPlatform'][] = [
      'android',
      'windows',
      'linux',
      'apple',
      'smart-tv',
    ];
    const info = getEnrollmentCommand(state.enrollmentPlatform);
    const allDevices = state.children.flatMap((c) => c.devices);
    const enrollCode = enrollResult?.enrollmentCode ?? enrollResult?.code ?? enrollResult?.token;

    return `
      <section class="card">
        <div class="row" style="flex-wrap:wrap">
          <h2 class="card-title">${icons.devices(18)} ${esc(gl(L, 'enrollment'))}</h2>
          <button class="btn btn-safe" data-action="generate-enroll">
            ${icons.key(14)} ${esc(gl(L, 'generateEnrollCode'))}
          </button>
        </div>
        <div class="row-wrap">
          ${platforms
            .map(
              (p) => `<button class="btn ${state.enrollmentPlatform === p ? 'btn-primary' : ''}" data-action="select-platform" data-platform="${p}">${esc(p)}</button>`,
            )
            .join('')}
        </div>
        <div class="row-wrap">
          <span class="status-pill pill-safe">${esc(gl(L, 'allInOneBadge'))}</span>
          <span style="font-size:13px;color:var(--text-muted)">${esc(gl(L, 'allInOneDesc'))}</span>
        </div>
        <div class="row-wrap">
          <a href="${ANDROID_APK_URL}" download class="btn btn-primary">${icons.download(15)} Android (.apk)</a>
          <a href="${WINDOWS_ZIP_URL}" download class="btn">${icons.download(15)} Windows (x64 .zip)</a>
          <a href="${LINUX_TAR_URL}" download class="btn">${icons.download(15)} Linux (x64 .tar.gz)</a>
          <a href="${GITHUB_RELEASES_PAGE}" target="_blank" rel="noopener" class="btn">GitHub Releases</a>
        </div>
        <div style="font-size:14px;font-weight:600">${esc(info.title)}</div>
        <ol style="margin:0;padding-left:18px;font-size:13px;color:var(--text-muted);display:flex;flex-direction:column;gap:4px">
          <li>Stiahni súbor pre svoje zariadenie (Android / Windows / Linux).</li>
          <li>Nainštaluj aplikáciu.</li>
          <li>Prihlás sa rodičovským účtom a vyber Rodičovské alebo Detské zariadenie.</li>
        </ol>
        ${
          state.enrollmentPlatform === 'android'
            ? `<div style="display:flex;flex-direction:column;gap:10px">
                 <div style="font-size:13px;font-weight:600;color:var(--text-muted)">${esc(gl(L, 'androidDualModeTitle'))}</div>
                 <div class="grid-2">
                   <article class="card" style="box-shadow:none;background:var(--safe-soft);border-color:#BBF7D0">
                     <div class="row">
                       <strong style="font-size:14px">${esc(gl(L, 'standardGuardTitle'))}</strong>
                       <span class="status-pill pill-safe">${esc(gl(L, 'standardGuardBadge'))}</span>
                     </div>
                     <p style="margin:0;font-size:13px;color:var(--text-primary)">${esc(gl(L, 'standardGuardDesc'))}</p>
                     <ol style="margin:0;padding-left:0;font-size:13px;display:flex;flex-direction:column;gap:4px;list-style:none">
                       <li>${esc(gl(L, 'standardGuardStep1'))}</li>
                       <li>${esc(gl(L, 'standardGuardStep2'))}</li>
                       <li>${esc(gl(L, 'standardGuardStep3'))}</li>
                     </ol>
                   </article>
                   <article class="card" style="box-shadow:none;background:var(--bg-canvas);border-color:var(--border-strong)">
                     <div class="row">
                       <strong style="font-size:14px">${esc(gl(L, 'fortressModeTitle'))}</strong>
                       <span class="status-pill pill-pending">${esc(gl(L, 'fortressModeBadge'))}</span>
                     </div>
                     <p style="margin:0;font-size:13px;color:var(--text-primary)">${esc(gl(L, 'fortressModeDesc'))}</p>
                     <ol style="margin:0;padding-left:0;font-size:13px;display:flex;flex-direction:column;gap:4px;list-style:none">
                       <li>${esc(gl(L, 'fortressModeStep1'))}</li>
                       <li>${esc(gl(L, 'fortressModeStep2'))}</li>
                       <li>${esc(gl(L, 'fortressModeStep3'))}</li>
                     </ol>
                   </article>
                 </div>
               </div>`
            : state.enrollmentPlatform === 'windows' ||
                state.enrollmentPlatform === 'linux' ||
                state.enrollmentPlatform === 'apple'
              ? `<div class="card" style="box-shadow:none;background:var(--bg-canvas)">
                   <div style="font-size:13px;color:var(--text-primary)">
                     ${esc(
                       state.enrollmentPlatform === 'windows'
                         ? gl(L, 'higherEnforcementWindows')
                         : state.enrollmentPlatform === 'linux'
                           ? gl(L, 'higherEnforcementLinux')
                           : gl(L, 'higherEnforcementApple'),
                     )}
                   </div>
                 </div>`
              : ''
        }
        <div style="font-size:13px;color:var(--text-muted)">${esc(info.hint)}</div>
        ${
          enrollCode
            ? `<div class="card" style="box-shadow:none;background:var(--bg-canvas)">
                 <div class="row">
                   <strong style="font-size:13px">${esc(gl(L, 'enrollCodeLabel'))}</strong>
                   <span class="status-pill pill-safe tabular">${esc(String(enrollCode))}</span>
                 </div>
                 ${
                   enrollResult?.qrPayload
                     ? `<div class="code-block">${esc(enrollResult.qrPayload)}</div>`
                     : ''
                 }
               </div>`
            : ''
        }
      </section>

      <section class="card">
        <h2 class="card-title">${icons.key(18)} ${esc(gl(L, 'breakGlassTitle'))}</h2>
        <p style="margin:0;font-size:14px;color:var(--text-muted)">${esc(gl(L, 'breakGlassDesc'))}</p>
        <div class="row" style="flex-wrap:wrap">
          <select id="bg-device-select" class="select" style="flex:1;min-width:200px">
            ${allDevices
              .map(
                (d) => `<option value="${esc(d.id)}" ${d.id === state.selectedDeviceForBreakGlass ? 'selected' : ''}>${esc(d.name)} (${esc(d.platform)})</option>`,
              )
              .join('')}
          </select>
          <input
            id="bg-nonce-input"
            class="input"
            style="flex:1;min-width:200px"
            placeholder="${esc(gl(L, 'breakGlassNoncePlaceholder'))}"
            value="${esc(breakGlassNonce)}"
          />
          <button class="btn btn-primary" data-action="sign-break-glass">
            ${icons.key(15)} ${esc(gl(L, 'generateToken'))}
          </button>
        </div>
        ${
          state.breakGlassToken
            ? `<div class="code-block">${esc(state.breakGlassToken)}</div>`
            : ''
        }
      </section>

      <section class="card">
        <h2 class="card-title">${icons.alert(18)} ${esc(gl(L, 'tamperLog'))}</h2>
        ${
          state.tamperLog.length === 0
            ? `<div style="font-size:13px;color:var(--text-muted)">${esc(gl(L, 'noTamperYet'))}</div>`
            : `<div class="table-wrap">
                 <table>
                   <thead><tr><th>Time</th><th>Device</th><th>Severity</th><th>Event</th></tr></thead>
                   <tbody>
                     ${state.tamperLog
                       .map(
                         (ev) => `
                           <tr>
                             <td class="tabular">${esc(ev.timestamp)}</td>
                             <td><strong>${esc(ev.deviceName)}</strong></td>
                             <td><span class="status-pill ${ev.severity === 'HIGH' ? 'pill-danger' : 'pill-pending'}">${esc(ev.severity)}</span></td>
                             <td>${esc(ev.message)}</td>
                           </tr>
                         `,
                       )
                       .join('')}
                   </tbody>
                 </table>
               </div>`
        }
      </section>
    `;
  };

  const render = (): void => {
    const L = state.locale;
    const session = api.getSession();
    const navItems: { id: GuardState['activeTab']; label: string; icon: string; badge?: number }[] = [
      { id: 'overview', label: gl(L, 'navOverview'), icon: icons.overview(17) },
      { id: 'children', label: gl(L, 'navChildren'), icon: icons.shield(17) },
      { id: 'rules', label: gl(L, 'navAppsWeb'), icon: icons.rules(17) },
      { id: 'location', label: gl(L, 'navRoutinesPlaces'), icon: icons.mapPin(17) },
      { id: 'inbox', label: gl(L, 'navQuestsHabits'), icon: icons.inbox(17), badge: pendingCount() },
      { id: 'shop', label: gl(L, 'navShop'), icon: icons.check(17) },
      { id: 'devices', label: gl(L, 'navDevicesShield'), icon: icons.devices(17) },
      { id: 'settings', label: gl(L, 'navSettings'), icon: icons.shield(17) },
    ];

    const body =
      state.activeTab === 'overview'
        ? renderOverview()
        : state.activeTab === 'children'
          ? renderChildren()
          : state.activeTab === 'inbox'
            ? renderInbox()
            : state.activeTab === 'rules'
              ? renderRules()
              : state.activeTab === 'location'
                ? renderLocation()
                : state.activeTab === 'shop'
                  ? renderShop()
                  : state.activeTab === 'settings'
                    ? renderSettings()
                    : renderDevices();

    root.innerHTML = `
      <div class="shell">
        <aside class="sidebar">
          <div class="brand-lockup">
            <div class="brand-mark">${icons.shield(20)}</div>
            <div>
              <div class="brand-title">${esc(t(L, 'parent.title'))}</div>
              <div class="brand-sub">${esc(t(L, 'brand.tagline'))}</div>
            </div>
          </div>

          <nav class="nav" aria-label="Primary navigation">
            ${navItems
              .map(
                (n) => `
                  <button class="nav-btn ${state.activeTab === n.id ? 'active' : ''}" data-action="nav" data-tab="${n.id}">
                    ${n.icon}
                    <span>${esc(n.label)}</span>
                    ${n.badge ? `<span class="nav-badge tabular">${n.badge}</span>` : ''}
                  </button>
                `,
              )
              .join('')}
          </nav>

          <div class="sidebar-footer">
            ${
              developerMode
                ? `<div style="font-size:11px;color:var(--text-muted);padding:0 4px">
                     ${firestoreStatus}
                   </div>`
                : ''
            }
            <div class="lang-toggle" role="group" aria-label="Language switcher">
              <button class="lang-btn ${L === 'sk' ? 'active' : ''}" data-action="set-locale" data-locale="sk">SK</button>
              <button class="lang-btn ${L === 'en' ? 'active' : ''}" data-action="set-locale" data-locale="en">EN</button>
            </div>
          </div>
        </aside>

        <main class="main">
          <header class="topbar">
            <div>
              <h1 class="page-title">${esc(navItems.find((n) => n.id === state.activeTab)?.label ?? '')}</h1>
              <p class="page-subtitle">${esc(
                typeof rawFamilyState?.familyName === 'string' && rawFamilyState.familyName.trim()
                  ? rawFamilyState.familyName
                  : gl(L, 'familyHubSubtitle'),
              )}</p>
            </div>
            <div class="row-wrap">
              <span class="status-pill ${isLive ? 'pill-safe' : 'pill-pending'}">
                ${icons.shield(14)} ${isLive ? esc(gl(L, 'liveMode')) : esc(gl(L, 'offlineMode'))}
              </span>
              ${
                session
                  ? `
                    <button class="btn" data-action="sync-overview">${esc(gl(L, 'syncNow'))}</button>
                    <button class="btn" data-action="logout">${esc(gl(L, 'signOut'))}</button>
                  `
                  : `
                    <button class="btn" data-action="open-register">${esc(gl(L, 'register'))}</button>
                    <button class="btn btn-primary" data-action="open-auth">${esc(gl(L, 'signIn'))}</button>
                  `
              }
            </div>
          </header>

          ${body}
        </main>
      </div>

      ${
        authModalOpen
          ? `<div class="modal-backdrop" role="dialog" aria-modal="true">
               <div class="modal">
                 <div class="row">
                   <h2 class="card-title">${authMode === 'login' ? esc(gl(L, 'signIn')) : esc(gl(L, 'register'))}</h2>
                   <button class="btn" data-action="toggle-auth-mode">${authMode === 'login' ? esc(gl(L, 'register')) : esc(gl(L, 'signIn'))}</button>
                 </div>
                 <button class="btn" data-action="google-auth" style="width:100%;justify-content:center">
                   ${icons.globe(16)} ${esc(gl(L, 'continueWithGoogle'))}
                 </button>
                 <div style="text-align:center;font-size:12px;color:var(--text-muted)">${esc(gl(L, 'orWithEmail'))}</div>
                 ${
                   authMode === 'register'
                     ? `<input id="auth-family" class="input" placeholder="${esc(gl(L, 'familyNamePlaceholder'))}" />`
                     : ''
                 }
                 <input id="auth-email" class="input" type="email" placeholder="parent@example.com" />
                 <input id="auth-password" class="input" type="password" placeholder="Password (min 6 chars)" />
                 ${authError ? `<div class="status-pill pill-danger">${esc(authError)}</div>` : ''}
                 <div class="row-wrap" style="justify-content:flex-end">
                   <button class="btn" data-action="close-auth">${esc(t(L, 'common.cancel'))}</button>
                   <button class="btn btn-primary" data-action="submit-auth">${authMode === 'login' ? esc(gl(L, 'signIn')) : esc(gl(L, 'register'))}</button>
                 </div>
               </div>
             </div>`
          : ''
      }

      ${
        state.gdprModalOpen
          ? `<div class="modal-backdrop" role="dialog" aria-modal="true">
               <div class="modal">
                 <h2 class="card-title" style="color:var(--danger)">${icons.alert(18)} ${esc(gl(L, 'confirmEraseTitle'))}</h2>
                 <p style="margin:0;font-size:14px;color:var(--text-muted)">${esc(gl(L, 'confirmEraseBody'))}</p>
                 <div class="row-wrap" style="justify-content:flex-end">
                   <button class="btn" data-action="gdpr-cancel-erase">${esc(t(L, 'common.cancel'))}</button>
                   <button class="btn btn-danger" data-action="gdpr-confirm-erase">${esc(gl(L, 'confirmEraseBtn'))}</button>
                 </div>
               </div>
             </div>`
          : ''
      }

      ${
        editingDraft
          ? (() => {
              const d = editingDraft;
              const dayNames = L === 'sk' ? ['Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne'] : ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
              const holidayOpts: Array<{ id: HolidayMatchRule; label: string }> = [
                { id: 'IGNORE', label: gl(L, 'holidayIgnore') },
                { id: 'ONLY_ON', label: gl(L, 'holidayOnlyOn') },
                { id: 'SKIP_ON', label: gl(L, 'holidaySkipOn') },
              ];
              const allCats = buildDefaultCategoryLimits();

              const isBlockFun =
                d.categoryMode === 'BLOCK' &&
                d.targetCategories.includes('VIDEO_GAMES') &&
                d.targetCategories.includes('SOCIAL');
              const isStudyOnly =
                d.categoryMode === 'ALLOW_ONLY' &&
                d.targetCategories.includes('EDUCATIONAL');
              const isNightQuiet =
                d.categoryMode === 'ALLOW_ONLY' &&
                d.targetCategories.length === 1 &&
                d.targetCategories[0] === 'TOOLS_CREATIVITY';
              const isHolidayBonus =
                d.overrideCategoryEnabled &&
                d.overrideCategory === 'VIDEO_GAMES' &&
                d.overrideCategoryMinutes === 90 &&
                d.bonusMinutes === 30;

              const summaryParts: string[] = [];
              if (d.publicHolidayRule !== 'IGNORE' || d.schoolHolidayRule !== 'IGNORE') {
                summaryParts.push(L === 'sk' ? 'Sviatky' : 'Holidays');
              }
              if (d.locationEnabled) {
                summaryParts.push(`${d.zoneName}`);
              }
              if (d.questsEnabled) {
                summaryParts.push(`${d.minCompletedQuests} ${L === 'sk' ? 'úloh' : 'quests'}`);
              }
              if (d.safeWebEnabled) {
                summaryParts.push(gl(L, 'webShieldLabel'));
              }
              if (d.bonusMinutes > 0 || d.bonusCoins > 0) {
                summaryParts.push(`+${d.bonusMinutes}m / +${d.bonusCoins}c`);
              }
              const advSummary =
                summaryParts.length > 0
                  ? summaryParts.join(' · ')
                  : L === 'sk'
                    ? 'Sviatky · Miesto · Úlohy · Kategórie · Web · Odmeny'
                    : 'Holidays · Location · Quests · Categories · Web · Rewards';

              return `
                <div class="modal-backdrop" role="dialog" aria-modal="true">
                  <div class="modal modal-wide">
                    <div class="row">
                      <h2 class="card-title">${d.isNew ? esc(gl(L, 'editorCreateTitle')) : esc(gl(L, 'editorEditTitle'))}</h2>
                      <div class="row-wrap">
                        <button class="btn" data-action="close-routine-editor">${esc(t(L, 'common.cancel'))}</button>
                        <button class="btn btn-primary" data-action="save-routine-editor">${esc(gl(L, 'saveRoutineBtn'))}</button>
                      </div>
                    </div>

                    ${
                      d.isNew
                        ? `<div class="row-wrap">
                             <span style="font-size:12px;font-weight:600;color:var(--text-muted)">${esc(gl(L, 'quickStartTemplates'))}:</span>
                             ${buildRoutineTemplates()
                               .map(
                                 (tpl) => `<button class="chip" data-action="apply-editor-template" data-template-id="${esc(tpl.routineId)}" style="cursor:pointer">${esc(tpl.icon)} ${esc(tpl.name)}</button>`,
                               )
                               .join('')}
                           </div>`
                        : ''
                    }

                    <div class="editor-section">
                      <div class="row">
                        <input id="ed-icon" class="input" style="max-width:64px;text-align:center" value="${esc(d.icon)}" />
                        <input id="ed-name" class="input" placeholder="${esc(gl(L, 'routineNameLabel'))}" value="${esc(d.name)}" />
                        <label style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap;font-size:13px">
                          <input id="ed-enabled" type="checkbox" ${d.enabled ? 'checked' : ''} />
                          ${esc(gl(L, 'routineActiveLabel'))}
                        </label>
                      </div>

                      <div class="row" style="flex-wrap:wrap">
                        <strong style="font-size:13px">${esc(gl(L, 'weekdaysLabel'))}</strong>
                        <div class="row-wrap">
                          <button class="btn" data-action="ed-days-preset" data-preset="workdays">${esc(gl(L, 'daysPresetWorkdays'))}</button>
                          <button class="btn" data-action="ed-days-preset" data-preset="weekend">${esc(gl(L, 'daysPresetWeekend'))}</button>
                          <button class="btn" data-action="ed-days-preset" data-preset="all">${esc(gl(L, 'daysPresetAll'))}</button>
                        </div>
                      </div>
                      <div class="row-wrap">
                        ${dayNames
                          .map((lbl, idx) => {
                            const dayNum = idx + 1;
                            const active = d.selectedDays.includes(dayNum);
                            return `<button class="day-pill ${active ? 'active' : ''}" data-action="ed-toggle-day" data-day="${dayNum}">${esc(lbl)}</button>`;
                          })
                          .join('')}
                      </div>

                      <div class="row" style="flex-wrap:wrap;padding-top:4px">
                        <label style="display:inline-flex;align-items:center;gap:8px;font-weight:600;font-size:13px">
                          <input id="ed-time-enabled" type="checkbox" ${d.timeEnabled ? 'checked' : ''} />
                          ${esc(gl(L, 'timeWindowLabel'))}
                        </label>
                        ${
                          d.timeEnabled
                            ? `<div class="row-wrap">
                                 <input id="ed-time-start" class="input" type="time" style="width:120px" value="${esc(d.timeStart)}" />
                                 <span>–</span>
                                 <input id="ed-time-end" class="input" type="time" style="width:120px" value="${esc(d.timeEnd)}" />
                               </div>`
                            : `<span class="status-pill pill-neutral">${esc(gl(L, 'timePresetAllDay'))}</span>`
                        }
                      </div>
                      <div class="row-wrap">
                        <button class="chip" style="cursor:pointer" data-action="ed-time-preset" data-preset="morning">${esc(gl(L, 'timePresetMorning'))}</button>
                        <button class="chip" style="cursor:pointer" data-action="ed-time-preset" data-preset="afternoon">${esc(gl(L, 'timePresetAfternoon'))}</button>
                        <button class="chip" style="cursor:pointer" data-action="ed-time-preset" data-preset="evening">${esc(gl(L, 'timePresetEvening'))}</button>
                        <button class="chip" style="cursor:pointer" data-action="ed-time-preset" data-preset="allday">${esc(gl(L, 'timePresetAllDay'))}</button>
                      </div>
                    </div>

                    <div class="editor-section">
                      <strong style="font-size:13px">${esc(gl(L, 'quickActionsTitle'))}</strong>
                      <div class="grid-2">
                        <button class="preset-card ${isBlockFun ? 'active' : ''}" data-action="ed-quick-action" data-preset="block_fun">
                          <strong style="font-size:13px">🎮 ${esc(gl(L, 'presetBlockFun'))}</strong>
                          <span style="font-size:11px;color:var(--text-muted)">${esc(gl(L, 'presetBlockFunDesc'))}</span>
                        </button>
                        <button class="preset-card ${isStudyOnly ? 'active' : ''}" data-action="ed-quick-action" data-preset="study_only">
                          <strong style="font-size:13px">📚 ${esc(gl(L, 'presetStudyOnly'))}</strong>
                          <span style="font-size:11px;color:var(--text-muted)">${esc(gl(L, 'presetStudyOnlyDesc'))}</span>
                        </button>
                        <button class="preset-card ${isNightQuiet ? 'active' : ''}" data-action="ed-quick-action" data-preset="night_quiet">
                          <strong style="font-size:13px">🌙 ${esc(gl(L, 'presetNightQuiet'))}</strong>
                          <span style="font-size:11px;color:var(--text-muted)">${esc(gl(L, 'presetNightQuietDesc'))}</span>
                        </button>
                        <button class="preset-card ${isHolidayBonus ? 'active' : ''}" data-action="ed-quick-action" data-preset="holiday_bonus">
                          <strong style="font-size:13px">🏖️ ${esc(gl(L, 'presetHolidayBonus'))}</strong>
                          <span style="font-size:11px;color:var(--text-muted)">${esc(gl(L, 'presetHolidayBonusDesc'))}</span>
                        </button>
                      </div>
                    </div>

                    <button class="advanced-toggle" data-action="ed-toggle-advanced" aria-expanded="${routineEditorAdvancedOpen}">
                      <div>
                        <div style="font-size:13px;font-weight:700">${esc(gl(L, 'detailedSettingsTitle'))}</div>
                        <div style="font-size:11px;color:var(--text-muted)">${esc(advSummary)}</div>
                      </div>
                      <span style="font-size:14px">${routineEditorAdvancedOpen ? '▲' : '▼'}</span>
                    </button>

                    ${
                      routineEditorAdvancedOpen
                        ? `<div style="display:flex;flex-direction:column;gap:8px">
                             <details class="editor-details">
                               <summary><span>${esc(gl(L, 'holidaysSectionTitle'))}</span><span>▾</span></summary>
                               <div style="display:flex;flex-direction:column;gap:8px">
                                 <div class="row" style="flex-wrap:wrap">
                                   <span style="font-size:13px">${esc(gl(L, 'publicHolidaysLabel'))}:</span>
                                   <div class="segmented-control">
                                     ${holidayOpts
                                       .map(
                                         (opt) => `<button class="seg-btn ${d.publicHolidayRule === opt.id ? 'active' : ''}" data-action="ed-pub-holiday" data-rule="${opt.id}">${esc(opt.label)}</button>`,
                                       )
                                       .join('')}
                                   </div>
                                 </div>
                                 <div class="row" style="flex-wrap:wrap">
                                   <span style="font-size:13px">${esc(gl(L, 'schoolHolidaysLabel'))}:</span>
                                   <div class="segmented-control">
                                     ${holidayOpts
                                       .map(
                                         (opt) => `<button class="seg-btn ${d.schoolHolidayRule === opt.id ? 'active' : ''}" data-action="ed-sch-holiday" data-rule="${opt.id}">${esc(opt.label)}</button>`,
                                       )
                                       .join('')}
                                   </div>
                                 </div>
                               </div>
                             </details>

                             <details class="editor-details">
                               <summary><span>${esc(gl(L, 'locationCondLabel'))}</span><span>▾</span></summary>
                               <div class="row" style="flex-wrap:wrap">
                                 <label style="display:inline-flex;align-items:center;gap:6px;font-size:13px">
                                   <input id="ed-loc-enabled" type="checkbox" ${d.locationEnabled ? 'checked' : ''} />
                                   ${esc(d.zoneName)}
                                 </label>
                                 <div class="segmented-control">
                                   <button class="seg-btn ${d.triggerOnEnter ? 'active' : ''}" data-action="ed-loc-mode" data-enter="true">${esc(gl(L, 'locOnEnter'))}</button>
                                   <button class="seg-btn ${!d.triggerOnEnter ? 'active' : ''}" data-action="ed-loc-mode" data-enter="false">${esc(gl(L, 'locOnExit'))}</button>
                                 </div>
                               </div>
                             </details>

                             <details class="editor-details">
                               <summary><span>${esc(gl(L, 'questsCondLabel'))}</span><span>▾</span></summary>
                               <div class="row-wrap" style="flex-direction:column;align-items:stretch;gap:10px">
                                 <label style="display:inline-flex;align-items:center;gap:6px;font-size:13px">
                                   <input id="ed-quests-enabled" type="checkbox" ${d.questsEnabled ? 'checked' : ''} />
                                   ${esc(gl(L, 'minQuestsLabel'))} / ${esc(gl(L, 'minCoinsLabel'))}
                                 </label>
                                 <div class="grid-2">
                                   <div class="aq-slider-group">
                                     <div class="aq-slider-header">
                                       <label class="aq-slider-label" for="ed-min-quests">${esc(gl(L, 'minQuestsLabel'))}</label>
                                       <span class="slider-val tabular" data-slider-badge-for="ed-min-quests">${Math.min(10, d.minCompletedQuests)}</span>
                                     </div>
                                     <input id="ed-min-quests" class="aq-slider" type="range" min="0" max="10" step="1" value="${Math.min(10, d.minCompletedQuests)}" data-slider-unit="" />
                                   </div>
                                   <div class="aq-slider-group">
                                     <div class="aq-slider-header">
                                       <label class="aq-slider-label" for="ed-min-coins">${esc(gl(L, 'minCoinsLabel'))}</label>
                                       <span class="slider-val tabular" data-slider-badge-for="ed-min-coins">${Math.min(200, d.minCoins)} 💎</span>
                                     </div>
                                     <input id="ed-min-coins" class="aq-slider" type="range" min="0" max="200" step="5" value="${Math.min(200, d.minCoins)}" data-slider-unit=" 💎" />
                                   </div>
                                 </div>
                               </div>
                             </details>

                             <details class="editor-details">
                               <summary><span>${esc(gl(L, 'categoryModeLabel'))}</span><span>▾</span></summary>
                               <div style="display:flex;flex-direction:column;gap:8px">
                                 <div class="segmented-control">
                                   <button class="seg-btn ${d.categoryMode === 'NONE' ? 'active' : ''}" data-action="ed-cat-mode" data-mode="NONE">${esc(gl(L, 'catModeNone'))}</button>
                                   <button class="seg-btn ${d.categoryMode === 'BLOCK' ? 'active' : ''}" data-action="ed-cat-mode" data-mode="BLOCK">${esc(gl(L, 'catModeBlock'))}</button>
                                   <button class="seg-btn ${d.categoryMode === 'ALLOW_ONLY' ? 'active' : ''}" data-action="ed-cat-mode" data-mode="ALLOW_ONLY">${esc(gl(L, 'catModeAllowOnly'))}</button>
                                 </div>
                                 ${
                                   d.categoryMode !== 'NONE'
                                     ? `<div class="row-wrap">
                                          ${allCats
                                            .map((c) => {
                                              const active = d.targetCategories.includes(c.category);
                                              return `<button class="preset-chip ${active ? 'blocked' : ''}" data-action="ed-toggle-cat" data-cat="${c.category}">
                                                        ${esc(L === 'sk' ? c.labelSk : c.labelEn)}
                                                      </button>`;
                                            })
                                            .join('')}
                                        </div>`
                                     : ''
                                 }
                               </div>
                             </details>

                             <details class="editor-details">
                               <summary><span>${esc(gl(L, 'detailsWebRewards'))}</span><span>▾</span></summary>
                               <div class="grid-2">
                                 <div class="aq-slider-group">
                                   <div class="aq-slider-header">
                                     <label class="aq-slider-label" for="ed-bonus-min">${esc(gl(L, 'bonusMinutesLabel'))}</label>
                                     <span class="slider-val tabular" data-slider-badge-for="ed-bonus-min">${Math.min(120, d.bonusMinutes)} min</span>
                                   </div>
                                   <input id="ed-bonus-min" class="aq-slider" type="range" min="0" max="120" step="5" value="${Math.min(120, d.bonusMinutes)}" data-slider-unit=" min" />
                                 </div>
                                 <div class="aq-slider-group">
                                   <div class="aq-slider-header">
                                     <label class="aq-slider-label" for="ed-bonus-coins">${esc(gl(L, 'bonusCoinsLabel'))}</label>
                                     <span class="slider-val tabular" data-slider-badge-for="ed-bonus-coins">${Math.min(200, d.bonusCoins)} 💎</span>
                                   </div>
                                   <input id="ed-bonus-coins" class="aq-slider" type="range" min="0" max="200" step="5" value="${Math.min(200, d.bonusCoins)}" data-slider-unit=" 💎" />
                                 </div>
                               </div>
                             </details>
                           </div>`
                        : ''
                    }

                    ${
                      !d.isNew
                        ? `<div class="row" style="justify-content:flex-start">
                             <button class="btn btn-danger" data-action="delete-routine-editor">${esc(gl(L, 'deleteRoutineBtn'))}</button>
                           </div>`
                        : ''
                    }
                  </div>
                </div>
              `;
            })()
          : ''
      }

      ${
        editingReward
          ? `<div class="modal-backdrop" role="dialog" aria-modal="true">
               <div class="modal">
                 <h2 class="card-title">${esc(gl(L, 'shopEditBtn'))}</h2>
                 <input id="rw-title" class="input" placeholder="Title" value="${esc(editingReward.title)}" />
                 <input id="rw-desc" class="input" placeholder="Description" value="${esc(editingReward.description)}" />
                 <div style="display:flex;flex-direction:column;gap:12px">
                   <div class="aq-slider-group">
                     <div class="aq-slider-header">
                       <label class="aq-slider-label" for="rw-cost">${esc(gl(L, 'parentCoinsLabel'))}</label>
                       <span class="slider-val tabular" data-slider-badge-for="rw-cost">${Math.max(5, Math.min(200, editingReward.costCoins))} 💎</span>
                     </div>
                     <input id="rw-cost" class="aq-slider" type="range" min="5" max="200" step="5" value="${Math.max(5, Math.min(200, editingReward.costCoins))}" data-slider-unit=" 💎" />
                   </div>
                   <div class="aq-slider-group">
                     <div class="aq-slider-header">
                       <label class="aq-slider-label" for="rw-bonus">Bonus min</label>
                       <span class="slider-val tabular" data-slider-badge-for="rw-bonus">${Math.max(0, Math.min(120, editingReward.bonusMinutes))} min</span>
                     </div>
                     <input id="rw-bonus" class="aq-slider" type="range" min="0" max="120" step="5" value="${Math.max(0, Math.min(120, editingReward.bonusMinutes))}" data-slider-unit=" min" />
                   </div>
                 </div>
                 <div class="row-wrap" style="justify-content:flex-end">
                   <button class="btn" data-action="shop-cancel-edit">${esc(t(L, 'common.cancel'))}</button>
                   <button class="btn btn-primary" data-action="shop-save-edit">Save</button>
                 </div>
               </div>
             </div>`
          : ''
      }

      ${
        devUnlockModalOpen
          ? `<div class="modal-backdrop" role="dialog" aria-modal="true">
               <div class="modal">
                 <h2 class="card-title">${esc(gl(L, 'devAccessTitle'))}</h2>
                 <input id="dev-passkey-input" class="input" type="password" placeholder="${esc(gl(L, 'devPasskeyPlaceholder'))}" autocomplete="off" />
                 ${devUnlockError ? `<div class="status-pill pill-danger">${esc(devUnlockError)}</div>` : ''}
                 <div class="row-wrap" style="justify-content:flex-end">
                   <button class="btn" data-action="dev-unlock-cancel">${esc(t(L, 'common.cancel'))}</button>
                   <button class="btn btn-primary" data-action="dev-unlock-submit">${esc(gl(L, 'devUnlockBtn'))}</button>
                 </div>
               </div>
             </div>`
          : ''
      }

      ${state.toast ? `<div class="toast" role="status">${esc(state.toast)}</div>` : ''}
    `;

    bindEvents();
    mountGeofenceMapIfVisible();
  };

  const bindEvents = (): void => {
    // Live slider badge updates WITHOUT full DOM re-render so dragging stays smooth
    root.querySelectorAll<HTMLInputElement>('input.aq-slider').forEach((slider) => {
      slider.addEventListener('input', () => {
        if (!slider.id) return;
        const badge = root.querySelector<HTMLElement>(`[data-slider-badge-for="${CSS.escape(slider.id)}"]`);
        if (badge) {
          const unit = slider.dataset.sliderUnit ?? '';
          badge.textContent = `${slider.value}${unit}`;
        }
      });
    });

    root.querySelectorAll<HTMLInputElement>('[data-child-app-limit-pkg]').forEach((input) => {
      input.addEventListener('change', () => {
        // Explicit confirmation happens via child-app-confirm button.
        void input;
      });
    });

    root.querySelectorAll<HTMLInputElement>('[data-comment-id]').forEach((input) => {
      input.addEventListener('input', () => {
        draftComments.set(input.dataset.commentId ?? '', input.value);
      });
    });

    const bgSelect = root.querySelector<HTMLSelectElement>('#bg-device-select');
    bgSelect?.addEventListener('change', () => {
      state = { ...state, selectedDeviceForBreakGlass: bgSelect.value };
    });

    const bgNonceInput = root.querySelector<HTMLInputElement>('#bg-nonce-input');
    bgNonceInput?.addEventListener('input', () => {
      breakGlassNonce = bgNonceInput.value;
    });

    const reqPhotoCheckbox = root.querySelector<HTMLInputElement>('#quest-requires-photo');
    reqPhotoCheckbox?.addEventListener('change', () => {
      questRequiresPhoto = reqPhotoCheckbox.checked;
    });

    root.querySelectorAll<HTMLInputElement>('[data-app-limit-pkg]').forEach((input) => {
      input.addEventListener('change', () => {
        // Explicit confirmation happens via app-limit-confirm button.
        void input;
      });
    });

    root.querySelectorAll<HTMLInputElement>('[data-category-slider]').forEach((slider) => {
      slider.addEventListener('change', () => {
        // Explicit confirmation happens via cat-confirm button.
        void slider;
      });
    });

    const countrySelect = root.querySelector<HTMLSelectElement>('#holiday-country-select');
    countrySelect?.addEventListener('change', () => {
      selectedCountry = countrySelect.value || 'SK';
    });

    const edName = root.querySelector<HTMLInputElement>('#ed-name');
    edName?.addEventListener('input', () => {
      if (editingDraft) editingDraft = { ...editingDraft, name: edName.value };
    });
    const edIcon = root.querySelector<HTMLInputElement>('#ed-icon');
    edIcon?.addEventListener('input', () => {
      if (editingDraft) editingDraft = { ...editingDraft, icon: edIcon.value };
    });
    const edEnabled = root.querySelector<HTMLInputElement>('#ed-enabled');
    edEnabled?.addEventListener('change', () => {
      if (editingDraft) editingDraft = { ...editingDraft, enabled: edEnabled.checked };
    });
    const edTimeEnabled = root.querySelector<HTMLInputElement>('#ed-time-enabled');
    edTimeEnabled?.addEventListener('change', () => {
      if (editingDraft) editingDraft = { ...editingDraft, timeEnabled: edTimeEnabled.checked };
    });
    const edTimeStart = root.querySelector<HTMLInputElement>('#ed-time-start');
    edTimeStart?.addEventListener('change', () => {
      if (editingDraft) editingDraft = { ...editingDraft, timeStart: edTimeStart.value };
    });
    const edTimeEnd = root.querySelector<HTMLInputElement>('#ed-time-end');
    edTimeEnd?.addEventListener('change', () => {
      if (editingDraft) editingDraft = { ...editingDraft, timeEnd: edTimeEnd.value };
    });
    const edBonusMin = root.querySelector<HTMLInputElement>('#ed-bonus-min');
    edBonusMin?.addEventListener('input', () => {
      if (editingDraft) editingDraft = { ...editingDraft, bonusMinutes: Number(edBonusMin.value) || 0 };
    });
    const edBonusCoins = root.querySelector<HTMLInputElement>('#ed-bonus-coins');
    edBonusCoins?.addEventListener('input', () => {
      if (editingDraft) editingDraft = { ...editingDraft, bonusCoins: Number(edBonusCoins.value) || 0 };
    });
    const edLocEnabled = root.querySelector<HTMLInputElement>('#ed-loc-enabled');
    edLocEnabled?.addEventListener('change', () => {
      if (editingDraft) editingDraft = { ...editingDraft, locationEnabled: edLocEnabled.checked };
    });
    const edQuestsEnabled = root.querySelector<HTMLInputElement>('#ed-quests-enabled');
    edQuestsEnabled?.addEventListener('change', () => {
      if (editingDraft) editingDraft = { ...editingDraft, questsEnabled: edQuestsEnabled.checked };
    });
    const edMinQuests = root.querySelector<HTMLInputElement>('#ed-min-quests');
    edMinQuests?.addEventListener('input', () => {
      if (editingDraft) editingDraft = { ...editingDraft, minCompletedQuests: Math.max(0, Number(edMinQuests.value) || 0) };
    });
    const edMinCoins = root.querySelector<HTMLInputElement>('#ed-min-coins');
    edMinCoins?.addEventListener('input', () => {
      if (editingDraft) editingDraft = { ...editingDraft, minCoins: Math.max(0, Number(edMinCoins.value) || 0) };
    });

    root.querySelectorAll<HTMLInputElement>('[data-val-coins-id]').forEach((input) => {
      input.addEventListener('input', () => {
        draftValuationCoins.set(input.dataset.valCoinsId ?? '', Math.max(0, Number(input.value) || 0));
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.action;
        if (action === 'nav') {
          state = { ...state, activeTab: btn.dataset.tab as GuardState['activeTab'] };
          render();
        } else if (action === 'rules-segment') {
          rulesSegment = btn.dataset.segment === 'web' ? 'web' : 'apps';
          render();
        } else if (action === 'open-child-manage') {
          selectedChildScope = btn.dataset.id ?? 'ALL';
          state = { ...state, activeTab: 'children' };
          render();
        } else if (action === 'select-child-scope') {
          selectedChildScope = btn.dataset.scope ?? 'ALL';
          editingChildId = null;
          render();
        } else if (action === 'toggle-add-child-form') {
          addChildFormOpen = !addChildFormOpen;
          render();
        } else if (action === 'children-add-child') {
          const name = root.querySelector<HTMLInputElement>('#children-new-name')?.value.trim() ?? '';
          const age = Number(root.querySelector<HTMLInputElement>('#children-new-age')?.value ?? 10);
          if (!name) return;
          addChildFormOpen = false;
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(
              applyAddChild(rawFamilyState, name, Number.isFinite(age) ? age : 10, activeUserEmail || 'parent'),
            );
            showToast('Child added');
          } else {
            void api.addChild(name, Number.isFinite(age) ? age : 10).then(() => refreshOverview(true));
          }
        } else if (action === 'bulk-limit-preset') {
          const m = Math.max(15, Number(btn.dataset.minutes) || 120);
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(applyDailyLimitToAllChildren(rawFamilyState, m, activeUserEmail || 'parent'));
            showToast(`All children set to ${m} min`);
          }
        } else if (action === 'bulk-limit-delta') {
          const delta = Number(btn.dataset.delta) || 0;
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(adjustDailyLimitForAllChildren(rawFamilyState, delta, activeUserEmail || 'parent'));
            showToast(`All children ${delta >= 0 ? '+' : ''}${delta} min`);
          }
        } else if (action === 'bulk-limit-apply') {
          const m = Math.max(15, Number(root.querySelector<HTMLInputElement>('#bulk-limit-input')?.value ?? 120));
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(applyDailyLimitToAllChildren(rawFamilyState, m, activeUserEmail || 'parent'));
            showToast(`All children set to ${m} min`);
          }
        } else if (action === 'bulk-grant-gems') {
          const amount = Math.max(0, Number(btn.dataset.amount) || 0);
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(applyGrantTimeGemsToAllChildren(rawFamilyState, amount, activeUserEmail || 'parent'));
            showToast(`+${amount} Time Gems to all`);
          }
        } else if (action === 'bulk-apps-apply') {
          const base = mergeInstalledAppsWithLimits(state.installedApps ?? [], state.appLimits ?? []);
          const nextLimits = base.map((r) => {
            const el = root.querySelector<HTMLInputElement>(`[data-bulk-app-pkg="${CSS.escape(r.packageName)}"]`);
            const isUnlimited = Boolean(r.unlimited || r.dailyLimitMinutes < 0);
            if (isUnlimited) return { ...r, unlimited: true, dailyLimitMinutes: -1, blocked: Boolean(r.blocked) };
            const m = el ? Math.max(15, Math.round(Number(el.value) || 60)) : r.dailyLimitMinutes;
            return { ...r, unlimited: false, dailyLimitMinutes: m, blocked: Boolean(r.blocked) };
          });
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(applyAppLimitsToAllChildren(rawFamilyState, nextLimits, activeUserEmail || 'parent'));
            showToast('Rules applied to all children');
          }
        } else if (action === 'cat-toggle-unlimited') {
          const cat = btn.dataset.cat as CategoryLimit['category'];
          const base =
            state.categoryLimits && state.categoryLimits.length > 0
              ? state.categoryLimits
              : buildDefaultCategoryLimits();
          const nextCats = base.map((c) =>
            c.category === cat
              ? {
                  ...c,
                  dailyLimitMinutes: c.dailyLimitMinutes < 0 ? 60 : -1,
                  blocked: false,
                }
              : c,
          );
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(applyCategoryLimits(rawFamilyState, nextCats, activeUserEmail || 'parent'));
          } else {
            state = { ...state, categoryLimits: nextCats };
            render();
          }
        } else if (action === 'cat-confirm') {
          const cat = btn.dataset.cat as CategoryLimit['category'];
          const slider = root.querySelector<HTMLInputElement>(`#cat-slider-${CSS.escape(cat)}`);
          const val = slider ? Math.max(15, Math.round(Number(slider.value) || 60)) : 60;
          const base =
            state.categoryLimits && state.categoryLimits.length > 0
              ? state.categoryLimits
              : buildDefaultCategoryLimits();
          const nextCats = base.map((c) =>
            c.category === cat
              ? { ...c, dailyLimitMinutes: c.dailyLimitMinutes < 0 ? -1 : val, blocked: false }
              : c,
          );
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(applyCategoryLimits(rawFamilyState, nextCats, activeUserEmail || 'parent'));
            showToast('Category limit saved');
          } else {
            state = { ...state, categoryLimits: nextCats };
            render();
            showToast('Category limit saved');
          }
        } else if (action === 'app-toggle-unlimited') {
          const pkg = btn.dataset.pkg ?? '';
          const label = btn.dataset.label ?? pkg;
          if (!pkg) return;
          const current = (state.appLimits ?? []).find((r) => r.packageName === pkg);
          const curUnlimited = Boolean(current?.unlimited || (current?.dailyLimitMinutes ?? 0) < 0);
          const nextLimits = upsertAppLimitRule(state.appLimits ?? [], {
            packageName: pkg,
            label,
            unlimited: !curUnlimited,
            dailyLimitMinutes: !curUnlimited ? -1 : 60,
            blocked: false,
          });
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(applyAppLimits(rawFamilyState, nextLimits, activeUserEmail || 'parent'));
          } else {
            state = { ...state, appLimits: nextLimits };
            render();
          }
        } else if (action === 'app-limit-confirm') {
          const pkg = btn.dataset.pkg ?? '';
          const label = btn.dataset.label ?? pkg;
          const sliderId = btn.dataset.sliderId ?? '';
          const slider = sliderId ? root.querySelector<HTMLInputElement>(`#${CSS.escape(sliderId)}`) : null;
          if (!pkg) return;
          const current = (state.appLimits ?? []).find((r) => r.packageName === pkg);
          const isUnlimited = Boolean(current?.unlimited || (current?.dailyLimitMinutes ?? 0) < 0);
          const minutes = slider ? Math.max(15, Math.round(Number(slider.value) || 60)) : (current?.dailyLimitMinutes ?? 60);
          const nextLimits = upsertAppLimitRule(state.appLimits ?? [], {
            packageName: pkg,
            label,
            unlimited: isUnlimited,
            dailyLimitMinutes: isUnlimited ? -1 : minutes,
            blocked: Boolean(current?.blocked),
          });
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(applyAppLimits(rawFamilyState, nextLimits, activeUserEmail || 'parent'));
            showToast(`${label}: ${isUnlimited ? gl(state.locale, 'unlimitedAllowedPill') : `${minutes} min`}`);
          } else {
            state = { ...state, appLimits: nextLimits };
            render();
            showToast(`${label}: ${isUnlimited ? gl(state.locale, 'unlimitedAllowedPill') : `${minutes} min`}`);
          }
        } else if (action === 'child-app-toggle-unlimited') {
          const childId = btn.dataset.id ?? '';
          const pkg = btn.dataset.pkg ?? '';
          const label = btn.dataset.label ?? pkg;
          if (!childId || !pkg || !rawFamilyState) return;
          const child = state.children.find((c) => c.id === childId);
          const current =
            (child?.appOverrides ?? []).find((r) => r.packageName === pkg) ??
            (state.appLimits ?? []).find((r) => r.packageName === pkg);
          const curUnlimited = Boolean(current?.unlimited || (current?.dailyLimitMinutes ?? 0) < 0);
          const rule: AppLimitRule = {
            packageName: pkg,
            label,
            category: current?.category,
            unlimited: !curUnlimited,
            blocked: false,
            dailyLimitMinutes: !curUnlimited ? -1 : 60,
          };
          if (firebaseReady && activeFamilyId) {
            void commitRawState(applyChildAppOverride(rawFamilyState, childId, rule, activeUserEmail || 'parent'));
          }
        } else if (action === 'child-app-confirm') {
          const childId = btn.dataset.id ?? '';
          const pkg = btn.dataset.pkg ?? '';
          const label = btn.dataset.label ?? pkg;
          const sliderId = btn.dataset.sliderId ?? '';
          const slider = sliderId ? root.querySelector<HTMLInputElement>(`#${CSS.escape(sliderId)}`) : null;
          if (!childId || !pkg || !rawFamilyState) return;
          const child = state.children.find((c) => c.id === childId);
          const current =
            (child?.appOverrides ?? []).find((r) => r.packageName === pkg) ??
            (state.appLimits ?? []).find((r) => r.packageName === pkg);
          const isUnlimited = Boolean(current?.unlimited || (current?.dailyLimitMinutes ?? 0) < 0);
          const minutes = slider ? Math.max(15, Math.round(Number(slider.value) || 60)) : (current?.dailyLimitMinutes ?? 60);
          const rule: AppLimitRule = {
            packageName: pkg,
            label,
            category: current?.category,
            unlimited: isUnlimited,
            blocked: Boolean(current?.blocked),
            dailyLimitMinutes: isUnlimited ? -1 : minutes,
          };
          if (firebaseReady && activeFamilyId) {
            void commitRawState(applyChildAppOverride(rawFamilyState, childId, rule, activeUserEmail || 'parent'));
            showToast(`${label}: ${isUnlimited ? gl(state.locale, 'unlimitedAllowedPill') : `${minutes} min`}`);
          }
        } else if (action === 'start-edit-child') {
          editingChildId = btn.dataset.id ?? null;
          render();
        } else if (action === 'cancel-edit-child') {
          editingChildId = null;
          render();
        } else if (action === 'save-child-profile') {
          const id = btn.dataset.id ?? '';
          const name = root.querySelector<HTMLInputElement>('#edit-child-name')?.value.trim() ?? '';
          const age = Number(root.querySelector<HTMLInputElement>('#edit-child-age')?.value ?? 10);
          editingChildId = null;
          if (rawFamilyState && firebaseReady && activeFamilyId && id && name) {
            void commitRawState(applyUpdateChildProfile(rawFamilyState, id, name, age, activeUserEmail || 'parent'));
            showToast('Child updated');
          }
        } else if (action === 'remove-child') {
          const id = btn.dataset.id ?? '';
          if (rawFamilyState && firebaseReady && activeFamilyId && id) {
            selectedChildScope = 'ALL';
            void commitRawState(applyRemoveChild(rawFamilyState, id, activeUserEmail || 'parent'));
            showToast('Child removed');
          }
        } else if (action === 'child-limit-preset') {
          const id = btn.dataset.id ?? '';
          const m = Math.max(15, Number(btn.dataset.minutes) || 120);
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            const nextChildren = (rawFamilyState.children as Array<Record<string, unknown>>).map((c) =>
              String(c.id ?? c.childId) === id ? { ...c, dailyLimitMinutes: m } : c,
            );
            void commitRawState({ ...rawFamilyState, children: nextChildren, updatedAtMs: Date.now() });
            showToast(`Daily limit: ${m} min`);
          }
        } else if (action === 'child-limit-delta') {
          const id = btn.dataset.id ?? '';
          const delta = Number(btn.dataset.delta) || 0;
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            const nextChildren = (rawFamilyState.children as Array<Record<string, unknown>>).map((c) => {
              if (String(c.id ?? c.childId) !== id) return c;
              return { ...c, dailyLimitMinutes: Math.max(15, Number(c.dailyLimitMinutes ?? 120) + delta) };
            });
            void commitRawState({ ...rawFamilyState, children: nextChildren, updatedAtMs: Date.now() });
          }
        } else if (action === 'child-limit-apply') {
          const id = btn.dataset.id ?? '';
          const m = Math.max(15, Number(root.querySelector<HTMLInputElement>('#child-limit-input')?.value ?? 120));
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            const nextChildren = (rawFamilyState.children as Array<Record<string, unknown>>).map((c) =>
              String(c.id ?? c.childId) === id ? { ...c, dailyLimitMinutes: m } : c,
            );
            void commitRawState({ ...rawFamilyState, children: nextChildren, updatedAtMs: Date.now() });
            showToast(`Daily limit: ${m} min`);
          }
        } else if (action === 'child-toggle-app-block') {
          const childId = btn.dataset.id ?? '';
          const pkg = btn.dataset.pkg ?? '';
          const label = btn.dataset.label ?? pkg;
          if (!childId || !pkg || !rawFamilyState) return;
          const child = state.children.find((c) => c.id === childId);
          const current =
            (child?.appOverrides ?? []).find((r) => r.packageName === pkg) ??
            (state.appLimits ?? []).find((r) => r.packageName === pkg);
          const nextBlocked = !Boolean(current?.blocked);
          const isUnlimited = Boolean(current?.unlimited || (current?.dailyLimitMinutes ?? 0) < 0);
          const nextRule: AppLimitRule = {
            packageName: pkg,
            label,
            category: current?.category,
            unlimited: isUnlimited,
            blocked: nextBlocked,
            dailyLimitMinutes: isUnlimited
              ? -1
              : !nextBlocked && (current?.dailyLimitMinutes ?? 0) === 0
                ? 60
                : (current?.dailyLimitMinutes ?? 60),
          };
          if (firebaseReady && activeFamilyId) {
            void commitRawState(
              applyChildAppOverride(rawFamilyState, childId, nextRule, activeUserEmail || 'parent'),
            );
          }
        } else if (action === 'child-send-message') {
          const childId = btn.dataset.id ?? '';
          const input = root.querySelector<HTMLInputElement>('#child-pm-text');
          const text = (input?.value ?? '').trim();
          if (!childId || !text) return;
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(applyParentMessage(rawFamilyState, childId, text, activeUserEmail || 'parent'));
            if (input) input.value = '';
            showToast('Message sent');
          }
        } else if (action === 'version-tap') {
          if (devTapDetector.registerTap(Date.now())) {
            devUnlockError = null;
            devUnlockModalOpen = true;
            render();
          }
        } else if (action === 'dev-unlock-cancel') {
          devUnlockModalOpen = false;
          devUnlockError = null;
          render();
        } else if (action === 'dev-unlock-submit') {
          const val = root.querySelector<HTMLInputElement>('#dev-passkey-input')?.value ?? '';
          void devAttemptGuard.verify(val, readExpectedDevKeyHash(), Date.now()).then((res) => {
            if (res.status === 'UNLOCKED') {
              developerMode = true;
              devUnlockModalOpen = false;
              devUnlockError = null;
              try {
                globalThis.localStorage?.setItem('aegisquest_dev_mode', '1');
              } catch {
                // ignore
              }
              showToast('Developer mode enabled');
            } else if (res.status === 'LOCKED_OUT') {
              devUnlockError = `Locked out (${res.remainingSeconds}s)`;
              render();
            } else {
              devUnlockError = `Invalid passkey (${res.attemptsRemaining} left)`;
              render();
            }
          });
        } else if (action === 'lock-dev-mode') {
          lockDeveloperMode();
          render();
        } else if (action === 'toggle-dev-mode') {
          lockDeveloperMode();
          render();
        } else if (action === 'dev-test-ping') {
          if (!rawFamilyState || !firebaseReady || !activeFamilyId) {
            showToast('Sign in to Firestore first');
            return;
          }
          void commitRawState({ ...rawFamilyState, lastWebPingMs: Date.now() }).then(() => {
            showToast(lastLatencyMs !== null ? `Ping OK (${lastLatencyMs} ms)` : 'Ping finished');
          });
        } else if (action === 'shop-add-starter-pack') {
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(
              applyAddStarterPack(rawFamilyState, state.locale, activeUserEmail || 'parent'),
            );
            showToast('Starter Pack added');
          }
        } else if (action === 'shop-new-reward') {
          editingReward = {
            id: `rw-${Date.now()}`,
            title: '',
            description: '',
            costCoins: 25,
            bonusMinutes: 15,
            redeemedCount: 0,
          };
          render();
        } else if (action === 'shop-edit-reward') {
          const found = (state.rewards ?? []).find((r) => r.id === btn.dataset.id);
          if (!found) return;
          editingReward = { ...found };
          render();
        } else if (action === 'shop-cancel-edit') {
          editingReward = null;
          render();
        } else if (action === 'shop-save-edit' && editingReward) {
          const title = root.querySelector<HTMLInputElement>('#rw-title')?.value.trim() ?? '';
          const description = root.querySelector<HTMLInputElement>('#rw-desc')?.value.trim() ?? '';
          const costCoins = Math.max(1, Number(root.querySelector<HTMLInputElement>('#rw-cost')?.value ?? 20));
          const bonusMinutes = Math.max(0, Number(root.querySelector<HTMLInputElement>('#rw-bonus')?.value ?? 0));
          if (!title) return;
          const updated: RewardShopItem = { ...editingReward, title, description, costCoins, bonusMinutes };
          editingReward = null;
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(applyUpsertShopReward(rawFamilyState, updated, activeUserEmail || 'parent'));
          } else {
            const list = [...(state.rewards ?? [])];
            const idx = list.findIndex((r) => r.id === updated.id);
            if (idx >= 0) list[idx] = updated;
            else list.push(updated);
            state = { ...state, rewards: list };
            render();
          }
          showToast('Reward saved');
        } else if (action === 'shop-delete-reward') {
          const id = btn.dataset.id ?? '';
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(applyDeleteShopReward(rawFamilyState, id, activeUserEmail || 'parent'));
          } else {
            state = { ...state, rewards: (state.rewards ?? []).filter((r) => r.id !== id) };
            render();
          }
          showToast('Reward deleted');
        } else if (action === 'toggle-web-shield') {
          const prev = state.webFilter ?? {
            enabled: true,
            safeSearch: true,
            blockedServices: state.networkPolicy.blockedServices,
            blockedDomains: state.networkPolicy.blockedDomains,
            allowlistDomains: state.networkPolicy.allowlistDomains,
            browserMode: state.networkPolicy.browserMode,
          };
          const next = { ...prev, enabled: !prev.enabled };
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(applyWebFilter(rawFamilyState, next, activeUserEmail || 'parent'));
          } else {
            state = { ...state, webFilter: next };
            render();
            if (api.getToken()) void api.updateWebFilter(next);
          }
        } else if (action === 'save-web-filter') {
          const wf = state.webFilter ?? {
            enabled: true,
            safeSearch: true,
            blockedServices: state.networkPolicy.blockedServices,
            blockedDomains: state.networkPolicy.blockedDomains,
            allowlistDomains: state.networkPolicy.allowlistDomains,
            browserMode: state.networkPolicy.browserMode,
          };
          const merged = {
            ...wf,
            blockedServices: state.networkPolicy.blockedServices,
            blockedDomains: state.networkPolicy.blockedDomains,
          };
          void (async () => {
            if (rawFamilyState && firebaseReady && activeFamilyId) {
              await commitRawState(applyWebFilter(rawFamilyState, merged, activeUserEmail || 'parent'));
              showToast('Web filter saved');
              return;
            }
            if (!api.getToken()) {
              showToast(gl(state.locale, 'offlineMode'));
              return;
            }
            const res = await api.updateWebFilter(merged);
            showToast(res.ok ? 'Web filter saved' : (res.error ?? 'ERROR'));
          })();
        } else if (action === 'apply-category-presets') {
          const presets = buildDefaultCategoryLimits();
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(applyRecommendedCategoryLimits(rawFamilyState, activeUserEmail || 'parent'));
            showToast(gl(state.locale, 'applyPresetsBtn'));
          } else {
            state = { ...state, categoryLimits: presets };
            render();
            if (api.getToken()) void api.updateCategoryLimits(presets, true);
            showToast(gl(state.locale, 'applyPresetsBtn'));
          }
        } else if (action === 'save-categories') {
          const cats = state.categoryLimits ?? buildDefaultCategoryLimits();
          void (async () => {
            if (rawFamilyState && firebaseReady && activeFamilyId) {
              await commitRawState(applyCategoryLimits(rawFamilyState, cats, activeUserEmail || 'parent'));
              showToast('Category limits saved');
              return;
            }
            if (!api.getToken()) {
              showToast(gl(state.locale, 'offlineMode'));
              return;
            }
            const res = await api.updateCategoryLimits(cats, false);
            showToast(res.ok ? 'Category limits saved' : (res.error ?? 'ERROR'));
          })();
        } else if (action === 'load-holidays') {
          void (async () => {
            const year = new Date().getFullYear();
            const res = await api.getHolidays(selectedCountry, year);
            if (res.ok && res.data) {
              state = {
                ...state,
                countryCode: selectedCountry,
                holidays: res.data.entries,
              };
              showToast(`${selectedCountry}: ${res.data.entries.length} holidays loaded`);
              if (api.getToken()) {
                void api.saveCalendarSettings(selectedCountry, []);
              }
            } else {
              showToast(res.error ?? 'ERROR');
            }
          })();
        } else if (action === 'new-routine') {
          editingDraft = createEmptyRoutineDraft();
          routineEditorAdvancedOpen = false;
          render();
        } else if (action === 'open-template-editor') {
          const tpl = buildRoutineTemplates().find((t) => t.routineId === btn.dataset.templateId);
          if (!tpl) return;
          editingDraft = routineToDraft(tpl, true);
          routineEditorAdvancedOpen = false;
          render();
        } else if (action === 'apply-editor-template') {
          const tpl = buildRoutineTemplates().find((t) => t.routineId === btn.dataset.templateId);
          if (!tpl) return;
          editingDraft = routineToDraft(tpl, true);
          render();
        } else if (action === 'edit-routine') {
          const existing = (state.routines ?? []).find((r) => r.routineId === btn.dataset.id);
          if (!existing) return;
          editingDraft = routineToDraft(existing, false);
          routineEditorAdvancedOpen = false;
          render();
        } else if (action === 'ed-toggle-advanced') {
          routineEditorAdvancedOpen = !routineEditorAdvancedOpen;
          render();
        } else if (action === 'ed-time-preset' && editingDraft) {
          const p = btn.dataset.preset;
          if (p === 'allday') {
            editingDraft = { ...editingDraft, timeEnabled: false };
          } else if (p === 'morning') {
            editingDraft = { ...editingDraft, timeEnabled: true, timeStart: '08:00', timeEnd: '14:00' };
          } else if (p === 'afternoon') {
            editingDraft = { ...editingDraft, timeEnabled: true, timeStart: '15:00', timeEnd: '17:00' };
          } else if (p === 'evening') {
            editingDraft = { ...editingDraft, timeEnabled: true, timeStart: '21:00', timeEnd: '07:00' };
          }
          render();
        } else if (action === 'ed-quick-action' && editingDraft) {
          const p = btn.dataset.preset;
          if (p === 'block_fun') {
            editingDraft = {
              ...editingDraft,
              categoryMode: 'BLOCK',
              targetCategories: ['VIDEO_GAMES', 'SOCIAL'],
              overrideCategoryEnabled: false,
              safeWebEnabled: true,
              bonusMinutes: 0,
            };
          } else if (p === 'study_only') {
            editingDraft = {
              ...editingDraft,
              categoryMode: 'ALLOW_ONLY',
              targetCategories: ['EDUCATIONAL', 'TOOLS_CREATIVITY'],
              overrideCategoryEnabled: false,
              safeWebEnabled: true,
              bonusMinutes: 0,
            };
          } else if (p === 'night_quiet') {
            editingDraft = {
              ...editingDraft,
              categoryMode: 'ALLOW_ONLY',
              targetCategories: ['TOOLS_CREATIVITY'],
              overrideCategoryEnabled: false,
              safeWebEnabled: true,
              bonusMinutes: 0,
            };
          } else if (p === 'holiday_bonus') {
            editingDraft = {
              ...editingDraft,
              categoryMode: 'NONE',
              targetCategories: [],
              overrideCategoryEnabled: true,
              overrideCategory: 'VIDEO_GAMES',
              overrideCategoryMinutes: 90,
              bonusMinutes: 30,
            };
          }
          render();
        } else if (action === 'ed-loc-mode' && editingDraft) {
          editingDraft = { ...editingDraft, triggerOnEnter: btn.dataset.enter === 'true' };
          render();
        } else if (action === 'close-routine-editor') {
          editingDraft = null;
          render();
        } else if (action === 'ed-toggle-day' && editingDraft) {
          const day = Number(btn.dataset.day);
          const set = new Set(editingDraft.selectedDays);
          if (set.has(day)) set.delete(day);
          else set.add(day);
          editingDraft = { ...editingDraft, selectedDays: [...set].sort((a, b) => a - b) };
          render();
        } else if (action === 'ed-days-preset' && editingDraft) {
          const preset = btn.dataset.preset;
          editingDraft = {
            ...editingDraft,
            selectedDays:
              preset === 'workdays'
                ? [1, 2, 3, 4, 5]
                : preset === 'weekend'
                  ? [6, 7]
                  : [1, 2, 3, 4, 5, 6, 7],
          };
          render();
        } else if (action === 'ed-pub-holiday' && editingDraft) {
          editingDraft = {
            ...editingDraft,
            publicHolidayRule: btn.dataset.rule as HolidayMatchRule,
          };
          render();
        } else if (action === 'ed-sch-holiday' && editingDraft) {
          editingDraft = {
            ...editingDraft,
            schoolHolidayRule: btn.dataset.rule as HolidayMatchRule,
          };
          render();
        } else if (action === 'ed-cat-mode' && editingDraft) {
          editingDraft = {
            ...editingDraft,
            categoryMode: btn.dataset.mode as RoutineDraft['categoryMode'],
          };
          render();
        } else if (action === 'ed-toggle-cat' && editingDraft) {
          const cat = btn.dataset.cat as RoutineDraft['overrideCategory'];
          const set = new Set(editingDraft.targetCategories);
          if (set.has(cat)) set.delete(cat);
          else set.add(cat);
          editingDraft = { ...editingDraft, targetCategories: [...set] };
          render();
        } else if (action === 'save-routine-editor' && editingDraft) {
          const saved = draftToRoutine(editingDraft);
          const nextRoutines = upsertRoutine(state.routines ?? [], saved);
          editingDraft = null;
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(applyRoutines(rawFamilyState, nextRoutines, activeUserEmail || 'parent'));
          } else {
            state = { ...state, routines: nextRoutines };
            if (api.getToken()) {
              void api.saveRoutine(saved as unknown as Record<string, unknown>);
            }
          }
          showToast('Routine saved');
        } else if (action === 'delete-routine-editor' && editingDraft) {
          const id = editingDraft.routineId;
          state = { ...state, routines: (state.routines ?? []).filter((r) => r.routineId !== id) };
          editingDraft = null;
          render();
          if (api.getToken()) {
            void api.deleteRoutine(id);
          }
        } else if (action === 'add-routine-template') {
          const tplId = btn.dataset.templateId;
          const tpl = buildRoutineTemplates().find((t) => t.routineId === tplId);
          if (!tpl) return;
          const nextRoutine: Routine = { ...tpl, routineId: `rt-${Date.now()}`, enabled: true };
          state = { ...state, routines: [...(state.routines ?? []), nextRoutine] };
          render();
          if (api.getToken()) {
            void api.saveRoutine(nextRoutine as unknown as Record<string, unknown>);
          }
        } else if (action === 'toggle-routine') {
          const id = btn.dataset.id ?? '';
          const nextList = (state.routines ?? []).map((r) =>
            r.routineId === id ? { ...r, enabled: !r.enabled } : r,
          );
          const updated = nextList.find((r) => r.routineId === id);
          state = { ...state, routines: nextList };
          render();
          if (api.getToken() && updated) {
            void api.saveRoutine(updated as unknown as Record<string, unknown>);
          }
        } else if (action === 'delete-routine') {
          const id = btn.dataset.id ?? '';
          state = { ...state, routines: (state.routines ?? []).filter((r) => r.routineId !== id) };
          render();
          if (api.getToken()) {
            void api.deleteRoutine(id);
          }
        } else if (action === 'set-locale') {
          state = { ...state, locale: btn.dataset.locale as Locale };
          render();
        } else if (action === 'set-theme') {
          const next = btn.dataset.theme;
          if (next === 'system' || next === 'light' || next === 'dark') {
            themePreference = next;
            saveThemePreference(next);
            applyThemeToDocument(next);
            render();
          }
        } else if (action === 'open-auth') {
          authError = null;
          authMode = 'login';
          authModalOpen = true;
          render();
        } else if (action === 'open-register') {
          authError = null;
          authMode = 'register';
          authModalOpen = true;
          render();
        } else if (action === 'close-auth') {
          authModalOpen = false;
          render();
        } else if (action === 'toggle-auth-mode') {
          authMode = authMode === 'login' ? 'register' : 'login';
          authError = null;
          render();
        } else if (action === 'google-auth') {
          void (async () => {
            authError = null;
            const fbRes = await signInWithGooglePopup(firebaseConfig);
            if (fbRes.redirecting) {
              showToast('Redirecting to Google Sign-In...');
              return;
            }
            if (!fbRes.ok || !fbRes.idToken) {
              authError = fbRes.error ?? 'GOOGLE_AUTH_FAILED';
              render();
              return;
            }
            if (firebaseReady && fbRes.localId) {
              activeUserUid = fbRes.localId;
              activeUserEmail = fbRes.email ?? '';
              api.setSession({
                token: fbRes.idToken,
                userId: fbRes.localId,
                email: activeUserEmail,
              });
              const found = await findFamilyForParentInFirestore(
                fbRes.localId,
                activeUserEmail,
                firebaseConfig,
              );
              if (found) {
                attachFirestoreFamily(found.familyId);
              }
              authModalOpen = false;
              isLive = true;
              showToast(gl(state.locale, 'liveMode'));
              render();
              return;
            }
            const res = await api.loginWithGoogle(fbRes.idToken);
            if (!res.ok) {
              authError = res.offline ? gl(state.locale, 'offlineMode') : (res.error ?? 'GOOGLE_AUTH_FAILED');
              render();
              return;
            }
            authModalOpen = false;
            connectRealtime();
            await refreshOverview(true);
            showToast(gl(state.locale, 'liveMode'));
          })();
        } else if (action === 'toggle-app-block') {
          const pkg = btn.dataset.pkg ?? '';
          const label = btn.dataset.label ?? pkg;
          if (!pkg) return;
          const current = (state.appLimits ?? []).find((r) => r.packageName === pkg);
          const nextBlocked = !Boolean(current?.blocked);
          const isUnlimited = Boolean(current?.unlimited || (current?.dailyLimitMinutes ?? 0) < 0);
          const nextLimits = upsertAppLimitRule(state.appLimits ?? [], {
            packageName: pkg,
            label,
            unlimited: isUnlimited,
            blocked: nextBlocked,
            dailyLimitMinutes: isUnlimited
              ? -1
              : !nextBlocked && (current?.dailyLimitMinutes ?? 0) === 0
                ? 60
                : current?.dailyLimitMinutes,
          });
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(applyAppLimits(rawFamilyState, nextLimits, activeUserEmail || 'parent'));
          } else {
            state = { ...state, appLimits: nextLimits };
            render();
          }
        } else if (action === 'save-app-limits') {
          const payload = mergeInstalledAppsWithLimits(
            state.installedApps ?? [],
            state.appLimits ?? [],
          ).map((r) => ({
            packageName: r.packageName,
            label: r.label,
            category: r.category,
            appCategory: r.appCategory,
            tags: r.tags,
            unlimited: Boolean(r.unlimited || r.dailyLimitMinutes < 0),
            blocked: Boolean(r.blocked),
            dailyLimitMinutes: r.dailyLimitMinutes,
            childSelfCapMinutes: r.childSelfCapMinutes,
          }));
          void (async () => {
            if (rawFamilyState && firebaseReady && activeFamilyId) {
              await commitRawState(applyAppLimits(rawFamilyState, payload, activeUserEmail || 'parent'));
              showToast('App limits saved');
              return;
            }
            if (!api.getToken()) {
              showToast(gl(state.locale, 'offlineMode'));
              return;
            }
            const res = await api.updateAppLimits(payload);
            if (res.ok) {
              showToast('App limits saved');
              await refreshOverview(true);
            } else {
              showToast(res.offline ? gl(state.locale, 'offlineMode') : (res.error ?? 'ERROR'));
            }
          })();
        } else if (action === 'submit-auth') {
          const email = root.querySelector<HTMLInputElement>('#auth-email')?.value.trim() ?? '';
          const password = root.querySelector<HTMLInputElement>('#auth-password')?.value ?? '';
          const familyName = root.querySelector<HTMLInputElement>('#auth-family')?.value.trim() ?? '';
          void (async () => {
            if (firebaseReady) {
              const fbRes =
                authMode === 'login'
                  ? await signInWithEmailSdk(email, password, firebaseConfig)
                  : await signUpWithEmailSdk(email, password, firebaseConfig);
              if (fbRes.ok && fbRes.localId) {
                activeUserUid = fbRes.localId;
                activeUserEmail = fbRes.email ?? email;
                api.setSession({
                  token: fbRes.idToken ?? '',
                  userId: fbRes.localId,
                  email: activeUserEmail,
                });
                const found = await findFamilyForParentInFirestore(fbRes.localId, activeUserEmail, firebaseConfig);
                if (found) {
                  attachFirestoreFamily(found.familyId);
                } else if (authMode === 'register' && familyName) {
                  const created = createInitialAndroidFamily(fbRes.localId, activeUserEmail, familyName);
                  activeFamilyId = fbRes.localId;
                  await commitRawState(created);
                  attachFirestoreFamily(fbRes.localId);
                }
                authModalOpen = false;
                isLive = true;
                showToast(gl(state.locale, 'liveMode'));
                return;
              }
              const restFallback = await firebaseAuthRequest(
                authMode === 'login' ? 'signIn' : 'signUp',
                email,
                password,
                firebaseConfig,
              );
              if (!restFallback.ok) {
                authError = fbRes.error ?? restFallback.error ?? 'AUTH_FAILED';
                render();
                return;
              }
            }
            const res =
              authMode === 'login'
                ? await api.login(email, password)
                : await api.register(familyName || 'Family', email, password);
            if (!res.ok) {
              authError = res.offline ? gl(state.locale, 'offlineMode') : (res.error ?? 'AUTH_FAILED');
              render();
              return;
            }
            authModalOpen = false;
            connectRealtime();
            await refreshOverview(true);
            showToast(gl(state.locale, 'liveMode'));
          })();
        } else if (action === 'create-family') {
          const name = root.querySelector<HTMLInputElement>('#setup-family-name')?.value.trim() ?? '';
          if (!name) return;
          void (async () => {
            if (firebaseReady && activeUserUid) {
              const created = createInitialAndroidFamily(activeUserUid, activeUserEmail, name);
              activeFamilyId = activeUserUid;
              await commitRawState(created);
              attachFirestoreFamily(activeUserUid);
              showToast('Family created');
              return;
            }
            const res = await api.createFamily(name);
            if (res.ok) {
              showToast('Family created');
              await refreshOverview(true);
            } else {
              showToast(res.error ?? 'ERROR');
            }
          })();
        } else if (action === 'send-parent-message') {
          const childId = root.querySelector<HTMLSelectElement>('#pm-child-select')?.value ?? '';
          const input = root.querySelector<HTMLInputElement>('#pm-text-input');
          const text = (input?.value ?? '').trim();
          if (!childId || !text) return;
          void (async () => {
            if (rawFamilyState && firebaseReady && activeFamilyId) {
              await commitRawState(applyParentMessage(rawFamilyState, childId, text, activeUserEmail || 'parent'));
              if (input) input.value = '';
              showToast('Message sent');
              return;
            }
            const res = await api.sendParentMessage(childId, text);
            if (res.ok) {
              if (input) input.value = '';
              showToast('Message sent');
              await refreshOverview(true);
            } else {
              showToast(res.error ?? 'ERROR');
            }
          })();
        } else if (action === 'create-habit') {
          const childId = root.querySelector<HTMLSelectElement>('#habit-child-select')?.value ?? '';
          const title = root.querySelector<HTMLInputElement>('#habit-title-input')?.value.trim() ?? '';
          const parentNote = root.querySelector<HTMLInputElement>('#habit-note-input')?.value.trim() || undefined;
          const rewardXp = Number(root.querySelector<HTMLInputElement>('#habit-xp-input')?.value ?? 25);
          const rewardCoins = Number(root.querySelector<HTMLInputElement>('#habit-coins-input')?.value ?? 15);
          if (!childId || !title) return;
          void (async () => {
            const res = await api.createHabit({
              childId,
              title,
              icon: '⭐',
              kind: 'HABIT',
              targetPerWeek: 5,
              parentNote,
              rewardXp,
              rewardCoins,
            });
            if (res.ok) {
              showToast('Habit added');
              await refreshOverview(true);
            } else {
              showToast(res.error ?? 'ERROR');
            }
          })();
        } else if (action === 'grant-coins') {
          const id = btn.dataset.id ?? '';
          const amount = Math.max(0, Number(btn.dataset.amount) || 0);
          const child = state.children.find((c) => c.id === id);
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(applyGrantCoins(rawFamilyState, id, amount, activeUserEmail || 'parent'));
            showToast(`+${amount} coins granted`);
          } else {
            state = {
              ...state,
              children: state.children.map((c) =>
                c.id === id ? { ...c, coins: (c.coins ?? 0) + amount } : c,
              ),
            };
            recordAudit('GRANT_COINS', `Pridané mince: +${amount} (${child?.name ?? id})`, id, child?.name);
            showToast(`+${amount} coins granted`);
          }
        } else if (action === 'copy-totp-uri') {
          const secret = ensureTotpSecret();
          const uri = buildOtpAuthUri(secret, api.getSession()?.email ?? 'family');
          void navigator.clipboard?.writeText(uri).catch(() => undefined);
          showToast('otpauth:// copied');
        } else if (action === 'add-coparent') {
          const input = root.querySelector<HTMLInputElement>('#coparent-email-input');
          const em = (input?.value ?? '').trim().toLowerCase();
          if (!em) return;
          if (!(state.coParentEmails ?? []).includes(em)) {
            const nextList = [...(state.coParentEmails ?? []), em];
            if (rawFamilyState && firebaseReady && activeFamilyId) {
              void commitRawState(applyCoParentUpdate(rawFamilyState, nextList, activeUserEmail || 'parent'));
            } else {
              state = { ...state, coParentEmails: nextList };
              recordAudit('ADD_COPARENT', `Pridaný spolurodič: ${em}`);
            }
            showToast('Co-parent added');
          }
        } else if (action === 'val-preset') {
          const id = btn.dataset.id ?? '';
          const coins = Math.max(0, Number(btn.dataset.coins) || 0);
          draftValuationCoins.set(id, coins);
          render();
        } else if (action === 'val-confirm') {
          const id = btn.dataset.id ?? '';
          const coins = draftValuationCoins.get(id) ?? 0;
          const weightTier =
            coins <= 0 ? 'NONE' : coins <= 10 ? 'LIGHT' : coins <= 20 ? 'MEDIUM' : 'HEAVY';
          const trackingOnly = coins <= 0;
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(
              applyHabitValuation(rawFamilyState, id, coins, trackingOnly, weightTier, activeUserEmail || 'parent'),
            );
            showToast('Valuation saved');
          } else {
            state = {
              ...state,
              habits: (state.habits ?? []).map((h) =>
                h.habitId === id
                  ? {
                      ...h,
                      rewardCoins: coins,
                      weightTier,
                      valuationStatus: trackingOnly ? 'TRACKING_ONLY' : 'VALUED_WITH_COINS',
                    }
                  : h,
              ),
            };
            showToast('Valuation saved');
            if (api.getToken()) {
              void api.valuateHabit(id, { rewardCoins: coins, trackingOnly, weightTier });
            }
          }
        } else if (action === 'delete-habit') {
          const id = btn.dataset.id ?? '';
          state = { ...state, habits: (state.habits ?? []).filter((h) => h.habitId !== id) };
          render();
          if (api.getToken()) {
            void api.deleteHabit(id);
          }
        } else if (action === 'add-child') {
          const name = root.querySelector<HTMLInputElement>('#setup-child-name')?.value.trim() ?? '';
          const age = Number(root.querySelector<HTMLInputElement>('#setup-child-age')?.value ?? 10);
          if (!name) return;
          void (async () => {
            if (rawFamilyState && firebaseReady && activeFamilyId) {
              await commitRawState(applyAddChild(rawFamilyState, name, Number.isFinite(age) ? age : 10, activeUserEmail || 'parent'));
              showToast('Child added');
              return;
            }
            const res = await api.addChild(name, Number.isFinite(age) ? age : 10);
            if (res.ok) {
              showToast('Child added');
              await refreshOverview(true);
            } else {
              showToast(res.error ?? 'ERROR');
            }
          })();
        } else if (action === 'create-quest') {
          const childId = root.querySelector<HTMLSelectElement>('#quest-child-select')?.value ?? '';
          const title = root.querySelector<HTMLInputElement>('#quest-title-input')?.value.trim() ?? '';
          const type = (root.querySelector<HTMLSelectElement>('#quest-type-select')?.value ?? 'CHORE') as
            | 'CHORE'
            | 'HOMEWORK'
            | 'READING'
            | 'EXERCISE'
            | 'HABIT';
          const coinsReward = Number(root.querySelector<HTMLInputElement>('#quest-coins-input')?.value ?? 30);
          const xpReward = Number(root.querySelector<HTMLInputElement>('#quest-xp-input')?.value ?? 50);
          if (!childId || !title) return;
          void (async () => {
            if (rawFamilyState && firebaseReady && activeFamilyId) {
              await commitRawState(
                addAndroidQuest(
                  rawFamilyState,
                  { childId, title, type, xpReward, rewardCoins: coinsReward, requiresPhotoProof: questRequiresPhoto },
                  activeUserEmail || 'parent',
                ),
              );
              showToast('Quest created');
              return;
            }
            const res = await api.createQuest({
              childId,
              title,
              type,
              xpReward,
              coinsReward,
              requiresPhotoProof: questRequiresPhoto,
            });
            if (res.ok) {
              showToast('Quest created');
              await refreshOverview(true);
            } else {
              showToast(res.error ?? 'ERROR');
            }
          })();
        } else if (action === 'logout') {
          if (unsubFirestore) {
            unsubFirestore();
            unsubFirestore = null;
          }
          if (firebaseReady) void signOutFirebaseSdk(firebaseConfig);
          lockDeveloperMode();
          activeFamilyId = null;
          activeUserUid = null;
          activeUserEmail = '';
          rawFamilyState = null;
          api.logout();
          disconnectSse();
          isLive = false;
          state = createEmptyGuardState();
          render();
        } else if (action === 'sync-overview') {
          void refreshOverview(false);
        } else if (action === 'approve-quest' || action === 'deny-quest') {
          const id = btn.dataset.id ?? '';
          const status = action === 'approve-quest' ? 'approved' : 'denied';
          const comment = draftComments.get(id) ?? '';
          const target = state.questProofs.find((q) => q.id === id);
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(
              applyQuestDecision(rawFamilyState, id, status === 'approved', activeUserEmail || 'parent'),
            );
            showToast(`${gl(state.locale, status)}`);
          } else {
            state = {
              ...state,
              questProofs: reviewQuestProof(state.questProofs, id, status, comment),
            };
            showToast(`${gl(state.locale, status)}`);
            if (api.getToken() && target?.questId && target?.submissionId) {
              void api.reviewQuestSubmission(
                target.questId,
                target.submissionId,
                status === 'approved' ? 'APPROVE' : 'REJECT',
                comment,
              );
            }
          }
        } else if (action === 'approve-ask' || action === 'deny-ask') {
          const id = btn.dataset.id ?? '';
          const status = action === 'approve-ask' ? 'approved' : 'denied';
          if (rawFamilyState && firebaseReady && activeFamilyId) {
            void commitRawState(
              applyTimeRequestDecision(rawFamilyState, id, status === 'approved', activeUserEmail || 'parent'),
            );
            showToast(`${gl(state.locale, status)}`);
          } else {
            state = {
              ...state,
              askRequests: reviewAskRequest(state.askRequests, id, status, ''),
            };
            showToast(`${gl(state.locale, status)}`);
            if (api.getToken()) {
              void api.reviewException(id, status === 'approved' ? 'APPROVE' : 'REJECT', '');
            }
          }
        } else if (action === 'toggle-service') {
          const id = btn.dataset.id ?? '';
          const set = new Set(state.networkPolicy.blockedServices);
          if (set.has(id)) set.delete(id);
          else set.add(id);
          state = {
            ...state,
            networkPolicy: { ...state.networkPolicy, blockedServices: [...set] },
          };
          render();
          void syncPolicyToBackend();
        } else if (action === 'set-browser-mode') {
          const mode = btn.dataset.mode as GuardState['networkPolicy']['browserMode'];
          state = { ...state, networkPolicy: { ...state.networkPolicy, browserMode: mode } };
          render();
          void syncPolicyToBackend();
        } else if (action === 'add-allow') {
          const input = root.querySelector<HTMLInputElement>('#allow-input');
          const d = (input?.value ?? '').trim().toLowerCase();
          if (d && !state.networkPolicy.allowlistDomains.includes(d)) {
            state = {
              ...state,
              networkPolicy: {
                ...state.networkPolicy,
                allowlistDomains: [...state.networkPolicy.allowlistDomains, d],
              },
            };
            render();
            void syncPolicyToBackend();
          }
        } else if (action === 'remove-allow') {
          const d = btn.dataset.domain;
          state = {
            ...state,
            networkPolicy: {
              ...state.networkPolicy,
              allowlistDomains: state.networkPolicy.allowlistDomains.filter((x) => x !== d),
            },
          };
          render();
          void syncPolicyToBackend();
        } else if (action === 'add-block') {
          const input = root.querySelector<HTMLInputElement>('#block-input');
          const d = (input?.value ?? '').trim().toLowerCase();
          if (d && !state.networkPolicy.blockedDomains.includes(d)) {
            state = {
              ...state,
              networkPolicy: {
                ...state.networkPolicy,
                blockedDomains: [...state.networkPolicy.blockedDomains, d],
              },
            };
            render();
            void syncPolicyToBackend();
          }
        } else if (action === 'remove-block') {
          const d = btn.dataset.domain;
          state = {
            ...state,
            networkPolicy: {
              ...state.networkPolicy,
              blockedDomains: state.networkPolicy.blockedDomains.filter((x) => x !== d),
            },
          };
          render();
          void syncPolicyToBackend();
        } else if (action === 'test-domain') {
          const input = root.querySelector<HTMLInputElement>('#domain-test-input');
          const domain = (input?.value ?? '').trim();
          state = {
            ...state,
            domainTestInput: domain,
            domainTestResult: testDomainPolicy(domain, state.networkPolicy),
          };
          render();
        } else if (action === 'select-platform') {
          state = {
            ...state,
            enrollmentPlatform: btn.dataset.platform as GuardState['enrollmentPlatform'],
          };
          render();
        } else if (action === 'generate-enroll') {
          const childId = state.children[0]?.id ?? '';
          void (async () => {
            if (api.getToken() && childId) {
              const res = await api.createEnrollToken(childId, state.enrollmentPlatform);
              if (res.ok && res.data) {
                enrollResult = res.data;
                showToast('Enrollment code generated');
                return;
              }
            }
            const fallbackCode = `AQ-${Math.floor(100000 + Math.random() * 900000)}`;
            enrollResult = {
              code: fallbackCode,
              qrPayload: JSON.stringify({
                server: api.baseUrl,
                code: fallbackCode,
                platform: state.enrollmentPlatform,
              }),
            };
            showToast('Offline enrollment code generated');
          })();
        } else if (action === 'sign-break-glass') {
          void (async () => {
            if (api.getToken() && state.selectedDeviceForBreakGlass) {
              const res = await api.signBreakGlass(
                state.selectedDeviceForBreakGlass,
                breakGlassNonce.trim() || undefined,
              );
              if (res.ok && res.data) {
                state = {
                  ...state,
                  breakGlassToken: String(res.data.signature ?? res.data.token ?? JSON.stringify(res.data)),
                };
                showToast('Signed via /api/devices/:id/break-glass/sign');
                return;
              }
            }
            const signed = buildBreakGlassSignature(state.selectedDeviceForBreakGlass || 'device');
            state = { ...state, breakGlassToken: signed.token };
            showToast(`Signed via ${signed.endpoint}`);
          })();
        } else if (action === 'gdpr-export') {
          void (async () => {
            let json = buildGdprExportPayload(state);
            if (api.getToken()) {
              const res = await api.gdprExport();
              if (res.ok && res.data) {
                json = JSON.stringify(res.data, null, 2);
              }
            }
            const blob = new Blob([json], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'aegisquest-gdpr-export.json';
            a.click();
            URL.revokeObjectURL(url);
            showToast('GDPR export downloaded');
          })();
        } else if (action === 'gdpr-open-erase') {
          state = { ...state, gdprModalOpen: true };
          render();
        } else if (action === 'gdpr-cancel-erase') {
          state = { ...state, gdprModalOpen: false };
          render();
        } else if (action === 'gdpr-confirm-erase') {
          void (async () => {
            if (firebaseReady && activeFamilyId) {
              await deleteFamilyFromFirestore(activeFamilyId, firebaseConfig).catch(() => undefined);
              if (unsubFirestore) {
                unsubFirestore();
                unsubFirestore = null;
              }
              void signOutFirebaseSdk(firebaseConfig);
              activeFamilyId = null;
              rawFamilyState = null;
            }
            if (api.getToken()) {
              await api.gdprErase();
              api.logout();
              disconnectSse();
              isLive = false;
            }
            lockDeveloperMode();
            state = { ...createEmptyGuardState(), gdprEraseCompleted: true };
            showToast('GDPR erase request queued');
          })();
        }
      });
    });
  };

  render();
  void refreshTotpCode().then(() => render());

  window.addEventListener('keydown', (ev) => {
    if (ev.ctrlKey && ev.shiftKey && ev.altKey && ev.key.toLowerCase() === 'd') {
      if (api.getToken() || activeUserUid) {
        ev.preventDefault();
        devUnlockError = null;
        devUnlockModalOpen = true;
        render();
      }
    }
  });

  // Live 1-second in-place updates (ZERO full DOM re-render so inputs/sliders never lose focus)
  const updateLiveTimersInPlace = (): void => {
    totpSecondsLeft = secondsRemainingInWindow();
    const pct = Math.max(0, Math.min(100, (totpSecondsLeft / 300) * 100));
    const formattedCode = formatTotpDisplay(currentTotpCode);
    const secsText = `Platný ešte ${formatLiveCountdown(totpSecondsLeft)} (${totpSecondsLeft}s)`;

    root.querySelectorAll<HTMLElement>('[data-live-totp-secs]').forEach((el) => {
      el.textContent = secsText;
    });
    root.querySelectorAll<HTMLElement>('[data-live-totp-bar]').forEach((el) => {
      el.style.width = `${pct.toFixed(1)}%`;
    });
    root.querySelectorAll<HTMLElement>('[data-live-totp-code]').forEach((el) => {
      el.textContent = formattedCode;
    });

    if (state.stateUpdatedAtMs) {
      const ageSec = Math.max(0, Math.floor((Date.now() - state.stateUpdatedAtMs) / 1000));
      root.querySelectorAll<HTMLElement>('[data-live-sync-age]').forEach((el) => {
        el.textContent = `Posledná synchronizácia pred ${ageSec}s`;
      });
    }

    for (const child of state.children) {
      const totalSec = Math.max(1, child.sharedPool.limitMinutes * 60);
      const usedSec = Math.max(0, child.usedSecondsToday ?? child.sharedPool.usedMinutes * 60);
      const remSec = Math.max(0, totalSec - usedSec);
      const usedPct = Math.min(100, Math.round((usedSec / totalSec) * 100));
      root.querySelectorAll<HTMLElement>(`[data-live-child-rem="${CSS.escape(child.id)}"]`).forEach((el) => {
        el.textContent = formatLiveCountdown(remSec);
      });
      root.querySelectorAll<HTMLElement>(`[data-live-child-bar="${CSS.escape(child.id)}"]`).forEach((el) => {
        el.style.width = `${usedPct}%`;
      });
    }

    for (const rule of state.appLimits ?? []) {
      if (rule.blocked || rule.unlimited || rule.dailyLimitMinutes < 0) continue;
      const totalSec = Math.max(1, rule.dailyLimitMinutes * 60);
      const usedSec = Math.max(0, rule.usedSecondsToday ?? 0);
      const remSec = Math.max(0, totalSec - usedSec);
      const remPct = Math.min(100, Math.round((remSec / totalSec) * 100));
      root.querySelectorAll<HTMLElement>(`[data-live-app-rem="${CSS.escape(rule.packageName)}"]`).forEach((el) => {
        el.textContent = formatLiveCountdown(remSec);
      });
      root.querySelectorAll<HTMLElement>(`[data-live-app-bar="${CSS.escape(rule.packageName)}"]`).forEach((el) => {
        el.style.width = `${remPct}%`;
      });
    }

    if (totpSecondsLeft >= 299) {
      void refreshTotpCode().then(() => {
        const nextCode = formatTotpDisplay(currentTotpCode);
        root.querySelectorAll<HTMLElement>('[data-live-totp-code]').forEach((el) => {
          el.textContent = nextCode;
        });
      });
    }
  };

  window.setInterval(updateLiveTimersInPlace, 1000);

  if (firebaseReady) {
    subscribeAuthState((user) => {
      if (!user) {
        activeUserUid = null;
        activeUserEmail = '';
        activeFamilyId = null;
        rawFamilyState = null;
        isLive = false;
        if (unsubFirestore) {
          unsubFirestore();
          unsubFirestore = null;
        }
        render();
        return;
      }
      activeUserUid = user.uid;
      activeUserEmail = user.email ?? '';
      void findFamilyForParentInFirestore(user.uid, activeUserEmail, firebaseConfig).then((found) => {
        if (found) attachFirestoreFamily(found.familyId);
        isLive = true;
        render();
      });
    }, firebaseConfig);
  } else if (api.getToken()) {
    connectRealtime();
    void refreshOverview(true);
  }
}
