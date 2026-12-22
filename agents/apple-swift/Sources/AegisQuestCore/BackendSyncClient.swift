import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

public struct BackendSyncConfig: Codable, Sendable {
    public let baseURL: URL
    public var deviceId: String
    public var deviceToken: String?
    public var serverPublicKeyPem: String?

    public init(
        baseURL: URL,
        deviceId: String,
        deviceToken: String? = nil,
        serverPublicKeyPem: String? = nil
    ) {
        self.baseURL = baseURL
        self.deviceId = deviceId
        self.deviceToken = deviceToken
        self.serverPublicKeyPem = serverPublicKeyPem
    }
}

public struct DeviceEnrollRequest: Codable, Sendable {
    public let code: String
    public let deviceId: String
    public let platform: String
    public let deviceName: String

    public init(code: String, deviceId: String, platform: String = "ios", deviceName: String) {
        self.code = code
        self.deviceId = deviceId
        self.platform = platform
        self.deviceName = deviceName
    }
}

public struct DeviceEnrollResponse: Codable, Sendable {
    public let deviceId: String
    public let deviceToken: String
    public let serverPublicKeyPem: String
    public let signedPolicy: SignedBudgetSnapshot?
}

public struct DeviceSyncRequest: Codable, Sendable {
    public let deviceId: String
    public let deltas: [UsageDelta]
    public let tamperEvents: [String]
    public let location: LocationSample?

    public init(
        deviceId: String,
        deltas: [UsageDelta] = [],
        tamperEvents: [String] = [],
        location: LocationSample? = nil
    ) {
        self.deviceId = deviceId
        self.deltas = deltas
        self.tamperEvents = tamperEvents
        self.location = location
    }
}

public struct DeviceSyncResponse: Codable, Sendable {
    public let acceptedSeq: Int
    public let signedPolicy: SignedBudgetSnapshot
    public let alerts: [String]
}

public enum BackendSyncError: Error, Sendable, Equatable {
    case invalidURL
    case missingDeviceToken
    case missingServerPublicKey
    case httpStatus(Int, String)
    case invalidSignature
    case decodingFailed(String)
}

/// Live `URLSession` client for enrolling Apple devices, fetching ES256-signed
/// policy/budget snapshots, syncing offline `LocalUsageLedger` deltas & tamper
/// events, and verifying Break-Glass `deviceId||nonce||UNENROLL` challenges.
public final class BackendSyncClient: Sendable {
    private let session: URLSession
    private let verifier: Es256Verifier
    private let encoder: JSONEncoder
    private let decoder: JSONDecoder

    public init(
        session: URLSession = .shared,
        verifier: Es256Verifier = Es256Verifier()
    ) {
        self.session = session
        self.verifier = verifier

        let enc = JSONEncoder()
        enc.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        self.encoder = enc
        self.decoder = JSONDecoder()
    }

    /// Exchanges a 10-minute parent enrollment code for a `deviceToken`,
    /// ES256 server public key, and optional initial signed snapshot.
    public func enroll(
        baseURL: URL,
        request: DeviceEnrollRequest
    ) async throws -> DeviceEnrollResponse {
        let url = baseURL.appendingPathComponent("api/devices/enroll")
        var urlRequest = URLRequest(url: url)
        urlRequest.httpMethod = "POST"
        urlRequest.setValue("application/json", forHTTPHeaderField: "Content-Type")
        urlRequest.httpBody = try encoder.encode(request)

        let (data, http) = try await perform(urlRequest)
        guard (200...299).contains(http.statusCode) else {
            throw BackendSyncError.httpStatus(http.statusCode, String(decoding: data, as: UTF8.self))
        }

        let response: DeviceEnrollResponse
        do {
            response = try decoder.decode(DeviceEnrollResponse.self, from: data)
        } catch {
            throw BackendSyncError.decodingFailed(error.localizedDescription)
        }

        if let signedPolicy = response.signedPolicy {
            guard verifySnapshot(signedPolicy, publicKeyPem: response.serverPublicKeyPem) else {
                throw BackendSyncError.invalidSignature
            }
        }
        return response
    }

