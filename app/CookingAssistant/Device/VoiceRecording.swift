import AVFoundation

/// Records the system voice saying one sentence into a sound file. Used once.
///
/// The voice hands over the pieces on a queue of its own, so everything that changes is behind a lock.
final class VoiceRecording: @unchecked Sendable {
    private enum Problem: Error {
        case nothingRecorded, tookTooLong
    }

    /// The voice normally takes well under a second. Never waiting longer than this means one bad
    /// sentence cannot hold up the alerts after it.
    private static let longestWait = Duration.seconds(5)

    private let url: URL
    private let lock = NSLock()
    private var voice: AVSpeechSynthesizer?
    private var file: AVAudioFile?
    private var answer: CheckedContinuation<Void, Error>?

    init(at url: URL) {
        self.url = url
    }

    func record(_ sentence: String) async throws {
        let giveUp = Task {
            try await Task.sleep(for: Self.longestWait)
            finish(Problem.tookTooLong)
        }
        defer { giveUp.cancel() }
        try await withCheckedThrowingContinuation { answer in
            let voice = AVSpeechSynthesizer()
            lock.withLock {
                self.answer = answer
                self.voice = voice
            }
            voice.write(AVSpeechUtterance(string: sentence)) { self.received($0) }
        }
    }

    private func received(_ buffer: AVAudioBuffer) {
        // An empty buffer marks the end. The voice may send more than one.
        guard let sound = buffer as? AVAudioPCMBuffer, sound.frameLength > 0 else {
            return finish(lock.withLock { file == nil } ? Problem.nothingRecorded : nil)
        }
        do {
            try lock.withLock {
                guard answer != nil else { return }
                let output = try file ?? open(for: sound.format)
                file = output
                try output.write(from: sound)
            }
        } catch {
            finish(error)
        }
    }

    /// Closes the file and answers. Only the first call does anything.
    private func finish(_ problem: Error?) {
        let answer = lock.withLock {
            defer {
                self.answer = nil
                file = nil
                voice = nil
            }
            return self.answer
        }
        if let problem {
            answer?.resume(throwing: problem)
        } else {
            answer?.resume()
        }
    }

    /// 16-bit samples, which a notification sound may use.
    private func open(for format: AVAudioFormat) throws -> AVAudioFile {
        let settings: [String: Any] = [
            AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: format.sampleRate,
            AVNumberOfChannelsKey: format.channelCount, AVLinearPCMBitDepthKey: 16,
            AVLinearPCMIsFloatKey: false, AVLinearPCMIsBigEndianKey: false
        ]
        return try AVAudioFile(
            forWriting: url, settings: settings, commonFormat: format.commonFormat,
            interleaved: format.isInterleaved)
    }
}
