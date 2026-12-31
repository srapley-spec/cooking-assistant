import Foundation
import FrameKit

/// Whether this device says alerts in words, kept between visits. Off until somebody turns it on.
@MainActor
final class VoiceSetting: VoiceSettingPort {
    private static let key = "alerts-aloud"
    private let store: UserDefaults

    init(store: UserDefaults = .standard) {
        self.store = store
    }

    func isAloud() -> Bool { store.bool(forKey: Self.key) }
    func setAloud(_ aloud: Bool) { store.set(aloud, forKey: Self.key) }
}
