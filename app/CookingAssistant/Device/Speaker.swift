import AVFoundation
import FrameKit

/// Says a sentence by playing a recording of it. Speaking live is reported to pause when the phone
/// locks (developer.apple.com/forums/thread/849627); a recording can also be a notification's sound.
@MainActor
final class Speaker: SpeechPort {
    private let audio: CookAudio
    private let recordings: SentenceRecordings
    private var playback: Playback?

    init(audio: CookAudio, recordings: SentenceRecordings) {
        self.audio = audio
        self.recordings = recordings
    }

    func say(_ sentence: String) async -> Bool {
        guard let recording = await recordings.recording(of: sentence),
            let player = try? AVAudioPlayer(contentsOf: recording)
        else { return false }
        return await play(player)
    }

    /// Played by the app and not left to the notification, so that a phone on silent is heard too.
    func chime() async -> Bool {
        guard let player = try? AVAudioPlayer(data: Chime.wav) else { return false }
        return await play(player)
    }

    private func play(_ player: AVAudioPlayer) async -> Bool {
        guard (try? audio.beginSpeaking()) != nil else { return false }
        let playback = Playback(player)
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

    init(_ player: AVAudioPlayer) {
        self.player = player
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
