import Foundation
import AegisQuestCore

/// Nordic Carbon & Gold design tokens matching `@aegisquest/shared-core`.
public enum AegisQuestTheme {
    public static let backgroundHex = "#141413"
    public static let surfaceHex = "#20201E"
    public static let primaryAccentHex = "#EAB308"
    public static let highlightAccentHex = "#FACC15"
}

public struct AegisQuestQuestItem: Identifiable, Codable, Sendable, Equatable {
    public let id: String
    public let title: String
    public let rewardMinutes: Int
    public let xp: Int
    public let completed: Bool

    public init(id: String, title: String, rewardMinutes: Int, xp: Int, completed: Bool = false) {
        self.id = id
        self.title = title
        self.rewardMinutes = rewardMinutes
        self.xp = xp
        self.completed = completed
    }
}

public struct AegisQuestStatusSnapshot: Sendable, Equatable {
    public let deviceId: String
    public let childName: String
    public let shieldActive: Bool
    public let remainingSec: Int
    public let dailyCapSec: Int
    public let quests: [AegisQuestQuestItem]
    public let breakGlassNonce: String
    public let lastSyncLabel: String

    public init(
        deviceId: String,
        childName: String,
        shieldActive: Bool,
        remainingSec: Int,
        dailyCapSec: Int,
        quests: [AegisQuestQuestItem],
        breakGlassNonce: String,
        lastSyncLabel: String
    ) {
        self.deviceId = deviceId
        self.childName = childName
        self.shieldActive = shieldActive
        self.remainingSec = remainingSec
        self.dailyCapSec = dailyCapSec
        self.quests = quests
        self.breakGlassNonce = breakGlassNonce
        self.lastSyncLabel = lastSyncLabel
    }

    public var formattedRemaining: String {
        let clamped = max(0, remainingSec)
        let hours = clamped / 3600
        let minutes = (clamped % 3600) / 60
        let seconds = clamped % 60
        if hours > 0 {
            return String(format: "%dh %02dm", hours, minutes)
        }
        return String(format: "%02d:%02d", minutes, seconds)
    }

    public var progressRatio: Double {
        guard dailyCapSec > 0 else { return 0 }
        return min(1.0, max(0.0, Double(remainingSec) / Double(dailyCapSec)))
    }

    public var breakGlassCanonicalMessage: String {
        ChallengeResponseBreakGlass.buildMessage(deviceId: deviceId, nonce: breakGlassNonce)
    }
}

#if canImport(SwiftUI)
import SwiftUI

private extension Color {
    static let aqCarbonBg = Color(red: 20.0 / 255.0, green: 20.0 / 255.0, blue: 19.0 / 255.0)
    static let aqSurface = Color(red: 32.0 / 255.0, green: 32.0 / 255.0, blue: 30.0 / 255.0)
    static let aqGold = Color(red: 234.0 / 255.0, green: 179.0 / 255.0, blue: 8.0 / 255.0)
    static let aqGoldBright = Color(red: 250.0 / 255.0, green: 204.0 / 255.0, blue: 21.0 / 255.0)
}

/// Child-facing Nordic Carbon & Gold status dashboard displaying shield state,
/// remaining screen-time pool, active quests, and the Break-Glass challenge nonce.
public struct AegisQuestStatusView: View {
    public let snapshot: AegisQuestStatusSnapshot
    public let isSyncing: Bool
    public let onSyncNow: () -> Void

    public init(
        snapshot: AegisQuestStatusSnapshot,
        isSyncing: Bool = false,
        onSyncNow: @escaping () -> Void = {}
    ) {
        self.snapshot = snapshot
        self.isSyncing = isSyncing
        self.onSyncNow = onSyncNow
    }

