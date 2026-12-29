import FrameKit
import Foundation
import UniformTypeIdentifiers

/// Finds the one thing worth keeping in what another app shared. A web page often comes with its
/// title or a picture as well, so a link is looked for first.
struct SharedItemReader {
    let photo: SharedPhoto

    func read(_ providers: [NSItemProvider]) async -> SharedItem? {
        for provider in providers {
            if let link = await link(in: provider) { return .text(link) }
        }
        for provider in providers {
            if let jpeg = await jpeg(in: provider) { return .photo(jpeg) }
        }
        for provider in providers {
            if let words = await words(in: provider) { return .text(words) }
        }
        return nil
    }

    private func link(in provider: NSItemProvider) async -> String? {
        guard provider.canLoadObject(ofClass: URL.self) else { return nil }
        let url: URL? = await withCheckedContinuation { answer in
            _ = provider.loadObject(ofClass: URL.self) { url, _ in answer.resume(returning: url) }
        }
        // A photo can also arrive as the address of a file.
        guard let url, ["http", "https"].contains(url.scheme?.lowercased()) else { return nil }
        return url.absoluteString
    }

    private func jpeg(in provider: NSItemProvider) async -> Data? {
        let image = UTType.image.identifier
        guard provider.hasItemConformingToTypeIdentifier(image) else { return nil }
        return await withCheckedContinuation { answer in
            // The file exists only until this returns.
            _ = provider.loadFileRepresentation(forTypeIdentifier: image) { file, _ in
                answer.resume(returning: file.flatMap(photo.jpeg))
            }
        }
    }

    private func words(in provider: NSItemProvider) async -> String? {
        guard provider.canLoadObject(ofClass: String.self) else { return nil }
        let words: String? = await withCheckedContinuation { answer in
            _ = provider.loadObject(ofClass: String.self) { words, _ in answer.resume(returning: words) }
        }
        guard let words, !words.allSatisfy(\.isWhitespace) else { return nil }
        return words
    }
}
