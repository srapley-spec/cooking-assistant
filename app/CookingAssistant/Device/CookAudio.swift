import AVFoundation

/// The app's one audio session. During a cook it plays silence, mixed with whatever else is playing:
/// iOS keeps an app running in the background only while it plays something, and without that it
/// could not speak with the phone locked. Whether this lasts a whole cook is device test T2.
@MainActor
final class CookAudio {
    private let session = AVAudioSession.sharedInstance()
    private var silence: AVAudioPlayer?
    private var cookIsActive = false
    private var speaking = 0
    private var observers: [NSObjectProtocol] = []

    func setCookActive(_ active: Bool) throws {
        cookIsActive = active
        active ? watchForInterruptions() : stopWatching()
        try settle()
    }

    /// Lowers other audio until the matching `endSpeaking`.
    func beginSpeaking() throws {
        speaking += 1
        do {
            try settle()
        } catch {
            speaking -= 1
            throw error
        }
    }

    func endSpeaking() {
        speaking = max(0, speaking - 1)
        // Failing to raise the music again is not a reason to report the sentence as unsaid.
        try? settle()
    }

    /// Brings the session into line with what is going on now.
    private func settle() throws {
        guard cookIsActive || speaking > 0 else {
            silence?.stop()
            silence = nil
            // Nothing is playing by now, so a refusal here leaves nothing to put right.
            try? session.setActive(false, options: .notifyOthersOnDeactivation)
            return
        }
        try session.setCategory(
            .playback, mode: .default, options: speaking > 0 ? .duckOthers : .mixWithOthers)
        try session.setActive(true)
        if cookIsActive { try playSilence() }
    }

    private func playSilence() throws {
        if silence == nil {
            let player = try AVAudioPlayer(data: SilentSound.wav)
            player.numberOfLoops = -1
            silence = player
        }
        silence?.play()
    }

    // MARK: Interruptions, such as a phone call

    private func watchForInterruptions() {
        guard observers.isEmpty else { return }
        observers = [
            observe(AVAudioSession.interruptionNotification) { audio, notification in
                let type = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
                if type == AVAudioSession.InterruptionType.ended.rawValue { try? audio.settle() }
            },
            observe(AVAudioSession.mediaServicesWereResetNotification) { audio, _ in
                audio.silence = nil
                try? audio.settle()
            }
        ]
    }

    private func observe(
        _ name: Notification.Name, _ react: @escaping @MainActor @Sendable (CookAudio, Notification) -> Void
    ) -> NSObjectProtocol {
        NotificationCenter.default.addObserver(forName: name, object: session, queue: .main) { [weak self] notification in
            MainActor.assumeIsolated {
                if let self { react(self, notification) }
            }
        }
    }

    private func stopWatching() {
        observers.forEach(NotificationCenter.default.removeObserver)
        observers = []
    }
}

/// One second of silence as a sound file: 8-bit mono, where silence is the middle value.
enum SilentSound {
    private static let rate: UInt32 = 8000

    static let wav: Data = {
        var data = Data("RIFF".utf8)
        data.append(littleEndian: 36 + rate)
        data.append(Data("WAVEfmt ".utf8))
        data.append(littleEndian: UInt32(16))
        data.append(littleEndian: UInt16(1))
        data.append(littleEndian: UInt16(1))
        data.append(littleEndian: rate)
        data.append(littleEndian: rate)
        data.append(littleEndian: UInt16(1))
        data.append(littleEndian: UInt16(8))
        data.append(Data("data".utf8))
        data.append(littleEndian: rate)
        data.append(Data(repeating: 128, count: Int(rate)))
        return data
    }()
}

extension Data {
    fileprivate mutating func append(littleEndian value: some FixedWidthInteger) {
        Swift.withUnsafeBytes(of: value.littleEndian) { append(contentsOf: $0) }
    }
}
