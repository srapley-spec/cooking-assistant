import FrameKit
import UIKit

/// Keeps the screen awake and the app running for as long as a cook is active.
@MainActor
final class CookPresence: CookPresencePort {
    private let audio: CookAudio

    init(audio: CookAudio) {
        self.audio = audio
    }

    func setActive(_ active: Bool) throws {
        UIApplication.shared.isIdleTimerDisabled = active
        do {
            try audio.setCookActive(active)
        } catch {
            throw BridgeError(.failed, "The audio session could not start: \(error.localizedDescription)")
        }
    }
}
