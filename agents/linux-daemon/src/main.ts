import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { BackendSyncClient, type DevicePolicyResponse } from './backend-sync.js';
import { createIpcBridge, UidTokenStore, type IpcBridgeServer } from './ipc-bridge.js';
import { generateNftablesRuleset } from './nftables-generator.js';
import { OfflineLedger } from './offline-ledger.js';
import { UidPolicyRouter } from './uid-policy-router.js';

export interface DaemonChildConfig {
  uid: number;
  childProfileId: string;
  username?: string;
}

export interface DaemonConfig {
  dryRun?: boolean;
  ipcHost?: string;
  ipcPort?: number;
  dnsFilterPort?: number;
  launcherDistDir?: string;
  ledgerPath?: string;
  ledgerSecret?: string;
  adminUids?: number[];
  children?: DaemonChildConfig[];
  backendUrl?: string;
  deviceId?: string;
  deviceToken?: string;
  syncIntervalMs?: number;
  logger?: (msg: string) => void;
}

export interface RunningDaemon {
  dryRun: boolean;
  ipcPort: number;
  router: UidPolicyRouter;
  ledger: OfflineLedger;
  tokenStore: UidTokenStore;
  lastNftablesRuleset: string;
  lastPolicyVersion: number | null;
  syncClient: BackendSyncClient | null;
  stop(): Promise<void>;
}

export async function startDaemon(config: DaemonConfig = {}): Promise<RunningDaemon> {
  const dryRun = config.dryRun ?? true;
  const log = config.logger ?? ((msg: string) => console.log(`[aegisquest-linux-daemon] ${msg}`));
  const dnsFilterPort = config.dnsFilterPort ?? 5353;
  const ledgerPath = config.ledgerPath ?? path.join(process.cwd(), 'aegisquest-ledger.json');
  const ledgerSecret = config.ledgerSecret ?? process.env['AEGISQUEST_LEDGER_SECRET'] ?? 'dev-ephemeral-secret';

  const router = new UidPolicyRouter();
  for (const uid of config.adminUids ?? []) {
    router.registerAdmin(uid);
  }
  let bridgeToken: string | undefined;
  const tokenStore = new UidTokenStore();
  for (const child of config.children ?? []) {
    router.registerChild(child.uid, child.childProfileId, child.username);
    const issued = tokenStore.issueToken(child.uid);
    if (!bridgeToken) bridgeToken = issued;
  }

  const ledger = OfflineLedger.open({ filePath: ledgerPath, secret: ledgerSecret });
  if (ledger.tamperDetected) {
    log('WARNING: Offline ledger tamper detected; starting clean sealed state.');
  }

  let lastPolicyVersion: number | null = null;
  const renderRuleset = () =>
    generateNftablesRuleset({
      childUids: router.getEnforcedChildUids(),
      adminUids: router.getAdminUids(),
      dnsFilterPort,
      blockDoh: true,
      blockQuic: true,
    });

  let lastNftablesRuleset = renderRuleset();
  if (dryRun) {
    log(`Running in DRY-RUN mode (no host nftables/systemd mutations). Generated ruleset (${lastNftablesRuleset.length} bytes).`);
  }

  const bridge: IpcBridgeServer = await createIpcBridge({
    host: config.ipcHost ?? '127.0.0.1',
    port: config.ipcPort ?? 0,
    tokenStore,
    launcherDistDir: config.launcherDistDir ?? process.env['AEGISQUEST_LAUNCHER_DIR'],
    bridgeToken,
    onStatus: (uid) => ({
      uid,
      role: router.classifyUid(uid),
      enforced: router.isEnforced(uid),
      dryRun,
      consumedSeconds: ledger.getConsumedSeconds(uid),
      policyVersion: lastPolicyVersion,
    }),
  });

  let syncClient: BackendSyncClient | null = null;
  if (config.backendUrl && config.deviceId) {
    syncClient = new BackendSyncClient({
      baseUrl: config.backendUrl,
      deviceId: config.deviceId,
      deviceToken: config.deviceToken,
      intervalMs: config.syncIntervalMs ?? 30_000,
      onPolicy: (resp: DevicePolicyResponse) => {
        if (typeof resp.version === 'number') {
          lastPolicyVersion = resp.version;
        }
        lastNftablesRuleset = renderRuleset();
        log(`Applied policy snapshot version=${lastPolicyVersion ?? 'unknown'} (dryRun=${dryRun}).`);
      },
      onError: (err) => {
        log(`Backend sync error: ${err instanceof Error ? err.message : String(err)}`);
      },
    });
    syncClient.start();
  }

  let stopped = false;
  return {
    dryRun,
    ipcPort: bridge.port,
    router,
    ledger,
    tokenStore,
    get lastNftablesRuleset() {
      return lastNftablesRuleset;
    },
    get lastPolicyVersion() {
      return lastPolicyVersion;
    },
    syncClient,
    async stop(): Promise<void> {
      if (stopped) return;
      stopped = true;
      syncClient?.stop();
      await bridge.close();
      ledger.persist();
      log('Shutdown complete.');
    },
  };
}

function parseUidList(raw?: string): number[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n >= 0);
}

async function runCli(): Promise<void> {
  const dryRun = process.env['AEGISQUEST_DRY_RUN'] !== 'false';
  const adminUids = parseUidList(process.env['AEGISQUEST_ADMIN_UIDS']);
  const childUids = parseUidList(process.env['AEGISQUEST_CHILD_UIDS']);

  const daemon = await startDaemon({
    dryRun,
    ipcHost: process.env['AEGISQUEST_IPC_HOST'] ?? '127.0.0.1',
    ipcPort: Number(process.env['AEGISQUEST_IPC_PORT'] ?? '0'),
    dnsFilterPort: Number(process.env['AEGISQUEST_DNS_PORT'] ?? '5353'),
    ledgerPath: process.env['AEGISQUEST_LEDGER_PATH'],
    ledgerSecret: process.env['AEGISQUEST_LEDGER_SECRET'],
    adminUids,
    children: childUids.map((uid) => ({ uid, childProfileId: `uid-${uid}` })),
    backendUrl: process.env['AEGISQUEST_BACKEND_URL'],
    deviceId: process.env['AEGISQUEST_DEVICE_ID'],
    deviceToken: process.env['AEGISQUEST_DEVICE_TOKEN'],
  });

  const handleShutdown = (signal: string) => {
    console.log(`[aegisquest-linux-daemon] Received ${signal}, shutting down...`);
    void daemon.stop().finally(() => process.exit(0));
  };

  process.once('SIGINT', () => handleShutdown('SIGINT'));
  process.once('SIGTERM', () => handleShutdown('SIGTERM'));
}

const isEntrypoint =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  void runCli();
}
