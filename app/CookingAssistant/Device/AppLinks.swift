import FrameKit
import UIKit

/// Opens another app, or Safari.
@MainActor
final class AppLinks: LinksPort {
    func open(_ url: URL) async -> Bool {
        await UIApplication.shared.open(url)
    }
}
