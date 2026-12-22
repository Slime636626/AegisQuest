import Foundation
import AegisQuestCore
#if canImport(DeviceActivity)
import DeviceActivity
#endif

#if canImport(DeviceActivity)
/// `DeviceActivityMonitor` extension that translates OS schedule and usage threshold
/// events into AegisQuest offline ledger ticks and ManagedSettings shields.
open class DeviceActivityMonitorExt: DeviceActivityMonitor {
    private let enforcer = ManagedSettingsEnforcer()

    public override init() {
        super.init()
    }

    open override func intervalDidStart(for activity: DeviceActivityName) {
        super.intervalDidStart(for: activity)
        enforcer.applyBaselineRestrictions()
    }

    open override func intervalDidEnd(for activity: DeviceActivityName) {
        super.intervalDidEnd(for: activity)
        enforcer.clearShields()
    }

    open override func eventDidReachThreshold(
        _ event: DeviceActivityEvent.Name,
        activity: DeviceActivityName
    ) {
        super.eventDidReachThreshold(event, activity: activity)
        enforcer.applyBaselineRestrictions()
    }

    open override func intervalWillStartWarning(for activity: DeviceActivityName) {
        super.intervalWillStartWarning(for: activity)
    }

    open override func intervalWillEndWarning(for activity: DeviceActivityName) {
        super.intervalWillEndWarning(for: activity)
    }
}
#else
/// Linux/non-Apple stub keeping module structure inspectable outside Xcode.
public final class DeviceActivityMonitorExt {
    public init() {}
}
#endif
