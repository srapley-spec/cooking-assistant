import XCTest

@testable import FrameKit

@MainActor
final class AlertCoordinatorTests: XCTestCase {
    func testSchedulesTheNextSixtyByTime() async {
        let bench = Bench()
        let alerts = (1...70).reversed().map { bench.alert("a-\($0)", in: Double($0) * 60) }
        XCTAssertEqual(bench.alerts.replace(with: bench.list(alerts)), 60)
        XCTAssertEqual(bench.notifications.pending.map(\.alert.alertId), (1...60).map { "a-\($0)" })
        XCTAssertEqual(bench.notifications.pending.first?.cook, "cook-1")
    }

    func testANewListReplacesTheOldAndLeavesOutThePastAndRepeats() async {
        let bench = Bench()
        bench.alerts.replace(with: bench.list([bench.alert("old", in: 60)]))
        let count = bench.alerts.replace(
            with: bench.list([
                bench.alert("past", in: -1), bench.alert("new", in: 60), bench.alert("new", in: 90)
            ]))
        XCTAssertEqual(count, 1)
        XCTAssertEqual(bench.notifications.pending.map(\.alert.alertId), ["new"])
    }

    func testNotificationsCarryTheSentenceOnceItsSoundFileIsReady() async {
        let bench = Bench()
        bench.alerts.replace(
            with: bench.list([bench.alert("a", in: 60, speak: "Baste it"), bench.alert("b", in: 90, speak: nil)]))
        XCTAssertEqual(bench.notifications.sound(of: "a"), .standard)
        await settle()
        XCTAssertEqual(bench.notifications.sound(of: "a"), .file("Baste it.caf"))
        XCTAssertEqual(bench.notifications.sound(of: "b"), ScheduledAlert.Sound.none)
    }

