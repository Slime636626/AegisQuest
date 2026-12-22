import Foundation
#if canImport(ManagedSettings) && canImport(ManagedSettingsUI) && canImport(UIKit)
import ManagedSettings
import ManagedSettingsUI
import UIKit

/// Nordic Carbon & Gold themed shield configuration matching `@aegisquest/shared-core` brand tokens.
open class ShieldConfigurationExt: ShieldConfigurationDataSource {
    private static let carbonBg = UIColor(red: 20.0 / 255.0, green: 20.0 / 255.0, blue: 19.0 / 255.0, alpha: 0.96)
    private static let goldAccent = UIColor(red: 234.0 / 255.0, green: 179.0 / 255.0, blue: 8.0 / 255.0, alpha: 1.0)
    private static let goldBright = UIColor(red: 250.0 / 255.0, green: 204.0 / 255.0, blue: 21.0 / 255.0, alpha: 1.0)

    public override init() {
        super.init()
    }

    open override func configuration(shielding application: Application) -> ShieldConfiguration {
        makeConfiguration(targetName: application.localizedDisplayName ?? "App")
    }

    open override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration {
        makeConfiguration(targetName: webDomain.domain ?? "Web")
    }

    private func makeConfiguration(targetName: String) -> ShieldConfiguration {
        ShieldConfiguration(
            backgroundBlurStyle: .dark,
            backgroundColor: Self.carbonBg,
            icon: nil,
            title: ShieldConfiguration.Label(
                text: "AegisQuest Shield",
                color: Self.goldBright
            ),
            subtitle: ShieldConfiguration.Label(
                text: "\(targetName) is paused until your quest or daily schedule allows it.",
                color: .white
            ),
            primaryButtonLabel: ShieldConfiguration.Label(
                text: "Back to Quests",
                color: .black
            ),
            primaryButtonBackgroundColor: Self.goldAccent,
            secondaryButtonLabel: nil
        )
    }
}
#else
/// Linux/non-UIKit stub keeping module structure inspectable outside Xcode.
public final class ShieldConfigurationExt {
    public static let backgroundColorHex = "#141413"
    public static let surfaceColorHex = "#20201E"
    public static let primaryAccentHex = "#EAB308"
    public static let highlightAccentHex = "#FACC15"
    public init() {}
}
#endif
