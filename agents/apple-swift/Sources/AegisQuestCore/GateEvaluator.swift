import Foundation

public enum OverrideType: String, Codable, Sendable {
    case bonusMinutes = "BONUS_MINUTES"
    case bedtimeExtension = "BEDTIME_EXTENSION"
    case parentOverride = "PARENT_OVERRIDE"
}

public struct GeofenceZone: Codable, Sendable {
    public let id: String
    public let name: String
    public let lat: Double
    public let lng: Double
    public let radiusMeters: Double
    public let hysteresisMeters: Double

    public init(id: String, name: String, lat: Double, lng: Double, radiusMeters: Double, hysteresisMeters: Double) {
        self.id = id
        self.name = name
        self.lat = lat
        self.lng = lng
        self.radiusMeters = radiusMeters
        self.hysteresisMeters = hysteresisMeters
    }
}

public struct LocationSample: Codable, Sendable {
    public let lat: Double
    public let lng: Double
    public let accuracyMeters: Double
    public let isMock: Bool

    public init(lat: Double, lng: Double, accuracyMeters: Double, isMock: Bool) {
        self.lat = lat
        self.lng = lng
        self.accuracyMeters = accuracyMeters
        self.isMock = isMock
    }
}

public struct GateEvalContext: Sendable {
    public let nowMs: Int64
    public let dayOfWeek: Int // 0 = Sunday .. 6 = Saturday
    public let zones: [GeofenceZone]
    public let location: LocationSample?
    public let completedQuestIds: Set<String>
    public let eduMinutesToday: Int
    public let activeOverrides: Set<OverrideType>
    public let previousZoneInside: [String: Bool]

    public init(
        nowMs: Int64,
        dayOfWeek: Int,
        zones: [GeofenceZone] = [],
        location: LocationSample? = nil,
        completedQuestIds: Set<String> = [],
        eduMinutesToday: Int = 0,
        activeOverrides: Set<OverrideType> = [],
        previousZoneInside: [String: Bool] = [:]
    ) {
        self.nowMs = nowMs
        self.dayOfWeek = dayOfWeek
        self.zones = zones
        self.location = location
        self.completedQuestIds = completedQuestIds
        self.eduMinutesToday = eduMinutesToday
        self.activeOverrides = activeOverrides
        self.previousZoneInside = previousZoneInside
    }
}

public enum TimeWindowMode: String, Codable, Sendable {
    case allowInside = "ALLOW_INSIDE"
    case blockInside = "BLOCK_INSIDE"
}

public enum GeofenceOperator: String, Codable, Sendable {
    case inside = "INSIDE"
    case outside = "OUTSIDE"
}

public indirect enum GateNode: Sendable {
    case and([GateNode])
    case or([GateNode])
    case not(GateNode)
    case timeWindow(daysOfWeek: Set<Int>, startHHMM: String, endHHMM: String, mode: TimeWindowMode, hardGate: Bool = false)
    case geofenceZone(zoneId: String, op: GeofenceOperator, hardGate: Bool = false)
    case questCompleted(questId: String, hardGate: Bool = false)
    case eduMinutesMet(minutesRequired: Int, hardGate: Bool = false)
}

public struct GateEvalResult: Sendable {
    public let allowed: Bool
    public let blockedByHardGate: Bool
    public let reasons: [String]
    public let tamperEvents: [String]
}

/// Evaluates AegisQuest policy Gate AST trees with hard-gate override precedence
/// and mock-location anti-tamper detection.
public enum GateEvaluator {
    private static let earthRadiusMeters = 6_371_000.0

    public static func haversineDistanceMeters(lat1: Double, lng1: Double, lat2: Double, lng2: Double) -> Double {
        let toRad = Double.pi / 180.0
        let dLat = (lat2 - lat1) * toRad
        let dLng = (lng2 - lng1) * toRad
        let a = sin(dLat / 2) * sin(dLat / 2)
            + cos(lat1 * toRad) * cos(lat2 * toRad) * sin(dLng / 2) * sin(dLng / 2)
        let c = 2 * atan2(sqrt(a), sqrt(1 - a))
        return earthRadiusMeters * c
    }

    public static func isInsideGeofence(location: LocationSample, zone: GeofenceZone, wasInside: Bool = false) -> Bool {
        let distance = haversineDistanceMeters(lat1: location.lat, lng1: location.lng, lat2: zone.lat, lng2: zone.lng)
        let threshold = wasInside
            ? zone.radiusMeters + zone.hysteresisMeters
            : max(0, zone.radiusMeters - zone.hysteresisMeters)
        return distance <= threshold
    }

