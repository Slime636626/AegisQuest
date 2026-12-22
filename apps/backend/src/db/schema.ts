/**
 * Multi-tenant PostgreSQL schema for AegisQuest.
 *
 * Conventions:
 * - snake_case identifiers
 * - UUID primary keys for opaque cross-device entities; BIGINT identity for logs
 * - TIMESTAMPTZ everywhere
 * - TEXT + CHECK constraints for evolving enums
 * - Explicit indexes on all FK columns and hot multi-tenant query paths
 */

export type BindingMode = 'DEVICE_1_TO_1' | 'OS_USER_SID' | 'OS_USER_UID';

export const POSTGRES_TABLES = [
  'families',
  'users',
  'children',
  'devices',
  'time_pools',
  'device_caps',
  'usage_ledger',
  'rule_gates',
  'quests',
  'quest_submissions',
  'reward_items',
  'reward_ledger',
  'geofence_zones',
  'location_pings',
  'tamper_events',
  'recovery_keys',
  'exception_requests',
] as const;

export const AEGISQUEST_SCHEMA_SQL = `
CREATE TABLE families (
  family_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_name TEXT NOT NULL,
  signing_public_key_pem TEXT NOT NULL,
  signing_private_key_enc TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
  user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(family_id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('PARENT', 'CHILD')),
  push_token TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_lower_uq ON users (LOWER(email));
CREATE INDEX users_family_id_idx ON users (family_id);

CREATE TABLE children (
  child_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(family_id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  age INTEGER NOT NULL CHECK (age BETWEEN 1 AND 21),
  xp BIGINT NOT NULL DEFAULT 0 CHECK (xp >= 0),
  level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
  coins BIGINT NOT NULL DEFAULT 0 CHECK (coins >= 0),
  streak_days INTEGER NOT NULL DEFAULT 0 CHECK (streak_days >= 0),
  last_quest_date DATE,
  badges JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX children_family_id_idx ON children (family_id);

CREATE TABLE devices (
  device_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(family_id) ON DELETE CASCADE,
  child_id UUID NOT NULL REFERENCES children(child_id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('ANDROID', 'IOS', 'WINDOWS', 'MACOS', 'LINUX', 'CHROMEOS', 'TV')),
  binding_mode TEXT NOT NULL CHECK (binding_mode IN ('DEVICE_1_TO_1', 'OS_USER_SID', 'OS_USER_UID')),
  os_subject_id TEXT,
  display_name TEXT NOT NULL,
  public_key_pem TEXT,
  last_sync_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX devices_family_id_idx ON devices (family_id);
CREATE INDEX devices_child_id_idx ON devices (child_id);

CREATE TABLE time_pools (
  pool_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(family_id) ON DELETE CASCADE,
  child_id UUID NOT NULL REFERENCES children(child_id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  daily_limit_minutes INTEGER NOT NULL CHECK (daily_limit_minutes >= 0),
  weekend_limit_minutes INTEGER NOT NULL CHECK (weekend_limit_minutes >= 0),
  bonus_minutes_today INTEGER NOT NULL DEFAULT 0 CHECK (bonus_minutes_today >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX time_pools_family_child_idx ON time_pools (family_id, child_id);

CREATE TABLE device_caps (
  cap_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(family_id) ON DELETE CASCADE,
  device_id UUID NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
  child_id UUID NOT NULL REFERENCES children(child_id) ON DELETE CASCADE,
  max_minutes_per_day INTEGER NOT NULL CHECK (max_minutes_per_day >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX device_caps_device_id_idx ON device_caps (device_id);

CREATE TABLE usage_ledger (
  entry_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  family_id UUID NOT NULL REFERENCES families(family_id) ON DELETE CASCADE,
  child_id UUID NOT NULL REFERENCES children(child_id) ON DELETE CASCADE,
  device_id UUID NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  minutes_delta INTEGER NOT NULL CHECK (minutes_delta >= 0),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX usage_ledger_family_recorded_idx ON usage_ledger (family_id, recorded_at);
CREATE INDEX usage_ledger_child_id_idx ON usage_ledger (child_id);

CREATE TABLE rule_gates (
  gate_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(family_id) ON DELETE CASCADE,
  child_id UUID NOT NULL REFERENCES children(child_id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  required_before_category TEXT,
  required_minutes INTEGER NOT NULL DEFAULT 0 CHECK (required_minutes >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX rule_gates_family_child_idx ON rule_gates (family_id, child_id);

CREATE TABLE quests (
  quest_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(family_id) ON DELETE CASCADE,
  child_id UUID NOT NULL REFERENCES children(child_id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('CHORE', 'HOMEWORK', 'READING', 'EXERCISE', 'HABIT')),
  xp_reward INTEGER NOT NULL CHECK (xp_reward >= 0),
  coins_reward INTEGER NOT NULL CHECK (coins_reward >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX quests_family_child_idx ON quests (family_id, child_id);

CREATE TABLE quest_submissions (
  submission_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(family_id) ON DELETE CASCADE,
  quest_id UUID NOT NULL REFERENCES quests(quest_id) ON DELETE CASCADE,
  child_id UUID NOT NULL REFERENCES children(child_id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  note TEXT,
  proof_storage_key TEXT,
  proof_mime TEXT,
  reviewer_user_id UUID REFERENCES users(user_id) ON DELETE SET NULL,
  review_comment TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ
);
CREATE INDEX quest_submissions_quest_status_idx ON quest_submissions (quest_id, status);
CREATE INDEX quest_submissions_family_id_idx ON quest_submissions (family_id);

CREATE TABLE reward_items (
  item_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(family_id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('SYSTEM_BONUS_MINUTES', 'SYSTEM_BEDTIME_EXTENSION', 'REAL_WORLD')),
  cost_coins INTEGER NOT NULL CHECK (cost_coins > 0),
  daily_cap_per_child INTEGER NOT NULL CHECK (daily_cap_per_child > 0),
  minutes_delta INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX reward_items_family_id_idx ON reward_items (family_id);

CREATE TABLE reward_ledger (
  ledger_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(family_id) ON DELETE CASCADE,
  child_id UUID NOT NULL REFERENCES children(child_id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES reward_items(item_id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('APPLIED', 'PENDING_PARENT', 'REJECTED')),
  coins_spent INTEGER NOT NULL CHECK (coins_spent >= 0),
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX reward_ledger_family_child_idx ON reward_ledger (family_id, child_id, redeemed_at);

CREATE TABLE geofence_zones (
  zone_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(family_id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  radius_meters DOUBLE PRECISION NOT NULL CHECK (radius_meters > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX geofence_zones_family_id_idx ON geofence_zones (family_id);

CREATE TABLE location_pings (
  ping_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  family_id UUID NOT NULL REFERENCES families(family_id) ON DELETE CASCADE,
  child_id UUID NOT NULL REFERENCES children(child_id) ON DELETE CASCADE,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  accuracy_meters DOUBLE PRECISION,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX location_pings_family_recorded_idx ON location_pings (family_id, recorded_at);
CREATE INDEX location_pings_child_id_idx ON location_pings (child_id);

CREATE TABLE tamper_events (
  event_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  family_id UUID NOT NULL REFERENCES families(family_id) ON DELETE CASCADE,
  device_id UUID NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('INFO', 'WARN', 'CRITICAL')),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX tamper_events_family_recorded_idx ON tamper_events (family_id, recorded_at);
CREATE INDEX tamper_events_device_id_idx ON tamper_events (device_id);

CREATE TABLE recovery_keys (
  key_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(family_id) ON DELETE CASCADE,
  key_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  used_at TIMESTAMPTZ
);
CREATE INDEX recovery_keys_family_id_idx ON recovery_keys (family_id);

CREATE TABLE exception_requests (
  exception_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(family_id) ON DELETE CASCADE,
  child_id UUID NOT NULL REFERENCES children(child_id) ON DELETE CASCADE,
  device_id UUID REFERENCES devices(device_id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  requested_minutes INTEGER NOT NULL CHECK (requested_minutes > 0),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ
);
CREATE INDEX exception_requests_family_child_idx ON exception_requests (family_id, child_id);
`;
