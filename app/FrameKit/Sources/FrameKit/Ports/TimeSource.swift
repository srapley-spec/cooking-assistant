import Foundation

/// The clock, passed in so tests can move it.
@MainActor
public protocol TimeSource {
    var now: Date { get }
    /// Returns at or after the given time, or throws when cancelled.
    func wait(until date: Date) async throws
}

public struct SystemTime: TimeSource {
    public init() {}

    public var now: Date { Date() }

    public func wait(until date: Date) async throws {
        try Task.checkCancellation()
        while case let remaining = date.timeIntervalSince(now), remaining > 0 {
            try await Task.sleep(for: .seconds(remaining))
        }
    }
}
