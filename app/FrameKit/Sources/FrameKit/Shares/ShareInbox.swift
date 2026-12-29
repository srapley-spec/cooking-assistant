import Foundation

/// What was shared while the app was closed, oldest first. The share extension writes to the folder
/// and the app reads it, so each item is a file of its own.
public struct ShareInbox: SharesPort {
    private static let textType = "txt"
    private static let photoType = "jpg"
    /// Enough digits for the names to sort by time.
    private static let digits = 15

    private let folder: URL

    public init(folder: URL) {
        self.folder = folder
    }

    public func add(_ item: SharedItem, at date: Date = Date()) throws {
        let (data, type) =
            switch item {
            case .text(let text): (Data(text.utf8), Self.textType)
            case .photo(let jpeg): (jpeg, Self.photoType)
            }
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let time = String(Int(date.timeIntervalSince1970 * 1000))
        let sortable = String(repeating: "0", count: max(0, Self.digits - time.count)) + time
        let file = folder.appending(path: "\(sortable)-\(UUID().uuidString).\(type)")
        try data.write(to: file, options: .atomic)
    }

    public var count: Int { files.count }

    /// Removes the oldest item and answers with it. One that cannot be read is removed too, so that
    /// it never blocks those behind it.
    public func take() throws -> SharedItem? {
        for file in files {
            let data = try? Data(contentsOf: file)
            try FileManager.default.removeItem(at: file)
            guard let data else { continue }
            if file.pathExtension == Self.photoType { return .photo(data) }
            if let text = String(data: data, encoding: .utf8) { return .text(text) }
        }
        return nil
    }

    private var files: [URL] {
        let all = try? FileManager.default.contentsOfDirectory(
            at: folder, includingPropertiesForKeys: nil)
        return (all ?? [])
            .filter { [Self.textType, Self.photoType].contains($0.pathExtension) }
            .sorted { $0.lastPathComponent < $1.lastPathComponent }
    }
}
