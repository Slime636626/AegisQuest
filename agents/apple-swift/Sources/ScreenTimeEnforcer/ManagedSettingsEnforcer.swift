import Foundation
import AegisQuestCore
#if canImport(ManagedSettings)
import ManagedSettings
#endif
#if canImport(FamilyControls)
import FamilyControls
#endif

public struct EnforcementLockdownOptions: Sendable {
    public let denyAppRemoval: Bool
    public let denyAppInstallation: Bool
    public let lockAccounts: Bool
    public let requireAutomaticDateAndTime: Bool

    public init(
        denyAppRemoval: Bool = true,
        denyAppInstallation: Bool = true,
        lockAccounts: Bool = true,
        requireAutomaticDateAndTime: Bool = true
    ) {
        self.denyAppRemoval = denyAppRemoval
        self.denyAppInstallation = denyAppInstallation
        self.lockAccounts = lockAccounts
        self.requireAutomaticDateAndTime = requireAutomaticDateAndTime
    }
}

/// Applies AegisQuest shielding and device-hardening restrictions via `ManagedSettingsStore`.
public final class ManagedSettingsEnforcer {
    #if canImport(ManagedSettings)
    private let store = ManagedSettingsStore(named: ManagedSettingsStore.Name("app.aegisquest.enforcer"))
    #endif

    public init() {}

    public func applyBaselineRestrictions(_ options: EnforcementLockdownOptions = EnforcementLockdownOptions()) {
        #if canImport(ManagedSettings)
        store.application.denyAppRemoval = options.denyAppRemoval
        store.application.denyAppInstallation = options.denyAppInstallation
        store.account.lockAccounts = options.lockAccounts
        store.dateAndTime.requireAutomaticDateAndTime = options.requireAutomaticDateAndTime
        #else
        _ = options
        #endif
    }

    #if canImport(FamilyControls) && canImport(ManagedSettings)
    public func applyShield(
        applications: Set<ApplicationToken>,
        categories: Set<ActivityCategoryToken>,
        webDomains: Set<WebDomainToken>
    ) {
        store.shield.applications = applications.isEmpty ? nil : applications
        store.shield.applicationCategories = categories.isEmpty
            ? nil
            : ShieldSettings.ActivityCategoryPolicy.specific(categories)
        store.shield.webDomains = webDomains.isEmpty ? nil : webDomains
    }
    #endif

    public func clearShields() {
        #if canImport(ManagedSettings)
        store.shield.applications = nil
        store.shield.applicationCategories = nil
        store.shield.webDomains = nil
        #endif
    }

    public func clearAll() {
        #if canImport(ManagedSettings)
        store.clearAllSettings()
        #endif
    }
}
