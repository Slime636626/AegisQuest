export type OverrideType = 'BONUS_MINUTES' | 'BEDTIME_EXTENSION' | 'PARENT_OVERRIDE';

export interface GeofenceZone {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  hysteresisMeters: number;
}

export interface LocationSample {
  lat: number;
  lng: number;
  accuracyMeters: number;
  isMock: boolean;
}

export interface GateEvalContext {
  nowMs: number;
  dayOfWeek: number; // 0 = Sunday .. 6 = Saturday
  zones: GeofenceZone[];
  location: LocationSample | null;
  completedQuestIds: string[];
  eduMinutesToday: number;
  activeOverrides: OverrideType[];
  previousZoneInside?: Record<string, boolean>;
}

export type GateNode =
  | { type: 'AND'; children: GateNode[] }
  | { type: 'OR'; children: GateNode[] }
  | { type: 'NOT'; child: GateNode }
  | {
      type: 'TIME_WINDOW';
      daysOfWeek: number[];
      startHHMM: string;
      endHHMM: string;
      mode: 'ALLOW_INSIDE' | 'BLOCK_INSIDE';
      hardGate?: boolean;
    }
  | {
      type: 'GEOFENCE_ZONE';
      zoneId: string;
      operator: 'INSIDE' | 'OUTSIDE';
      hardGate?: boolean;
    }
  | {
      type: 'QUEST_COMPLETED';
      questId: string;
      hardGate?: boolean;
    }
  | {
      type: 'EDU_MINUTES_MET';
      minutesRequired: number;
      hardGate?: boolean;
    };

export interface GateEvalResult {
  allowed: boolean;
  blockedByHardGate: boolean;
  reasons: string[];
  tamperEvents: string[];
}

const EARTH_RADIUS_METERS = 6_371_000;

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

export function isInsideGeofence(
  location: LocationSample,
  zone: GeofenceZone,
  wasInside = false,
): boolean {
  const distance = haversineDistanceMeters(location.lat, location.lng, zone.lat, zone.lng);
  const threshold = wasInside
    ? zone.radiusMeters + zone.hysteresisMeters
    : Math.max(0, zone.radiusMeters - zone.hysteresisMeters);
  return distance <= threshold;
}

function parseHHMM(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number.parseInt(n, 10));
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

function isInTimeWindow(nowMs: number, startHHMM: string, endHHMM: string): boolean {
  const date = new Date(nowMs);
  const currentMin = date.getUTCHours() * 60 + date.getUTCMinutes();
  const startMin = parseHHMM(startHHMM);
  const endMin = parseHHMM(endHHMM);

  if (startMin === endMin) return true;
  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  // Overnight window (e.g., 21:00 -> 07:00)
  return currentMin >= startMin || currentMin < endMin;
}

function canBypassHardGate(overrides: OverrideType[], gateType: GateNode['type']): boolean {
  if (overrides.includes('PARENT_OVERRIDE')) return true;
  if (gateType === 'TIME_WINDOW' && overrides.includes('BEDTIME_EXTENSION')) return true;
  // BONUS_MINUTES NEVER bypasses hard gates (bedtime, school, quest gates)
  return false;
}

export function evaluateGateTree(node: GateNode, ctx: GateEvalContext): GateEvalResult {
  const tamperSet = new Set<string>();
  const reasons: string[] = [];

  if (ctx.location?.isMock) {
    tamperSet.add('MOCK_LOCATION_TAMPER');
  }

  const evalNode = (n: GateNode): { allowed: boolean; hardBlocked: boolean } => {
    switch (n.type) {
      case 'AND': {
        let allAllowed = true;
        let hardBlocked = false;
        for (const child of n.children) {
          const r = evalNode(child);
          if (!r.allowed) allAllowed = false;
          if (r.hardBlocked) hardBlocked = true;
        }
        return { allowed: allAllowed, hardBlocked };
      }

      case 'OR': {
        let anyAllowed = false;
        let anyHardBlocked = false;
        for (const child of n.children) {
          const r = evalNode(child);
          if (r.allowed) anyAllowed = true;
          if (r.hardBlocked) anyHardBlocked = true;
        }
        if (anyAllowed) return { allowed: true, hardBlocked: false };
        return { allowed: false, hardBlocked: anyHardBlocked };
      }

      case 'NOT': {
        const r = evalNode(n.child);
        return { allowed: !r.allowed, hardBlocked: false };
      }

      case 'TIME_WINDOW': {
        const activeDay = n.daysOfWeek.includes(ctx.dayOfWeek);
        const inside = activeDay && isInTimeWindow(ctx.nowMs, n.startHHMM, n.endHHMM);
        const allowedRaw = n.mode === 'ALLOW_INSIDE' ? inside : !inside;
        if (allowedRaw) return { allowed: true, hardBlocked: false };

        if (n.hardGate && canBypassHardGate(ctx.activeOverrides, n.type)) {
          return { allowed: true, hardBlocked: false };
        }
        reasons.push(`TIME_WINDOW_${n.startHHMM}_${n.endHHMM}`);
        return { allowed: false, hardBlocked: Boolean(n.hardGate) };
      }

      case 'GEOFENCE_ZONE': {
        const zone = ctx.zones.find((z) => z.id === n.zoneId);
        if (!zone || !ctx.location) {
          return { allowed: true, hardBlocked: false };
        }
        if (ctx.location.isMock) {
          tamperSet.add('MOCK_LOCATION_TAMPER');
          reasons.push('MOCK_LOCATION_TAMPER');
          return { allowed: false, hardBlocked: Boolean(n.hardGate) };
        }
        const wasInside = ctx.previousZoneInside?.[zone.id] ?? false;
        const inside = isInsideGeofence(ctx.location, zone, wasInside);
        const blocked = n.operator === 'INSIDE' ? inside : !inside;
        if (!blocked) return { allowed: true, hardBlocked: false };

        if (n.hardGate && canBypassHardGate(ctx.activeOverrides, n.type)) {
          return { allowed: true, hardBlocked: false };
        }
        reasons.push(`GEOFENCE_${n.operator}_${zone.id}`);
        return { allowed: false, hardBlocked: Boolean(n.hardGate) };
      }

      case 'QUEST_COMPLETED': {
        const done = ctx.completedQuestIds.includes(n.questId);
        if (done) return { allowed: true, hardBlocked: false };
        if (n.hardGate && canBypassHardGate(ctx.activeOverrides, n.type)) {
          return { allowed: true, hardBlocked: false };
        }
        reasons.push(`QUEST_REQUIRED_${n.questId}`);
        return { allowed: false, hardBlocked: Boolean(n.hardGate) };
      }

      case 'EDU_MINUTES_MET': {
        const met = ctx.eduMinutesToday >= n.minutesRequired;
        if (met) return { allowed: true, hardBlocked: false };
        if (n.hardGate && canBypassHardGate(ctx.activeOverrides, n.type)) {
          return { allowed: true, hardBlocked: false };
        }
        reasons.push(`EDU_MINUTES_REQUIRED_${n.minutesRequired}`);
        return { allowed: false, hardBlocked: Boolean(n.hardGate) };
      }
    }
  };

  const result = evalNode(node);
  return {
    allowed: result.allowed,
    blockedByHardGate: result.hardBlocked,
    reasons,
    tamperEvents: [...tamperSet],
  };
}
