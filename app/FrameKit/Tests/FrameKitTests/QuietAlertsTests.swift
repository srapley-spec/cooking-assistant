import XCTest

@testable import FrameKit

/// With the voice turned off, every alert still comes, with a sound and no words.
@MainActor
final class QuietAlertsTests: XCTestCase {
    private func quietBench() throws -> Bench {
        let bench = Bench()
        bench.voice.aloud = false
        try bench.alerts.setCookActive(true)
        return bench
    }

    func testATimerMakesASoundAndSaysNothing() async throws {
        let bench = try quietBench()
        bench.alerts.replace(with: bench.list([bench.alert("a", in: 60), bench.alert("b", in: 120)]))
        await bench.time.advance(by: 59.5)
        XCTAssertEqual(bench.notifications.sound(of: "a"), ScheduledAlert.Sound.none, "heard once, not twice")
        XCTAssertEqual(bench.notifications.sound(of: "b"), .standard, "in case iOS stops the app")
        await bench.time.advance(by: 0.5)
        XCTAssertEqual(bench.speech.chimes, 1)
        await bench.time.advance(by: 600)
        XCTAssertEqual(bench.speech.chimes, 2)
        XCTAssertEqual(bench.speech.said, [])
        XCTAssertEqual(bench.http.spokenReports.count, 0)
    }

    func testAPushedAlertSuchAsAProbeMakesASoundAndSaysNothing() async throws {
        let bench = try quietBench()
        await bench.alerts.received(PushPayload(cook: "cook-1", alertId: "a", speak: "Take it out"))
        await settle()
        XCTAssertEqual(bench.speech.chimes, 1)
        XCTAssertEqual(bench.speech.said, [])
    }

    func testTheNotificationSoundsWhenTheAppCannot() async throws {
        let bench = try quietBench()
        bench.speech.works = false
        bench.alerts.replace(with: bench.list([bench.alert("a", in: 60)]))
        await bench.time.advance(by: 60)
        XCTAssertEqual(bench.notifications.shownNow.map(\.sound), [.standard])
    }

    func testTurningItOffOrOnDuringACookCountsForWhatIsAlreadyScheduled() async throws {
        let bench = Bench()
        try bench.alerts.setCookActive(true)
        bench.alerts.replace(
            with: bench.list([bench.alert("a", in: 60, speak: "One"), bench.alert("b", in: 120, speak: "Two")]))
        await settle()
        XCTAssertEqual(bench.notifications.sound(of: "b"), .file("Two.caf"))
        _ = try await bench.result("alerts.aloud", #"{"on":false}"#)
        XCTAssertEqual(bench.notifications.sound(of: "b"), .standard)
        await bench.time.advance(by: 60)
        XCTAssertEqual(bench.speech.chimes, 1)
        _ = try await bench.result("alerts.aloud", #"{"on":true}"#)
        await settle()
        XCTAssertEqual(bench.notifications.sound(of: "b"), .file("Two.caf"))
        await bench.time.advance(by: 60)
        XCTAssertEqual(bench.speech.said, ["Two"])
    }

    func testASentenceAskedForIsStillSaid() async throws {
        let bench = try quietBench()
        _ = try await bench.result("speak", #"{"id":"1","text":"Next, the peas"}"#)
        XCTAssertEqual(bench.speech.said, ["Next, the peas"])
    }
}
