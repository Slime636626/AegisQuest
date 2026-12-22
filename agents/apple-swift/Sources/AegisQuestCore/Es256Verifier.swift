import Foundation
#if canImport(CryptoKit)
import CryptoKit
#endif

/// Canonical JSON serialization with recursively sorted object keys
/// matching `@aegisquest/shared-core`'s `canonicalizeJson`.
public enum CanonicalJSON {
    public static func serialize(_ value: Any?) -> String {
        guard let value else { return "null" }

        if let bool = value as? Bool {
            return bool ? "true" : "false"
        }
        if let number = value as? NSNumber {
            if CFGetTypeID(number) == CFBooleanGetTypeID() {
                return number.boolValue ? "true" : "false"
            }
            return "\(number)"
        }
        if let string = value as? String {
            if let data = try? JSONEncoder().encode(string),
               let encoded = String(data: data, encoding: .utf8) {
                return encoded
            }
            return "\"\(string)\""
        }
        if let array = value as? [Any?] {
            let items = array.map { serialize($0) }.joined(separator: ",")
            return "[\(items)]"
        }
        if let dict = value as? [String: Any?] {
            let entries = dict.keys.sorted().compactMap { key -> String? in
                guard let raw = dict[key], !(raw is NSNull), raw != nil else {
                    if let raw = dict[key], raw is NSNull {
                        return "\(serialize(key)):null"
                    }
                    return nil
                }
                return "\(serialize(key)):\(serialize(raw))"
            }
            return "{\(entries.joined(separator: ","))}"
        }
        if let dict = value as? [String: Any] {
            let entries = dict.keys.sorted().map { key in
                "\(serialize(key)):\(serialize(dict[key]))"
            }
            return "{\(entries.joined(separator: ","))}"
        }
        return "null"
    }

    public static func serializeEncodable<T: Encodable>(_ value: T) throws -> String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        let data = try encoder.encode(value)
        return String(decoding: data, as: UTF8.self)
    }
}

/// ES256 (ECDSA P-256 / SHA-256) signature verifier backed by Apple CryptoKit.
public final class Es256Verifier: Sendable {
    public init() {}

    /// Verifies a base64url-encoded ES256 signature over raw UTF-8 message data.
    public func verify(message: Data, signatureBase64Url: String, publicKeyPem: String) -> Bool {
        guard let sigData = Data(base64UrlEncoded: signatureBase64Url) else {
            return false
        }
        #if canImport(CryptoKit)
        do {
            let publicKey = try P256.Signing.PublicKey(pemRepresentation: publicKeyPem)
            if let derSig = try? P256.Signing.ECDSASignature(derRepresentation: sigData) {
                return publicKey.isValidSignature(derSig, for: message)
            }
            if let rawSig = try? P256.Signing.ECDSASignature(rawRepresentation: sigData) {
                return publicKey.isValidSignature(rawSig, for: message)
            }
            return false
        } catch {
            return false
        }
        #else
        _ = message
        _ = publicKeyPem
        return false
        #endif
    }

    /// Verifies a base64url-encoded ES256 signature over a canonicalized JSON dictionary.
    public func verifyCanonicalJSON(
        payload: [String: Any],
        signatureBase64Url: String,
        publicKeyPem: String
    ) -> Bool {
        let canonical = CanonicalJSON.serialize(payload)
        return verify(message: Data(canonical.utf8), signatureBase64Url: signatureBase64Url, publicKeyPem: publicKeyPem)
    }

    /// Verifies a base64url-encoded ES256 signature over a canonicalized Encodable value.
    public func verifyCanonicalEncodable<T: Encodable>(
        _ payload: T,
        signatureBase64Url: String,
        publicKeyPem: String
    ) -> Bool {
        guard let canonical = try? CanonicalJSON.serializeEncodable(payload) else {
            return false
        }
        return verify(message: Data(canonical.utf8), signatureBase64Url: signatureBase64Url, publicKeyPem: publicKeyPem)
    }
}

public extension Data {
    /// Decodes an RFC 4648 base64url string (with or without padding).
    init?(base64UrlEncoded input: String) {
        var base64 = input
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: "-", with: "+")
            .replacingOccurrences(of: "_", with: "/")

        let remainder = base64.count % 4
        if remainder > 0 {
            base64 += String(repeating: "=", count: 4 - remainder)
        }
        self.init(base64Encoded: base64)
    }

    /// Encodes data as an unpadded RFC 4648 base64url string.
    func base64UrlEncodedString() -> String {
        base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }
}