    /// Fetches the latest ES256-signed policy snapshot for the enrolled device
    /// and verifies its signature before returning it to enforcement modules.
    public func fetchSignedPolicy(config: BackendSyncConfig) async throws -> SignedBudgetSnapshot {
        guard let token = config.deviceToken, !token.isEmpty else {
            throw BackendSyncError.missingDeviceToken
        }
        guard let publicKeyPem = config.serverPublicKeyPem, !publicKeyPem.isEmpty else {
            throw BackendSyncError.missingServerPublicKey
        }

        let url = config.baseURL
            .appendingPathComponent("api/devices")
            .appendingPathComponent(config.deviceId)
            .appendingPathComponent("policy")

        var urlRequest = URLRequest(url: url)
        urlRequest.httpMethod = "GET"
        urlRequest.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")

        let (data, http) = try await perform(urlRequest)
        guard (200...299).contains(http.statusCode) else {
            throw BackendSyncError.httpStatus(http.statusCode, String(decoding: data, as: UTF8.self))
        }

        let snapshot: SignedBudgetSnapshot
        do {
            snapshot = try decoder.decode(SignedBudgetSnapshot.self, from: data)
        } catch {
            throw BackendSyncError.decodingFailed(error.localizedDescription)
        }

        guard verifySnapshot(snapshot, publicKeyPem: publicKeyPem) else {
            throw BackendSyncError.invalidSignature
        }
        return snapshot
    }

    /// Uploads offline usage deltas, tamper events, and optional GPS sample,
    /// returning the reconciled ES256-signed snapshot and backend alerts.
    public func syncOfflineLedger(
        config: BackendSyncConfig,
        ledger: LocalUsageLedger,
        tamperEvents: [String] = [],
        location: LocationSample? = nil
    ) async throws -> DeviceSyncResponse {
        guard let token = config.deviceToken, !token.isEmpty else {
            throw BackendSyncError.missingDeviceToken
        }
        guard let publicKeyPem = config.serverPublicKeyPem, !publicKeyPem.isEmpty else {
            throw BackendSyncError.missingServerPublicKey
        }

        let url = config.baseURL
            .appendingPathComponent("api/devices")
            .appendingPathComponent(config.deviceId)
            .appendingPathComponent("sync")

        var urlRequest = URLRequest(url: url)
        urlRequest.httpMethod = "POST"
        urlRequest.setValue("application/json", forHTTPHeaderField: "Content-Type")
        urlRequest.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")

        let payload = DeviceSyncRequest(
            deviceId: config.deviceId,
            deltas: ledger.deltas,
            tamperEvents: tamperEvents,
            location: location
        )
        urlRequest.httpBody = try encoder.encode(payload)

        let (data, http) = try await perform(urlRequest)
        guard (200...299).contains(http.statusCode) else {
            throw BackendSyncError.httpStatus(http.statusCode, String(decoding: data, as: UTF8.self))
        }

        let response: DeviceSyncResponse
        do {
            response = try decoder.decode(DeviceSyncResponse.self, from: data)
        } catch {
            throw BackendSyncError.decodingFailed(error.localizedDescription)
        }

        guard verifySnapshot(response.signedPolicy, publicKeyPem: publicKeyPem) else {
            throw BackendSyncError.invalidSignature
        }
        return response
    }

    /// Verifies a signed budget/policy snapshot payload with the server P-256 key.
    public func verifySnapshot(_ snapshot: SignedBudgetSnapshot, publicKeyPem: String) -> Bool {
        verifier.verifyCanonicalEncodable(
            snapshot.payload,
            signatureBase64Url: snapshot.signatureB64Url,
            publicKeyPem: publicKeyPem
        )
    }

    /// Validates a parent-signed Break-Glass unenroll challenge using `deviceId||nonce||UNENROLL`.
    public func verifyBreakGlass(
        challenge: BreakGlassChallenge,
        signatureBase64Url: String,
        config: BackendSyncConfig,
        breakGlass: ChallengeResponseBreakGlass = ChallengeResponseBreakGlass(),
        nowMs: Int64 = Int64(Date().timeIntervalSince1970 * 1000)
    ) -> BreakGlassResult {
        guard let publicKeyPem = config.serverPublicKeyPem, !publicKeyPem.isEmpty else {
            return .invalidSignature
        }
        return breakGlass.verify(
            challenge: challenge,
            signatureBase64Url: signatureBase64Url,
            trustedPublicKeyPem: publicKeyPem,
            nowMs: nowMs
        )
    }

    private func perform(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else {
            throw BackendSyncError.invalidURL
        }
        return (data, http)
    }
}
