import Foundation

@testable import FrameKit

/// The whole frame with a stand-in for each part of the device.
@MainActor
final class Bench {
    let time = FakeTime()
    let notifications = FakeNotifications()
    let speech = FakeSpeech()
    let voice = FakeVoice()
    let presence = FakePresence()
    let session = FakeSession()
    let push = FakePushRegistration()
    let reminders = FakeReminders()
    let links = FakeLinks()
    let shares = FakeShares()
    let http = FakeHTTP()
    let events = EventQueue()
    let alerts: AlertCoordinator
    let router: BridgeRouter

    init(rules: AlertRules = AlertRules()) {
        session.value = "example-token"
        let device = DevicePorts(
            appVersion: "1.0 (12)", kind: .phone, notifications: notifications,
            pushRegistration: push, reminders: reminders, links: links, session: session,
            speech: speech, voice: voice, presence: presence, shares: shares)
        let service = AlertsService(
            site: URL(string: "https://site.example/")!, http: http, session: session, device: .phone)
        alerts = AlertCoordinator(device: device, service: service, time: time, rules: rules)
        router = BridgeRouter(
            device: device, alerts: alerts, events: events,
            externalLinks: ExternalLinkPolicy(appSchemes: ["helper"]))
    }

    /// An alert that many seconds from now.
    func alert(_ id: String, in seconds: TimeInterval, speak: String? = "Turn it down") -> Alert {
        Alert(
            alertId: id, at: time.now.addingTimeInterval(seconds), title: "Now", body: "Turn it down",
            speak: speak)
    }

    func list(_ alerts: [Alert]) -> AlertList { AlertList(cook: "cook-1", alerts: alerts) }

    func call(_ method: String, _ params: String = "{}", v: Int = 1) async throws -> BridgeReply? {
        await router.answer(try json(#"{"v":\#(v),"id":"7","method":"\#(method)","params":\#(params)}"#))
    }

    /// The error a call is answered with, or nil when it worked.
    func error(_ method: String, _ params: String = "{}", v: Int = 1) async throws -> BridgeErrorCode? {
        guard case .failure(let error)? = try await call(method, params, v: v)?.outcome else { return nil }
        return error.code
    }

    func result(_ method: String, _ params: String = "{}") async throws -> JSONValue? {
        try await call(method, params)?.outcome.get()
    }
}

func json(_ text: String) throws -> JSONValue {
    try JSONDecoder().decode(JSONValue.self, from: Data(text.utf8))
}
