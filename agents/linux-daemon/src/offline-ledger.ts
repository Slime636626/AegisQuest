import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface LedgerRecord {
  uid: number;
  consumedSeconds: number;
  lastUpdatedIso: string;
}

interface SealedLedgerFile {
  version: 1;
  records: LedgerRecord[];
  sealedAtIso: string;
  hmac: string;
}

export interface OfflineLedgerOptions {
  filePath: string;
  secret: string;
  nowNs?: () => bigint;
  nowIso?: () => string;
}

function computeHmac(secret: string, version: number, records: LedgerRecord[], sealedAtIso: string): string {
  const sorted = [...records].sort((a, b) => a.uid - b.uid);
  const payload = JSON.stringify({ version, records: sorted, sealedAtIso });
  return crypto.createHmac('sha256', secret).update(payload).digest('base64url');
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Monotonic offline time-metering ledger backed by an HMAC-sealed file.
 * Uses process.hrtime.bigint() (CLOCK_MONOTONIC on Linux) so wall-clock jumps
 * cannot roll back consumed time, and persists state across daemon restarts.
 */
export class OfflineLedger {
  private readonly filePath: string;
  private readonly secret: string;
  private readonly nowNs: () => bigint;
  private readonly nowIso: () => string;
  private readonly consumedByUid = new Map<number, number>();
  private readonly activeStartByUid = new Map<number, bigint>();
  public readonly tamperDetected: boolean;

  private constructor(options: OfflineLedgerOptions, tamperDetected: boolean) {
    this.filePath = options.filePath;
    this.secret = options.secret;
    this.nowNs = options.nowNs ?? (() => process.hrtime.bigint());
    this.nowIso = options.nowIso ?? (() => new Date().toISOString());
    this.tamperDetected = tamperDetected;
  }

  static open(options: OfflineLedgerOptions): OfflineLedger {
    let tamperDetected = false;
    const ledger = new OfflineLedger(options, false);

    if (fs.existsSync(options.filePath)) {
      try {
        const raw = fs.readFileSync(options.filePath, 'utf8');
        const parsed = JSON.parse(raw) as SealedLedgerFile;
        const expectedHmac = computeHmac(
          options.secret,
          parsed.version,
          parsed.records,
          parsed.sealedAtIso,
        );

        if (parsed.version !== 1 || !Array.isArray(parsed.records) || !safeEqual(parsed.hmac, expectedHmac)) {
          tamperDetected = true;
        } else {
          for (const rec of parsed.records) {
            if (Number.isInteger(rec.uid) && typeof rec.consumedSeconds === 'number' && rec.consumedSeconds >= 0) {
              ledger.consumedByUid.set(rec.uid, rec.consumedSeconds);
            }
          }
        }
      } catch {
        tamperDetected = true;
      }
    }

    if (tamperDetected) {
      return new OfflineLedger(options, true);
    }

    return ledger;
  }

  startSession(uid: number): void {
    if (!this.activeStartByUid.has(uid)) {
      this.activeStartByUid.set(uid, this.nowNs());
    }
  }

  tick(uid: number): number {
    const start = this.activeStartByUid.get(uid);
    if (start === undefined) {
      return this.getConsumedSeconds(uid);
    }
    const now = this.nowNs();
    const deltaNs = now > start ? now - start : 0n;
    const deltaSeconds = Number(deltaNs) / 1_000_000_000;
    const next = (this.consumedByUid.get(uid) ?? 0) + deltaSeconds;
    this.consumedByUid.set(uid, next);
    this.activeStartByUid.set(uid, now);
    return next;
  }

  stopSession(uid: number): number {
    const total = this.tick(uid);
    this.activeStartByUid.delete(uid);
    this.persist();
    return total;
  }

  recordConsumed(uid: number, seconds: number): number {
    if (seconds < 0) return this.getConsumedSeconds(uid);
    const next = (this.consumedByUid.get(uid) ?? 0) + seconds;
    this.consumedByUid.set(uid, next);
    return next;
  }

  getConsumedSeconds(uid: number): number {
    return this.consumedByUid.get(uid) ?? 0;
  }

  resetUid(uid: number): void {
    this.consumedByUid.set(uid, 0);
    this.activeStartByUid.delete(uid);
    this.persist();
  }

  persist(): void {
    const records: LedgerRecord[] = [];
    const lastUpdatedIso = this.nowIso();
    for (const [uid, consumedSeconds] of this.consumedByUid.entries()) {
      records.push({ uid, consumedSeconds, lastUpdatedIso });
    }
    records.sort((a, b) => a.uid - b.uid);

    const sealedAtIso = this.nowIso();
    const sealed: SealedLedgerFile = {
      version: 1,
      records,
      sealedAtIso,
      hmac: computeHmac(this.secret, 1, records, sealedAtIso),
    };

    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(sealed, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, this.filePath);
  }
}
