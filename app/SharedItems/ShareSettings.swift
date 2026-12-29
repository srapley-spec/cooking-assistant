import FrameKit
import Foundation

/// What the app and its share extension must agree on. Written into both Info.plists by app/Config.
struct ShareSettings {
    private let group: String

    init(bundle: Bundle) {
        guard let group = bundle.object(forInfoDictionaryKey: "FrameAppGroup") as? String else {
            fatalError("APP_GROUP is not set. See app/Config/Shared.xcconfig.")
        }
        self.group = group
    }

    /// Nil when the build is not signed for the group, so nothing can pass between the two.
    var inbox: ShareInbox? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)
            .map { ShareInbox(folder: $0.appending(path: "Shared")) }
    }
}