    public var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                headerCard
                remainingTimeCard
                questsCard
                breakGlassCard
            }
            .padding(20)
        }
        .background(Color.aqCarbonBg.ignoresSafeArea())
        .foregroundColor(.white)
    }

    private var headerCard: some View {
        HStack {
            VStack(alignment: .leading, spacing: 4) {
                Text("AegisQuest Shield")
                    .font(.title3.weight(.bold))
                    .foregroundColor(.aqGoldBright)
                Text("\(snapshot.childName) • \(snapshot.lastSyncLabel)")
                    .font(.caption)
                    .foregroundColor(.white.opacity(0.7))
            }
            Spacer()
            Text(snapshot.shieldActive ? "ACTIVE" : "PAUSED")
                .font(.caption.weight(.bold))
                .padding(.horizontal, 10)
                .padding(.vertical, 5)
                .background(snapshot.shieldActive ? Color.aqGold : Color.gray.opacity(0.4))
                .foregroundColor(snapshot.shieldActive ? .black : .white)
                .clipShape(Capsule())
        }
        .padding(16)
        .background(Color.aqSurface)
        .clipShape(RoundedRectangle(cornerRadius: 14))
    }

    private var remainingTimeCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                Text("Remaining Time")
                    .font(.subheadline.weight(.semibold))
                    .foregroundColor(.white.opacity(0.8))
                Spacer()
                Text(snapshot.formattedRemaining)
                    .font(.title.monospacedDigit().weight(.bold))
                    .foregroundColor(.aqGoldBright)
            }

            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule()
                        .fill(Color.white.opacity(0.12))
                        .frame(height: 10)
                    Capsule()
                        .fill(Color.aqGold)
                        .frame(width: geo.size.width * snapshot.progressRatio, height: 10)
                }
            }
            .frame(height: 10)

            Button(action: onSyncNow) {
                HStack {
                    if isSyncing {
                        ProgressView()
                            .tint(.black)
                    }
                    Text(isSyncing ? "Syncing..." : "Sync Policy Now")
                        .font(.subheadline.weight(.semibold))
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 10)
                .background(Color.aqGold)
                .foregroundColor(.black)
                .clipShape(RoundedRectangle(cornerRadius: 10))
            }
            .disabled(isSyncing)
        }
        .padding(16)
        .background(Color.aqSurface)
        .clipShape(RoundedRectangle(cornerRadius: 14))
    }

    private var questsCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Active Quests")
                .font(.subheadline.weight(.semibold))
                .foregroundColor(.aqGoldBright)

            if snapshot.quests.isEmpty {
                Text("No active quests assigned.")
                    .font(.footnote)
                    .foregroundColor(.white.opacity(0.6))
            } else {
                ForEach(snapshot.quests) { quest in
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(quest.title)
                                .font(.subheadline.weight(.medium))
                                .strikethrough(quest.completed)
                            Text("+\(quest.rewardMinutes) min • +\(quest.xp) XP")
                                .font(.caption)
                                .foregroundColor(.aqGold)
                        }
                        Spacer()
                        Text(quest.completed ? "DONE" : "OPEN")
                            .font(.caption2.weight(.bold))
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                            .background(quest.completed ? Color.aqGold.opacity(0.25) : Color.white.opacity(0.1))
                            .foregroundColor(quest.completed ? .aqGoldBright : .white.opacity(0.85))
                            .clipShape(Capsule())
                    }
                    .padding(.vertical, 6)
                }
            }
        }
        .padding(16)
        .background(Color.aqSurface)
        .clipShape(RoundedRectangle(cornerRadius: 14))
    }

    private var breakGlassCard: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Break-Glass Challenge Nonce")
                .font(.subheadline.weight(.semibold))
                .foregroundColor(.aqGoldBright)
            Text("Provide this challenge to a parent in AegisQuest Guard to sign an emergency ES256 unenroll token.")
                .font(.caption)
                .foregroundColor(.white.opacity(0.7))
            Text(snapshot.breakGlassCanonicalMessage)
                .font(.caption.monospaced())
                .padding(10)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Color.aqCarbonBg)
                .foregroundColor(.aqGold)
                .clipShape(RoundedRectangle(cornerRadius: 8))
        }
        .padding(16)
        .background(Color.aqSurface)
        .clipShape(RoundedRectangle(cornerRadius: 14))
    }
}
#else
/// Non-SwiftUI stub keeping module structure inspectable outside Xcode.
public final class AegisQuestStatusView {
    public static let backgroundColorHex = AegisQuestTheme.backgroundHex
    public static let surfaceColorHex = AegisQuestTheme.surfaceHex
    public static let primaryAccentHex = AegisQuestTheme.primaryAccentHex
    public static let highlightAccentHex = AegisQuestTheme.highlightAccentHex
    public let snapshot: AegisQuestStatusSnapshot

    public init(snapshot: AegisQuestStatusSnapshot) {
        self.snapshot = snapshot
    }
}
#endif
