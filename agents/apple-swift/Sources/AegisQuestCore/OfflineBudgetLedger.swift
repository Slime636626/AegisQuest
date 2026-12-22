import Foundation
#if canImport(Darwin)
import Darwin
#endif
#if canImport(CryptoKit)
import CryptoKit
#endif

public enum LimitingFactor: String, Codable, Sendable {
    case exempt = "EXEMPT"
    case globalPool = "GLOBAL_POOL"
    case categoryPool = "CATEGORY_POOL"
    case deviceCap = "DEVICE_CAP"
    case appCap = "APP_CAP"
}

public struct BudgetContext: Codable, Sendable {
    public let childId: String
    public let deviceId: String
    public let appId: String
    public let category: String
    public let consumesPool: Bool
    public let globalSharedPoolSec: Int
    public let globalSharedUsedSec: Int
    public let categorySharedPoolSec: Int
    public let categorySharedUsedSec: Int
    public let deviceDailyCapSec: Int
    public let deviceDailyUsedSec: Int
    public let appDailyCapSec: Int?
    public let appDailyUsedSec: Int

    public init(
        childId: String,
        deviceId: String,
        appId: String,
        category: String,
        consumesPool: Bool,
        globalSharedPoolSec: Int,
        globalSharedUsedSec: Int,
        categorySharedPoolSec: Int,
        categorySharedUsedSec: Int,
        deviceDailyCapSec: Int,
        deviceDailyUsedSec: Int,
        appDailyCapSec: Int?,
        appDailyUsedSec: Int
    ) {
        self.childId = childId
        self.deviceId = deviceId
        self.appId = appId
        self.category = category
        self.consumesPool = consumesPool
        self.globalSharedPoolSec = globalSharedPoolSec
        self.globalSharedUsedSec = globalSharedUsedSec
        self.categorySharedPoolSec = categorySharedPoolSec
        self.categorySharedUsedSec = categorySharedUsedSec
        self.deviceDailyCapSec = deviceDailyCapSec
        self.deviceDailyUsedSec = deviceDailyUsedSec
        self.appDailyCapSec = appDailyCapSec
        self.appDailyUsedSec = appDailyUsedSec
    }
}

public struct EffectiveRemainingResult: Sendable {
    public let exempt: Bool
    public let allowed: Bool
    public let effectiveRemainingSec: Int
    public let limitingFactor: LimitingFactor
}

public struct UsageDelta: Codable, Sendable, Equatable {
    public let seq: Int
    public let deltaSec: Int
    public let category: String
    public let appId: String
    public let consumesPool: Bool
    public let deviceId: String?

    public init(
        seq: Int,
        deltaSec: Int,
        category: String,
        appId: String,
        consumesPool: Bool,
        deviceId: String? = nil
    ) {
        self.seq = seq
        self.deltaSec = deltaSec
        self.category = category
        self.appId = appId
        self.consumesPool = consumesPool
        self.deviceId = deviceId
    }
}

public struct LocalUsageLedger: Codable, Sendable, Equatable {
    public var deviceId: String
    public var bootId: String
    public var lastMonotonicMs: UInt64
    public var consumedGlobalSec: Int
    public var consumedByCategorySec: [String: Int]
    public var consumedDeviceSec: Int
    public var consumedByAppSec: [String: Int]
    public var deltas: [UsageDelta]

    public init(
        deviceId: String,
        bootId: String,
        lastMonotonicMs: UInt64,
        consumedGlobalSec: Int = 0,
        consumedByCategorySec: [String: Int] = [:],
        consumedDeviceSec: Int = 0,
        consumedByAppSec: [String: Int] = [:],
        deltas: [UsageDelta] = []
    ) {
        self.deviceId = deviceId
        self.bootId = bootId
        self.lastMonotonicMs = lastMonotonicMs
        self.consumedGlobalSec = consumedGlobalSec
        self.consumedByCategorySec = consumedByCategorySec
        self.consumedDeviceSec = consumedDeviceSec
        self.consumedByAppSec = consumedByAppSec
        self.deltas = deltas
    }
}

public struct SealedUsageLedger: Codable, Sendable {
    public let ledger: LocalUsageLedger
    public let seal: String
}

