import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

@testable import FrameKit

/// A clock that moves only when a test moves it.
@MainActor
final class FakeTime: TimeSource {
    private(set) var now = Date(timeIntervalSince1970: 1_800_000_000)
    func set(_ text: String) { now = Alert.date(from: text)! }

    private var waiting: [(id: UUID, until: Date, wake: CheckedContinuation<Void, Error>)] = []

    func wait(until date: Date) async throws {
        try Task.checkCancellation()
        guard date > now else { return }
        let id = UUID()
        try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { wake in
                waiting.append((id, date, wake))
            }
        } onCancel: {
            Task { @MainActor in self.cancel(id) }
        }
    }

    /// Moves the clock through every wait on the way, as real time would.
    func advance(by seconds: TimeInterval) async {
        let end = now.addingTimeInterval(seconds)
        await settle()
        while let next = waiting.map(\.until).min(), next <= end {
            await jump(to: next)
        }
        await jump(to: end)
    }

    /// Moves the clock in one step, as it seems to an app that was suspended meanwhile.
    func jump(to date: Date) async {
        now = max(now, date)
        let due = waiting.filter { $0.until <= now }
        waiting.removeAll { $0.until <= now }
        due.forEach { $0.wake.resume() }
        await settle()
    }

    private func cancel(_ id: UUID) {
        guard let index = waiting.firstIndex(where: { $0.id == id }) else { return }
        waiting.remove(at: index).wake.resume(throwing: CancellationError())
    }
}

/// Lets every task that can run do so.
@MainActor
func settle() async {
    for _ in 0..<200 { await Task.yield() }
}

@MainActor
final class FakeNotifications: NotificationsPort {
    var state = Permission.allowed
    var pending: [ScheduledAlert] = []
    var shownNow: [ScheduledAlert] = []

    func permission() async -> Permission { state }
    func requestPermission() async -> Permission { state }
    func replacePending(with alerts: [ScheduledAlert]) { pending = alerts }
    func showNow(_ alert: ScheduledAlert) { shownNow.append(alert) }

    func sound(of alertId: String) -> ScheduledAlert.Sound? {
        pending.first { $0.alert.alertId == alertId }?.sound
    }
}

@MainActor
final class FakeSpeech: SpeechPort {
    var said: [String] = []
    var works = true
    var files: [String: String] = [:]
    var hold: CheckedContinuation<Void, Never>?
    var holdNext = false

    func say(_ sentence: String) async -> Bool {
        said.append(sentence)
        if holdNext {
            holdNext = false
            await withCheckedContinuation { hold = $0 }
        }
        return works
    }

    var chimes = 0

    func chime() async -> Bool {
        chimes += 1
        return works
    }

    func soundFile(for sentence: String) -> String? { files[sentence] }

    func prepareSoundFiles(for sentences: [String]) async {
        files = Dictionary(uniqueKeysWithValues: Set(sentences).map { ($0, "\($0).caf") })
    }
}

@MainActor
final class FakeVoice: VoiceSettingPort {
    var aloud = true

    func isAloud() -> Bool { aloud }
    func setAloud(_ aloud: Bool) { self.aloud = aloud }
}

@MainActor
final class FakePresence: CookPresencePort {
    var active = false
    var error: BridgeError?

    func setActive(_ active: Bool) throws {
        if let error { throw error }
        self.active = active
    }
}

@MainActor
final class FakeSession: SessionPort {
    var value: String?
    var error: BridgeError?

    func token() -> String? { value }

    func store(_ token: String?) throws {
        if let error { throw error }
        value = token
    }
}

@MainActor
final class FakePushRegistration: PushRegistrationPort {
    var result: Result<PushRegistration, BridgeError> = .success(
        PushRegistration(deviceToken: "abc123", environment: .production))
    func register() async throws -> PushRegistration { try result.get() }
}

@MainActor
final class FakeReminders: RemindersPort {
    var state = Permission.allowed
    var error: BridgeError?
    var lists: [String: [String]] = [:]

    func permission() -> Permission { state }

    func add(_ items: [String], toList list: String) async throws -> Int {
        if let error { throw error }
        lists[list, default: []] += items
        return items.count
    }
}

final class FakeShares: SharesPort {
    var items: [SharedItem] = []
    var error: BridgeError?
    var count: Int { items.count }

    func take() throws -> SharedItem? {
        if let error { throw error }
        return items.isEmpty ? nil : items.removeFirst()
    }
}

@MainActor
final class FakeLinks: LinksPort {
    var canOpen = true
    var opened: [URL] = []

    func open(_ url: URL) async -> Bool {
        opened.append(url)
        return canOpen
    }
}

@MainActor
final class FakeHTTP: HTTPPort {
    var requests: [URLRequest] = []
    var status = 204
    var body = Data()
    var fails = false
    var hold: CheckedContinuation<Void, Never>?
    var holdNext = false

    func send(_ request: URLRequest) async throws -> (status: Int, body: Data) {
        requests.append(request)
        let reply = (status, body)
        if holdNext {
            holdNext = false
            await withCheckedContinuation { hold = $0 }
        }
        if fails { throw URLError(.notConnectedToInternet) }
        return reply
    }

    var spokenReports: [URLRequest] { requests.filter { $0.httpMethod == "POST" } }
}
