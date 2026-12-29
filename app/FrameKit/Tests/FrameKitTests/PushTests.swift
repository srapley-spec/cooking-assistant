import XCTest

@testable import FrameKit

@MainActor
final class PushTests: XCTestCase {
    private func serve(_ bench: Bench, _ ids: [(String, TimeInterval)], speak: String = "Baste it") {
        let alerts = ids.map { id, seconds in
            let at = bench.time.now.addingTimeInterval(seconds).formatted(.iso8601)
            return #"{"alertId":"\#(id)","at":"\#(at)","title":"T","body":"B","speak":"\#(speak)","extra":1}"#
        }
        bench.http.status = 200
        bench.http.body = Data(#"{"v":1,"cook":"cook-1","alerts":[\#(alerts.joined(separator: ","))]}"#.utf8)
    }

    func testAPushRefetchesTheAlertsWithTheDevicesOwnSignIn() async {
        let bench = Bench()
        serve(bench, [("a", 60), ("b", 90)])
        await bench.alerts.received(PushPayload(cook: "cook-1"))
        XCTAssertEqual(bench.notifications.pending.map(\.alert.alertId), ["a", "b"])
        let request = bench.http.requests.first
        XCTAssertEqual(request?.url?.absoluteString, "https://site.example/api/v1/cooks/active/alerts")
        XCTAssertEqual(request?.httpMethod, "GET")
        XCTAssertEqual(request?.value(forHTTPHeaderField: "Authorization"), "Bearer example-token")
    }

    func testAPushedAlertIsSpokenOnceDuringACookHere() async throws {
        let bench = Bench()
        bench.http.status = 500
        try bench.alerts.setCookActive(true)
        let push = PushPayload(cook: "cook-1", alertId: "p", speak: "Take it out")
        await bench.alerts.received(push)
        await bench.alerts.received(push)
        await settle()
        XCTAssertEqual(bench.speech.said, ["Take it out"])
        XCTAssertEqual(bench.http.spokenReports.count, 1)
    }

    func testAPushedAlertIsNotSpokenWithoutACookHere() async {
        let bench = Bench()
        await bench.alerts.received(PushPayload(cook: "cook-1", alertId: "p", speak: "Take it out"))
        await settle()
        XCTAssertEqual(bench.speech.said, [])
    }

    func testKeepsTheScheduleWhenTheServerCannotBeReachedOrMakesNoSense() async {
        let bench = Bench()
        bench.alerts.replace(with: bench.list([bench.alert("a", in: 60)]))
        bench.http.fails = true
        await bench.alerts.refresh()
        XCTAssertEqual(bench.notifications.pending.count, 1)
        bench.http.fails = false
        for (status, body) in [(500, ""), (200, "not json"), (200, #"{"v":2,"cook":"c","alerts":[]}"#)] {
            bench.http.status = status
            bench.http.body = Data(body.utf8)
            await bench.alerts.refresh()
            XCTAssertEqual(bench.notifications.pending.count, 1, "\(status) \(body)")
        }
    }

    func testClearsTheScheduleWhenThereIsNoCookOrNoSignIn() async throws {
        for status in [204, 401] {
            let bench = Bench()
            try bench.alerts.setCookActive(true)
            bench.alerts.replace(with: bench.list([bench.alert("a", in: 60)]))
            bench.http.status = status
            await bench.alerts.refresh()
            XCTAssertEqual(bench.notifications.pending, [], "\(status)")
            XCTAssertFalse(bench.presence.active, "\(status)")
        }
        let bench = Bench()
        bench.session.value = nil
        bench.alerts.replace(with: bench.list([bench.alert("a", in: 60)]))
        await bench.alerts.refresh()
        XCTAssertEqual(bench.notifications.pending, [])
        XCTAssertEqual(bench.http.requests.count, 0)
    }

    func testASlowAnswerDoesNotOverwriteANewerList() async {
        let bench = Bench()
        serve(bench, [("stale", 60)])
        bench.http.holdNext = true
        let slow = Task { await bench.alerts.refresh() }
        await settle()
        bench.alerts.replace(with: bench.list([bench.alert("fresh", in: 60)]))
        bench.http.hold?.resume()
        await slow.value
        XCTAssertEqual(bench.notifications.pending.map(\.alert.alertId), ["fresh"])
    }

    func testAnOlderNoCookAnswerDoesNotEndACookJustStarted() async throws {
        let bench = Bench()
        bench.http.holdNext = true
        let slow = Task { await bench.alerts.refresh() }
        await settle()
        try bench.alerts.setCookActive(true)
        bench.http.hold?.resume()
        await slow.value
        XCTAssertTrue(bench.presence.active)
    }

    func testReadsOnlyPushesItUnderstands() async throws {
        XCTAssertEqual(
            PushPayload(try json(#"{"aps":{},"v":1,"cook":"c","alertId":"a","speak":null,"new":2}"#)),
            PushPayload(cook: "c", alertId: "a"))
        XCTAssertNil(PushPayload(try json(#"{"aps":{},"v":2,"cook":"c"}"#)))
        XCTAssertNil(PushPayload(try json(#"{"aps":{},"v":1}"#)))
    }
}
