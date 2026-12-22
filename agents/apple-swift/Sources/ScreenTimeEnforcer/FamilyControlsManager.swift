import Foundation
#if canImport(FamilyControls)
import FamilyControls
#endif

public enum ScreenTimeAuthState: String, Sendable {
    case notDetermined
    case approved
    case denied
    case unavailable
}

/// Manages Apple Family Controls authorization for supervised child devices.
public final class FamilyControlsManager: @unchecked Sendable {
    public init() {}

    public func currentAuthorizationState() -> ScreenTimeAuthState {
        #if canImport(FamilyControls)
        if #available(iOS 16.0, macOS 13.0, *) {
            switch AuthorizationCenter.shared.authorizationStatus {
            case .approved: return .approved
            case .denied: return .denied
            case .notDetermined: return .notDetermined
            @unknown default: return .notDetermined
            }
        }
        return .unavailable
        #else
        return .unavailable
        #endif
    }

    public func requestChildAuthorization() async throws -> ScreenTimeAuthState {
        #if canImport(FamilyControls)
        if #available(iOS 16.0, macOS 13.0, *) {
            try await AuthorizationCenter.shared.requestAuthorization(for: .child)
            return currentAuthorizationState()
        }
        return .unavailable
        #else
        return .unavailable
        #endif
    }
}