public struct RestoredOfflineLedger: Sendable {
    public let ledger: LocalUsageLedger
    public let forceLock: Bool
}

public struct BudgetSnapshotPayload: Codable, Sendable {
    public let childId: String
    public let deviceId: String
    public let appId: String
    public let category: String
    public let consumesPool: Bool
    public let globalSharedPoolSec: Int
    public let globalSharedUsedSec: Int
    public let categorySharedPoolSec: Int
    public let categorySharedUsedSec: Int
    public let deviceDailyCapSec: Int
    public let deviceDailyUsedSec: Int
    public let appDailyCapSec: Int?
    public let appDailyUsedSec: Int
    public let issuedAtServerMs: Int64
}

public struct SignedBudgetSnapshot: Codable, Sendable {
    public let keyId: String
    public let payload: BudgetSnapshotPayload
    public let signatureB64Url: String
}

public struct ConsumptionOutcome: Sendable {
    public let ledger: LocalUsageLedger
    public let remainingSec: Int
    public let locked: Bool
    public let limitingFactor: LimitingFactor
}

/// Provides tamper-resistant monotonic elapsed time in milliseconds using `mach_continuous_time()`,
/// which continues ticking while the device sleeps and is immune to wall-clock changes.
public enum MonotonicClock {
    public static func nowMilliseconds() -> UInt64 {
        #if canImport(Darwin)
        var info = mach_timebase_info_data_t()
        mach_timebase_info(&info)
        let ticks = mach_continuous_time()
        guard info.denom != 0 else { return 0 }
        let nanos = (ticks / UInt64(info.denom)) * UInt64(info.numer)
            + ((ticks % UInt64(info.denom)) * UInt64(info.numer)) / UInt64(info.denom)
        return nanos / 1_000_000
        #else
        return UInt64(ProcessInfo.processInfo.systemUptime * 1000)
        #endif
    }
}

/// Manages full offline screen-time metering with a SHA-256 sealed local ledger
/// persisted atomically so reboots never reset consumed usage or cause false lockouts.
public final class OfflineBudgetLedger {
    private let storageURL: URL
    private let verifier: Es256Verifier

    public init(storageURL: URL, verifier: Es256Verifier = Es256Verifier()) {
        self.storageURL = storageURL
        self.verifier = verifier
    }

    public static func computeEffectiveRemaining(context: BudgetContext) -> EffectiveRemainingResult {
        if !context.consumesPool {
            return EffectiveRemainingResult(
                exempt: true,
                allowed: true,
                effectiveRemainingSec: Int.max,
                limitingFactor: .exempt
            )
        }

        var candidates: [(LimitingFactor, Int)] = [
            (.globalPool, max(0, context.globalSharedPoolSec - context.globalSharedUsedSec)),
            (.categoryPool, max(0, context.categorySharedPoolSec - context.categorySharedUsedSec)),
            (.deviceCap, max(0, context.deviceDailyCapSec - context.deviceDailyUsedSec)),
        ]

        if let appCap = context.appDailyCapSec {
            candidates.append((.appCap, max(0, appCap - context.appDailyUsedSec)))
        }

        let best = candidates.min(by: { $0.1 < $1.1 }) ?? (.globalPool, 0)
        return EffectiveRemainingResult(
            exempt: false,
            allowed: best.1 > 0,
            effectiveRemainingSec: best.1,
            limitingFactor: best.0
        )
    }

    /// Consumes offline elapsed time calculated from `mach_continuous_time()` ticks.
    public func consumeFromMonotonicTick(
        snapshot: SignedBudgetSnapshot,
        ledger: inout LocalUsageLedger,
        currentMonotonicMs: UInt64 = MonotonicClock.nowMilliseconds(),
        category: String,
        appId: String,
        consumesPool: Bool
    ) -> ConsumptionOutcome {
        let elapsedMs = currentMonotonicMs >= ledger.lastMonotonicMs
            ? currentMonotonicMs - ledger.lastMonotonicMs
            : 0
        let deltaSec = Int(elapsedMs / 1000)
        ledger.lastMonotonicMs = max(ledger.lastMonotonicMs, currentMonotonicMs)

        return consume(
            snapshot: snapshot,
            ledger: &ledger,
            deltaSec: deltaSec,
            category: category,
            appId: appId,
            consumesPool: consumesPool
        )
    }

