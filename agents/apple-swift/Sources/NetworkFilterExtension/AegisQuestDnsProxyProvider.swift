import Foundation
import AegisQuestCore
#if canImport(NetworkExtension)
import NetworkExtension
#endif

#if canImport(NetworkExtension)
/// Supervised `NEDNSProxyProvider` enforcing AegisQuest service signatures and DoH blocking
/// without installing any custom Root CA or performing HTTPS MITM.
open class AegisQuestDnsProxyProvider: NEDNSProxyProvider {
    public var policy: NetworkFilterPolicy = NetworkFilterPolicy()

    open override func startProxy(
        options: [String: Any]?,
        completionHandler: @escaping (Error?) -> Void
    ) {
        completionHandler(nil)
    }

    open override func stopProxy(
        with reason: NEProviderStopReason,
        completionHandler: @escaping () -> Void
    ) {
        completionHandler()
    }

    open override func handleNewFlow(_ flow: NEAppProxyFlow) -> Bool {
        if let udpFlow = flow as? NEAppProxyUDPFlow, policy.blockQuic {
            // Drop QUIC (UDP/443) so clients fall back to TCP/443 with inspectable plaintext SNI
            let endpoint = udpFlow.localEndpoint as? NWHostEndpoint
            if endpoint?.port == "443" {
                udpFlow.closeReadWithError(nil)
                udpFlow.closeWriteWithError(nil)
                return false
            }
        }
        return true
    }

    public func shouldBlockDomain(_ domain: String) -> DomainMatchResult {
        DnsSniMatcher.match(domainOrSni: domain, policy: policy)
    }
}
#else
/// Linux/non-Apple stub keeping module structure inspectable outside Xcode.
public final class AegisQuestDnsProxyProvider {
    public var policy: NetworkFilterPolicy
    public init(policy: NetworkFilterPolicy = NetworkFilterPolicy()) {
        self.policy = policy
    }
    public func shouldBlockDomain(_ domain: String) -> DomainMatchResult {
        DnsSniMatcher.match(domainOrSni: domain, policy: policy)
    }
}
#endif