    func testSpeaksEachAlertAtItsTimeAndReportsIt() async throws {
        let bench = Bench()
        try bench.alerts.setCookActive(true)
        bench.alerts.replace(
            with: bench.list([bench.alert("a", in: 60, speak: "First"), bench.alert("b", in: 120, speak: "Second")]))
        await bench.time.advance(by: 59.5)
        XCTAssertEqual(bench.speech.said, [])
        XCTAssertEqual(bench.notifications.sound(of: "a"), ScheduledAlert.Sound.none, "the app takes over the sound")
        XCTAssertEqual(bench.notifications.sound(of: "b"), .file("Second.caf"))
        await bench.time.advance(by: 0.5)
        XCTAssertEqual(bench.speech.said, ["First"])
        await bench.time.advance(by: 600)
        XCTAssertEqual(bench.speech.said, ["First", "Second"])

        let reports = bench.http.spokenReports
        XCTAssertEqual(reports.map { $0.url?.path() }, Array(repeating: "/api/v1/cooks/cook-1/spoken", count: 2))
        XCTAssertEqual(reports.first?.value(forHTTPHeaderField: "Authorization"), "Bearer example-token")
        let body = try JSONDecoder().decode(JSONValue.self, from: XCTUnwrap(reports.first?.httpBody))
        XCTAssertEqual(body, try json(#"{"alertId":"a","device":"phone"}"#))
    }

    func testSaysNothingWithoutAnActiveCook() async {
        let bench = Bench()
        bench.alerts.replace(with: bench.list([bench.alert("a", in: 60)]))
        await bench.time.advance(by: 120)
        XCTAssertEqual(bench.speech.said, [])
        XCTAssertEqual(bench.notifications.pending.count, 1, "the notification is left to do it")
    }

    func testACookStartedAfterTheListStillSpeaks() async throws {
        let bench = Bench()
        bench.alerts.replace(with: bench.list([bench.alert("a", in: 60)]))
        try bench.alerts.setCookActive(true)
        XCTAssertTrue(bench.presence.active)
        await bench.time.advance(by: 60)
        XCTAssertEqual(bench.speech.said.count, 1)
    }

    func testReplacingTheListDoesNotRepeatWhatWasSaid() async throws {
        let bench = Bench()
        let list = bench.list([bench.alert("a", in: 60), bench.alert("b", in: 300)])
        try bench.alerts.setCookActive(true)
        bench.alerts.replace(with: list)
        await bench.time.advance(by: 60)
        bench.alerts.replace(with: list)
        await bench.time.advance(by: 30)
        XCTAssertEqual(bench.speech.said.count, 1)
    }

    func testReplacingTheListInTheLastSecondStillSpeaksOnce() async throws {
        let bench = Bench()
        let list = bench.list([bench.alert("a", in: 60)])
        try bench.alerts.setCookActive(true)
        bench.alerts.replace(with: list)
        await bench.time.advance(by: 59.5)
        bench.alerts.replace(with: list)
        XCTAssertEqual(bench.notifications.sound(of: "a"), ScheduledAlert.Sound.none)
        await bench.time.advance(by: 5)
        XCTAssertEqual(bench.speech.said.count, 1)
    }

    func testAnAlertMovedLaterGetsItsSoundBack() async throws {
        let bench = Bench()
        try bench.alerts.setCookActive(true)
        bench.alerts.replace(with: bench.list([bench.alert("a", in: 60)]))
        await bench.time.advance(by: 59.5)
        bench.alerts.replace(with: bench.list([bench.alert("a", in: 600)]))
        await settle()
        XCTAssertNotEqual(bench.notifications.sound(of: "a"), ScheduledAlert.Sound.none)
        await bench.time.advance(by: 5)
        XCTAssertEqual(bench.speech.said, [])
    }

    func testDoesNotSpeakAnAlertItSleptThrough() async throws {
        let bench = Bench()
        try bench.alerts.setCookActive(true)
        bench.alerts.replace(with: bench.list([bench.alert("a", in: 60, speak: "Late"), bench.alert("b", in: 200, speak: "Next")]))
        await settle()
        await bench.time.jump(to: bench.time.now.addingTimeInterval(100))
        XCTAssertEqual(bench.speech.said, [])
        await bench.time.advance(by: 100)
        XCTAssertEqual(bench.speech.said, ["Next"])
    }

    func testSoundsTheNotificationWhenItCannotSpeak() async throws {
        let bench = Bench()
        bench.speech.works = false
        try bench.alerts.setCookActive(true)
        bench.alerts.replace(with: bench.list([bench.alert("a", in: 60)]))
        await bench.time.advance(by: 60)
        XCTAssertEqual(bench.notifications.shownNow.map(\.sound), [.standard])
        XCTAssertEqual(bench.http.spokenReports.count, 0)
    }

    func testAnOpenAppShowsTheSoundingNotificationAfterTheSilentOne() async throws {
        let bench = Bench()
        bench.speech.works = false
        bench.speech.holdNext = true
        try bench.alerts.setCookActive(true)
        bench.alerts.replace(with: bench.list([bench.alert("a", in: 60)]))
        await bench.time.advance(by: 60)
        XCTAssertTrue(bench.alerts.shouldShow("a"), "the silent one, while the app tries to speak")
        bench.speech.hold?.resume()
        await settle()
        XCTAssertEqual(bench.notifications.shownNow.count, 1)
        XCTAssertTrue(bench.alerts.shouldShow("a"), "the one that sounds instead")
    }

    func testDoesNotScheduleWhatAPushAlreadySaid() async throws {
        let bench = Bench()
        bench.http.status = 500
        try bench.alerts.setCookActive(true)
        await bench.alerts.received(PushPayload(cook: "cook-1", alertId: "a", speak: "Take it out"))
        let count = bench.alerts.replace(with: bench.list([bench.alert("a", in: 60), bench.alert("b", in: 90)]))
        XCTAssertEqual(count, 1)
        XCTAssertEqual(bench.notifications.pending.map(\.alert.alertId), ["b"])
    }

    func testOneSentenceAtATime() async throws {
        let bench = Bench()
        bench.speech.holdNext = true
        try bench.alerts.setCookActive(true)
        bench.alerts.replace(with: bench.list([bench.alert("a", in: 60, speak: "One"), bench.alert("b", in: 61, speak: "Two")]))
        await bench.time.advance(by: 70)
        XCTAssertEqual(bench.speech.said, ["One"])
        bench.speech.hold?.resume()
        await settle()
        XCTAssertEqual(bench.speech.said, ["One", "Two"])
    }

    func testEndingTheCookClearsEverything() async throws {
        let bench = Bench()
        try bench.alerts.setCookActive(true)
        bench.alerts.replace(with: bench.list([bench.alert("a", in: 60)]))
        try bench.alerts.setCookActive(false)
        XCTAssertEqual(bench.notifications.pending, [])
        XCTAssertFalse(bench.presence.active)
        await bench.time.advance(by: 120)
        XCTAssertEqual(bench.speech.said, [])
    }

    func testShowsAnAlertOnceWhenItArrivesTwice() async {
        let bench = Bench()
        XCTAssertTrue(bench.alerts.shouldShow("a"))
        XCTAssertFalse(bench.alerts.shouldShow("a"))
        XCTAssertTrue(bench.alerts.shouldShow("b"))
    }
}
