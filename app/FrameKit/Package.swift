// swift-tools-version: 6.0
import PackageDescription

// Everything the frame decides, with no Apple UI framework in it, so it builds and is tested on
// Linux as well as on a Mac. The app target supplies the real device behind the protocols in Ports.
let package = Package(
    name: "FrameKit",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [.library(name: "FrameKit", targets: ["FrameKit"])],
    targets: [
        .target(name: "FrameKit"),
        .testTarget(name: "FrameKitTests", dependencies: ["FrameKit"])
    ]
)
