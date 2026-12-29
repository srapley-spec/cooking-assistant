import AVFoundation
import FrameKit

/// Says a sentence by playing a recording of it. Speaking live is reported to pause when the phone
/// locks (developer.apple.com/forums/thread/849627); a recording can also be a notification's sound.
@MainActor
final class Speaker: SpeechPort {
    private let audio: SpeechAudio
    private let recordings: SentenceRecordings
    private var playback: Playback?

    init(audio: SpeechAudio, recordings: SentenceRecordings) {
        self.audio = audio
        self.recordings = recordings
    }

    func say(_ sentence: String) async -> Bool {
        guard let recording = await recordings.recording(of: sentence),
            let playback = try? Playback(of: recording), (try? audio.beginSpeaking()) != nil
        else { return false }
        self.playback = playback
        let finished = await playback.play()
        self.playback = nil
        audio.endSpeaking()
        return finished
    }

    func soundFile(for sentence: String) -> String? {
        recordings.existing(for: sentence)?.lastPathComponent
    }

    func prepareSoundFiles(for sentences: [String]) async {
        await recordings.keepOnly(sentences)
    }
}

/// One playing of one sound file.
@MainActor
private final class Playback: NSObject, AVAudioPlayerDelegate {
    /// An interrupted player never says it has finished, so stop waiting this long after it should.
    private static let grace: TimeInterval = 2

    private let player: AVAudioPlayer
    private var answer: CheckedContinuation<Bool, Never>?

    init(of file: URL) throws {
        player = try AVAudioPlayer(contentsOf: file)
        super.init()
        player.delegate = self
    }

    func play() async -> Bool {
        let giveUp = Task {
            try await Task.sleep(for: .seconds(player.duration + Self.grace))
            finish(false)
        }
        defer { giveUp.cancel() }
        return await withCheckedContinuation { answer in
            self.answer = answer
            if !player.play() { finish(false) }
        }
    }

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully success: Bool) {
        Task { @MainActor in finish(success) }
    }

    private func finish(_ success: Bool) {
        if !success { player.stop() }
        answer?.resume(returning: success)
        answer = nil
    }
}
