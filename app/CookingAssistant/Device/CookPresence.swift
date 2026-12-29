import FrameKit
import UIKit

/// Keeps the screen awake for as long as a cook is active.
@MainActor
final class CookPresence: CookPresencePort {
    func setActive(_ active: Bool) {
        UIApplication.shared.isIdleTimerDisabled = active
    }
}
