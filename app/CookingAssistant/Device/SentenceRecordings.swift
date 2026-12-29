import AVFoundation
import CryptoKit

/// Sound files of sentences, made with the system voice and kept where notifications can play them.
@MainActor
final class SentenceRecordings {
    private let folder = URL.libraryDirectory.appending(path: "Sounds")
    private var making: [URL: Task<Bool, Never>] = [:]

    func existing(for sentence: String) -> URL? {
        let file = file(for: sentence)
        return FileManager.default.fileExists(atPath: file.path()) ? file : nil
    }

    /// Makes the recording if there is none yet. Nil when the voice could not be recorded.
    func recording(of sentence: String) async -> URL? {
        if let existing = existing(for: sentence) { return existing }
        let file = file(for: sentence)
        let task = making[file] ?? Task { await Self.record(sentence, to: file) }
        making[file] = task
        let made = await task.value
        making[file] = nil
        return made ? file : nil
    }

    /// Makes what is missing and deletes what is no longer needed.
    func keepOnly(_ sentences: [String]) async {
        let wanted = Set(sentences.map { file(for: $0).lastPathComponent })
        let kept = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
        for file in kept where !wanted.contains(file.lastPathComponent) {
            try? FileManager.default.removeItem(at: file)
        }
        for sentence in sentences where !Task.isCancelled {
            _ = await recording(of: sentence)
        }
    }

    /// The name depends on the voice too, so changing the phone's voice makes new recordings.
    private func file(for sentence: String) -> URL {
        let voice = AVSpeechSynthesisVoice(language: nil)?.identifier ?? ""
        let digest = SHA256.hash(data: Data("\(voice)\n\(sentence)".utf8))
        let name = digest.map { String(format: "%02x", $0) }.joined()
        return folder.appending(path: "\(name).caf")
    }

    private static func record(_ sentence: String, to file: URL) async -> Bool {
        let draft = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
            .appendingPathExtension(file.pathExtension)
        do {
            try FileManager.default.createDirectory(
                at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
            try await VoiceRecording(at: draft).record(sentence)
            try FileManager.default.moveItem(at: draft, to: file)
            return true
        } catch {
            try? FileManager.default.removeItem(at: draft)
            return false
        }
    }
}
