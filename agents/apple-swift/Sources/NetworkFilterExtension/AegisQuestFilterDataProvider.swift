import Foundation
import AegisQuestCore
#if canImport(NetworkExtension)
import NetworkExtension
#endif

#if canImport(NetworkExtension)
/// Supervised `NEFilterDataProvider` inspecting plaintext TLS SNI / destination hostnames
/// against `DnsSniMatcher` and blocking QUIC (`UDP/443`) to prevent ECH/QUIC bypass.
open class AegisQuestFilterDataProvider: NEFilterDataProvider {
    public var policy: NetworkFilterPolicy = NetworkFilterPolicy()

    open override func startFilter(completionHandler: @escaping (Error?) -> Void) {
        completionHandler(nil)
    }

    open override func stopFilter(
        with reason: NEProviderStopReason,
        completionHandler: @escaping () -> Void
    ) {
        completionHandler()
    }

    open override func handleNewFlow(_ flow: NEFilterFlow) -> NEFilterNewFlowVerdict {
        if let socketFlow = flow as? NEFilterSocketFlow,
           policy.blockQuic,
           socketFlow.socketProtocol == IPPROTO_UDP,
           let remote = socketFlow.remoteEndpoint as? NWHostEndpoint,
           remote.port == "443" {
            return .drop()
        }

        if let host = flow.url?.host {
            let match = DnsSniMatcher.match(domainOrSni: host, policy: policy)
            if match.blocked {
                return .drop()
            }
        }

        return .allow()
    }
}
#else
/// Linux/non-Apple stub keeping module structure inspectable outside Xcode.
public final class AegisQuestFilterDataProvider {
    public var policy: NetworkFilterPolicy
    public init(policy: NetworkFilterPolicy = NetworkFilterPolicy()) {
        self.policy = policy
    }
    public func shouldDropHost(_ host: String) -> Bool {
        DnsSniMatcher.match(domainOrSni: host, policy: policy).blocked
    }
}
#endif
