import Foundation

public struct BreakGlassChallenge: Codable, Sendable {
    public let deviceId: String
    public let nonce: String
    public let expiresAtMs: Int64

    public init(deviceId: String, nonce: String, expiresAtMs: Int64) {
        self.deviceId = deviceId
        self.nonce = nonce
        self.expiresAtMs = expiresAtMs
    }
}

public enum BreakGlassResult: Sendable, Equatable {
    case authorized
    case expired
    case replayedNonce
    case invalidSignature
}

/// Implements Challenge-Response Break-Glass Unenroll verification using the canonical
/// message format `deviceId||nonce||UNENROLL` signed with an ES256 server or offline
/// family recovery key.
public final class ChallengeResponseBreakGlass {
    private let verifier: Es256Verifier
    private var consumedNonces: Set<String> = []

    public init(verifier: Es256Verifier = Es256Verifier()) {
        self.verifier = verifier
    }

    public static func buildMessage(deviceId: String, nonce: String) -> String {
        "\(deviceId)||\(nonce)||UNENROLL"
    }

    public func verify(
        challenge: BreakGlassChallenge,
        signatureBase64Url: String,
        trustedPublicKeyPem: String,
        nowMs: Int64 = Int64(Date().timeIntervalSince1970 * 1000)
    ) -> BreakGlassResult {
        guard nowMs <= challenge.expiresAtMs else {
            return .expired
        }
        guard !consumedNonces.contains(challenge.nonce) else {
            return .replayedNonce
        }

        let message = Self.buildMessage(deviceId: challenge.deviceId, nonce: challenge.nonce)
        guard verifier.verify(
            message: Data(message.utf8),
            signatureBase64Url: signatureBase64Url,
            publicKeyPem: trustedPublicKeyPem
        ) else {
            return .invalidSignature
        }

        consumedNonces.insert(challenge.nonce)
        return .authorized
    }
}
