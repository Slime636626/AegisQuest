import { AEGISQUEST_SCHEMA_SQL } from './schema.js';
import type {
  ChildRecord,
  DeviceRecord,
  FamilyRecord,
  LocationPingRecord,
  TamperEventRecord,
  UsageLogRecord,
} from './store.js';

export interface PgQueryResult<Row = Record<string, unknown>> {
  rows: Row[];
  rowCount?: number | null;
}

export interface PgQueryClient {
  query<Row = Record<string, unknown>>(text: string, params?: unknown[]): Promise<PgQueryResult<Row>>;
  end?: () => Promise<void>;
}

/**
 * PostgreSQL repository adapter matching AEGISQUEST_SCHEMA_SQL (`schema.ts`).
 * Wired when `DATABASE_URL` is configured and a `PgQueryClient` (e.g. `pg.Pool`)
 * is supplied without adding hard runtime dependencies to the workspace.
 */
export class PgStore {
  public readonly connectionString: string;
  private readonly client: PgQueryClient;

  constructor(connectionString: string, client: PgQueryClient) {
    this.connectionString = connectionString;
    this.client = client;
  }

  async initSchema(): Promise<void> {
    await this.client.query(AEGISQUEST_SCHEMA_SQL);
  }

  async upsertFamily(family: FamilyRecord): Promise<void> {
    await this.client.query(
      `INSERT INTO families (family_id, family_name, signing_public_key_pem, signing_private_key_enc, created_at)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (family_id) DO UPDATE SET
         family_name = EXCLUDED.family_name,
         signing_public_key_pem = EXCLUDED.signing_public_key_pem,
         signing_private_key_enc = EXCLUDED.signing_private_key_enc`,
      [
        family.familyId,
        family.familyName,
        family.signingPublicKeyPem,
        family.signingPrivateKeyPem,
        family.createdAt,
      ],
    );
  }

  async upsertChild(child: ChildRecord): Promise<void> {
    await this.client.query(
      `INSERT INTO children (child_id, family_id, name, age, xp, level, coins, streak_days, last_quest_date, badges, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11)
       ON CONFLICT (child_id) DO UPDATE SET
         name = EXCLUDED.name,
         age = EXCLUDED.age,
         xp = EXCLUDED.xp,
         level = EXCLUDED.level,
         coins = EXCLUDED.coins,
         streak_days = EXCLUDED.streak_days,
         last_quest_date = EXCLUDED.last_quest_date,
         badges = EXCLUDED.badges`,
      [
        child.childId,
        child.familyId,
        child.name,
        child.age,
        child.xp,
        child.level,
        child.coins,
        child.streakDays,
        child.lastQuestDate,
        JSON.stringify(child.badges),
        child.createdAt,
      ],
    );
  }

  async upsertDevice(device: DeviceRecord): Promise<void> {
    await this.client.query(
      `INSERT INTO devices (device_id, family_id, child_id, platform, binding_mode, os_subject_id, display_name, public_key_pem, last_sync_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (device_id) DO UPDATE SET
         display_name = EXCLUDED.display_name,
         public_key_pem = EXCLUDED.public_key_pem,
         last_sync_at = EXCLUDED.last_sync_at`,
      [
        device.deviceId,
        device.familyId,
        device.childId,
        device.platform,
        device.bindingMode,
        device.osSubjectId ?? null,
        device.displayName,
        device.publicKeyPem ?? null,
        device.lastSyncAt ?? null,
        device.createdAt,
      ],
    );
  }

  async insertUsageLog(entry: UsageLogRecord): Promise<void> {
    await this.client.query(
      `INSERT INTO usage_ledger (family_id, child_id, device_id, category, minutes_delta, recorded_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        entry.familyId,
        entry.childId,
        entry.deviceId,
        entry.category,
        entry.minutesDelta,
        entry.recordedAt,
      ],
    );
  }

  async insertTamperEvent(event: TamperEventRecord): Promise<void> {
    await this.client.query(
      `INSERT INTO tamper_events (family_id, device_id, event_type, severity, details, recorded_at)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
      [
        event.familyId,
        event.deviceId,
        event.eventType,
        event.severity,
        JSON.stringify(event.details),
        event.recordedAt,
      ],
    );
  }

  async insertLocationPing(ping: LocationPingRecord): Promise<void> {
    await this.client.query(
      `INSERT INTO location_pings (family_id, child_id, lat, lng, accuracy_meters, recorded_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        ping.familyId,
        ping.childId,
        ping.lat,
        ping.lng,
        ping.accuracyMeters ?? null,
        ping.recordedAt,
      ],
    );
  }

  async eraseFamily(familyId: string): Promise<void> {
    await this.client.query(`DELETE FROM families WHERE family_id = $1`, [familyId]);
  }

  async close(): Promise<void> {
    if (this.client.end) await this.client.end();
  }
}
