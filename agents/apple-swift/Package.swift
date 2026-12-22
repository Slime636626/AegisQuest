// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "AegisQuestApple",
    platforms: [
        .iOS(.v16),
        .macOS(.v13),
    ],
    products: [
        .library(name: "AegisQuestCore", targets: ["AegisQuestCore"]),
        .library(name: "AegisQuestUI", targets: ["AegisQuestUI"]),
        .library(name: "ScreenTimeEnforcer", targets: ["ScreenTimeEnforcer"]),
        .library(name: "NetworkFilterExtension", targets: ["NetworkFilterExtension"]),
    ],
    targets: [
        .target(
            name: "AegisQuestCore",
            path: "Sources/AegisQuestCore"
        ),
        .target(
            name: "AegisQuestUI",
            dependencies: ["AegisQuestCore"],
            path: "Sources/AegisQuestUI"
        ),
        .target(
            name: "ScreenTimeEnforcer",
            dependencies: ["AegisQuestCore"],
            path: "Sources/ScreenTimeEnforcer"
        ),
        .target(
            name: "NetworkFilterExtension",
            dependencies: ["AegisQuestCore"],
            path: "Sources/NetworkFilterExtension"
        ),
    ]
)