    public func consume(
        snapshot: SignedBudgetSnapshot,
        ledger: inout LocalUsageLedger,
        deltaSec: Int,
        category: String,
        appId: String,
        consumesPool: Bool
    ) -> ConsumptionOutcome {
        let safeDelta = max(0, deltaSec)
        if consumesPool {
            ledger.consumedGlobalSec += safeDelta
            ledger.consumedByCategorySec[category, default: 0] += safeDelta
            ledger.consumedDeviceSec += safeDelta
        }
        ledger.consumedByAppSec[appId, default: 0] += safeDelta

        if safeDelta > 0 {
            ledger.deltas.append(
                UsageDelta(
                    seq: ledger.deltas.count + 1,
                    deltaSec: safeDelta,
                    category: category,
                    appId: appId,
                    consumesPool: consumesPool,
                    deviceId: ledger.deviceId
                )
            )
        }

        let p = snapshot.payload
        let effective = Self.computeEffectiveRemaining(
            context: BudgetContext(
                childId: p.childId,
                deviceId: p.deviceId,
                appId: appId,
                category: category,
                consumesPool: consumesPool,
                globalSharedPoolSec: p.globalSharedPoolSec,
                globalSharedUsedSec: p.globalSharedUsedSec + ledger.consumedGlobalSec,
                categorySharedPoolSec: p.categorySharedPoolSec,
                categorySharedUsedSec: p.categorySharedUsedSec + (ledger.consumedByCategorySec[category] ?? 0),
                deviceDailyCapSec: p.deviceDailyCapSec,
                deviceDailyUsedSec: p.deviceDailyUsedSec + ledger.consumedDeviceSec,
                appDailyCapSec: p.appDailyCapSec,
                appDailyUsedSec: p.appDailyUsedSec + (ledger.consumedByAppSec[appId] ?? 0)
            )
        )

        return ConsumptionOutcome(
            ledger: ledger,
            remainingSec: effective.effectiveRemainingSec,
            locked: !effective.allowed,
            limitingFactor: effective.limitingFactor
        )
    }

    public func verifySnapshot(_ snapshot: SignedBudgetSnapshot, publicKeyPem: String) -> Bool {
        verifier.verifyCanonicalEncodable(
            snapshot.payload,
            signatureBase64Url: snapshot.signatureB64Url,
            publicKeyPem: publicKeyPem
        )
    }

    /// Computes SHA-256 hex seal over canonicalized JSON ledger contents.
    public func seal(_ ledger: LocalUsageLedger) throws -> SealedUsageLedger {
        let canonical = try CanonicalJSON.serializeEncodable(ledger)
        let digestHex = Self.sha256Hex(Data(canonical.utf8))
        return SealedUsageLedger(ledger: ledger, seal: digestHex)
    }

    /// Persists the sealed ledger atomically to disk so it survives device reboots.
    public func persistSealed(_ ledger: LocalUsageLedger) throws -> SealedUsageLedger {
        let sealed = try seal(ledger)
        let data = try JSONEncoder().encode(sealed)
        let directory = storageURL.deletingLastPathComponent()
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        try data.write(to: storageURL, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        return sealed
    }

    /// Restores a sealed ledger across reboot without resetting consumed time or causing a false lockout.
    public func restoreAcrossReboot(
        newBootId: String,
        newMonotonicMs: UInt64 = MonotonicClock.nowMilliseconds()
    ) throws -> RestoredOfflineLedger {
        let data = try Data(contentsOf: storageURL)
        let sealed = try JSONDecoder().decode(SealedUsageLedger.self, from: data)
        let expected = try seal(sealed.ledger).seal
        guard expected == sealed.seal else {
            throw LedgerError.sealMismatch
        }
        var restored = sealed.ledger
        restored.bootId = newBootId
        restored.lastMonotonicMs = newMonotonicMs
        return RestoredOfflineLedger(ledger: restored, forceLock: false)
    }

    private static func sha256Hex(_ data: Data) -> String {
        #if canImport(CryptoKit)
        let digest = SHA256.hash(data: data)
        return digest.map { String(format: "%02x", $0) }.joined()
        #else
        _ = data
        return ""
        #endif
    }

    public enum LedgerError: Error {
        case sealMismatch
    }
}