    public static func evaluate(node: GateNode, context: GateEvalContext) -> GateEvalResult {
        var tamperSet = Set<String>()
        var reasons: [String] = []

        if context.location?.isMock == true {
            tamperSet.insert("MOCK_LOCATION_TAMPER")
        }

        func evalNode(_ n: GateNode) -> (allowed: Bool, hardBlocked: Bool) {
            switch n {
            case .and(let children):
                var allAllowed = true
                var hardBlocked = false
                for child in children {
                    let r = evalNode(child)
                    if !r.allowed { allAllowed = false }
                    if r.hardBlocked { hardBlocked = true }
                }
                return (allAllowed, hardBlocked)

            case .or(let children):
                var anyAllowed = false
                var anyHardBlocked = false
                for child in children {
                    let r = evalNode(child)
                    if r.allowed { anyAllowed = true }
                    if r.hardBlocked { anyHardBlocked = true }
                }
                if anyAllowed { return (true, false) }
                return (false, anyHardBlocked)

            case .not(let child):
                let r = evalNode(child)
                return (!r.allowed, false)

            case .timeWindow(let daysOfWeek, let startHHMM, let endHHMM, let mode, let hardGate):
                let activeDay = daysOfWeek.contains(context.dayOfWeek)
                let inside = activeDay && isInTimeWindow(nowMs: context.nowMs, startHHMM: startHHMM, endHHMM: endHHMM)
                let allowedRaw = (mode == .allowInside) ? inside : !inside
                if allowedRaw { return (true, false) }
                if hardGate && canBypassHardGate(overrides: context.activeOverrides, isTimeWindow: true) {
                    return (true, false)
                }
                reasons.append("TIME_WINDOW_\(startHHMM)_\(endHHMM)")
                return (false, hardGate)

            case .geofenceZone(let zoneId, let op, let hardGate):
                guard let zone = context.zones.first(where: { $0.id == zoneId }),
                      let location = context.location else {
                    return (true, false)
                }
                if location.isMock {
                    tamperSet.insert("MOCK_LOCATION_TAMPER")
                    reasons.append("MOCK_LOCATION_TAMPER")
                    return (false, hardGate)
                }
                let wasInside = context.previousZoneInside[zone.id] ?? false
                let inside = isInsideGeofence(location: location, zone: zone, wasInside: wasInside)
                let blocked = (op == .inside) ? inside : !inside
                if !blocked { return (true, false) }
                if hardGate && canBypassHardGate(overrides: context.activeOverrides, isTimeWindow: false) {
                    return (true, false)
                }
                reasons.append("GEOFENCE_\(op.rawValue)_\(zone.id)")
                return (false, hardGate)

            case .questCompleted(let questId, let hardGate):
                if context.completedQuestIds.contains(questId) {
                    return (true, false)
                }
                if hardGate && canBypassHardGate(overrides: context.activeOverrides, isTimeWindow: false) {
                    return (true, false)
                }
                reasons.append("QUEST_REQUIRED_\(questId)")
                return (false, hardGate)

            case .eduMinutesMet(let minutesRequired, let hardGate):
                if context.eduMinutesToday >= minutesRequired {
                    return (true, false)
                }
                if hardGate && canBypassHardGate(overrides: context.activeOverrides, isTimeWindow: false) {
                    return (true, false)
                }
                reasons.append("EDU_MINUTES_REQUIRED_\(minutesRequired)")
                return (false, hardGate)
            }
        }

        let result = evalNode(node)
        return GateEvalResult(
            allowed: result.allowed,
            blockedByHardGate: result.hardBlocked,
            reasons: reasons,
            tamperEvents: Array(tamperSet).sorted()
        )
    }

    private static func canBypassHardGate(overrides: Set<OverrideType>, isTimeWindow: Bool) -> Bool {
        if overrides.contains(.parentOverride) { return true }
        if isTimeWindow && overrides.contains(.bedtimeExtension) { return true }
        // BONUS_MINUTES NEVER bypasses hard gates (bedtime, school, quest gates)
        return false
    }

    private static func parseHHMM(_ hhmm: String) -> Int {
        let parts = hhmm.split(separator: ":").compactMap { Int($0) }
        let hours = parts.count > 0 ? parts[0] : 0
        let minutes = parts.count > 1 ? parts[1] : 0
        return hours * 60 + minutes
    }

    private static func isInTimeWindow(nowMs: Int64, startHHMM: String, endHHMM: String) -> Bool {
        let date = Date(timeIntervalSince1970: Double(nowMs) / 1000.0)
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0)!
        let comps = calendar.dateComponents([.hour, .minute], from: date)
        let currentMin = (comps.hour ?? 0) * 60 + (comps.minute ?? 0)
        let startMin = parseHHMM(startHHMM)
        let endMin = parseHHMM(endHHMM)

        if startMin == endMin { return true }
        if startMin < endMin {
            return currentMin >= startMin && currentMin < endMin
        }
        // Overnight window (e.g., 21:00 -> 07:00)
        return currentMin >= startMin || currentMin < endMin
    }
}
