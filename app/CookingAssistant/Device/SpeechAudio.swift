import AVFoundation

/// The app's one audio session, held only while a sentence is being said. Nothing plays between
/// sentences, so iOS stops the app soon after it leaves the screen. From then on each
/// notification says its own sentence (D315).
@MainActor
final class SpeechAudio {
    private let session = AVAudioSession.sharedInstance()
    private var speaking = 0

    /// Lowers other audio until the matching `endSpeaking`.
    func beginSpeaking() throws {
        try session.setCategory(.playback, mode: .default, options: .duckOthers)
        try session.setActive(true)
        speaking += 1
    }

    func endSpeaking() {
        speaking = max(0, speaking - 1)
        guard speaking == 0 else { return }
        // Failing to raise the music again is not a reason to report the sentence as unsaid.
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
    }
}
