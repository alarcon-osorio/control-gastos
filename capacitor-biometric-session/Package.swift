// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "CapacitorBiometricSession",
    platforms: [.iOS("15.0")],
    products: [
        .library(
            name: "CapacitorBiometricSession",
            targets: ["BiometricSessionPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", from: "8.0.0")
    ],
    targets: [
        .target(
            name: "BiometricSessionPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm")
            ],
            path: "ios/Sources")
    ],
    swiftLanguageVersions: [.v5]
)
