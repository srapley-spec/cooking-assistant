import XCTest

@testable import FrameKit

@MainActor
final class BridgeRouterTests: XCTestCase {
    func testInfoSaysWhatThisAppCanDo() async throws {
        let bench = Bench()
        bench.notifications.state = .notAsked
        bench.reminders.state = .denied
        let info = try await bench.result("info")
        XCTAssertEqual(
            info,
            try json(#"{"bridge":1,"app":"1.0 (12)","device":"phone","notifications":"not-asked","reminders":"denied","aloud":true}"#))
    }

    func testRefusesWhatItDoesNotKnow() async throws {
        let bench = Bench()
        let unknownMethod = try await bench.error("oven.on")
        XCTAssertEqual(unknownMethod, .unsupported)
        let unknownVersion = try await bench.error("info", v: 2)
        XCTAssertEqual(unknownVersion, .unsupported)
        for message in [#"{"v":1,"method":"info"}"#, #"{"v":1,"id":3,"method":"info"}"#, #""info""#, "null"] {
            let reply = await bench.router.answer(try json(message))
            XCTAssertNil(reply, message)
        }
    }

    func testParametersThatMakeNoSenseAreInvalid() async throws {
        let bench = Bench()
        bench.alerts.replace(with: bench.list([bench.alert("a", in: 60)]))
        let bad = [
            ("notify.schedule", "{}"),
            ("notify.schedule", #"{"cook":"c","alerts":[{"alertId":"a","at":"tomorrow","title":"T","body":"B"}]}"#),
            ("notify.schedule", #"{"cook":"c","alerts":[{"alertId":"a","at":"2027-01-03T14:00:00","title":"T","body":"B"}]}"#),
            ("speak", "{}"), ("speak", #"{"id":"1","text":" "}"#),
            ("alerts.aloud", "{}"), ("alerts.aloud", #"{"on":"no"}"#), ("cook.active", "{}"), ("cook.active", #"{"active":"yes"}"#),
            ("reminders.add", #"{"items":["x"]}"#), ("reminders.add", #"{"list":"Shopping","items":["x",""]}"#),
            ("openExternal", "{}"), ("session.set", "{}"), ("session.set", #"{"token":""}"#)
        ]
        for (method, params) in bad {
            let error = try await bench.error(method, params)
            XCTAssertEqual(error, .invalid, "\(method) \(params)")
        }
        XCTAssertEqual(bench.notifications.pending.count, 1, "a bad list leaves the good one alone")
        XCTAssertEqual(bench.session.value, "example-token")
    }

    func testSchedulesAlertsFromTheScreens() async throws {
        let bench = Bench()
        let times = [120, 60].map { bench.time.now.addingTimeInterval($0) }
        let whole = times[0].formatted(.iso8601)
        let split = times[1].formatted(Date.ISO8601FormatStyle(includingFractionalSeconds: true))
        let result = try await bench.result(
            "notify.schedule",
            """
            {"cook":"c","alerts":[
              {"alertId":"late","at":"\(whole)","title":"T","body":"B","speak":null},
              {"alertId":"soon","at":"\(split)","title":"T","body":"B","speak":"Now"}]}
            """)
        XCTAssertEqual(result, try json(#"{"scheduled":2}"#))
        XCTAssertEqual(bench.notifications.pending.map(\.alert.alertId), ["soon", "late"])
        let cleared = try await bench.result("notify.schedule", #"{"cook":"c","alerts":[]}"#)
        XCTAssertEqual(cleared, try json(#"{"scheduled":0}"#))
        XCTAssertEqual(bench.notifications.pending, [])
    }

    func testReadsTimesWithAnyOffset() async {
        XCTAssertEqual(Alert.date(from: "2027-07-03T15:00:00+01:00"), Alert.date(from: "2027-07-03T14:00:00Z"))
        XCTAssertEqual(Alert.date(from: "2027-07-03T15:00:00.000+01:00"), Alert.date(from: "2027-07-03T14:00:00Z"))
    }

    func testSaysNotificationsAreOffButStillSpeaks() async throws {
        let bench = Bench()
        bench.notifications.state = .denied
        try bench.alerts.setCookActive(true)
        let at = bench.time.now.addingTimeInterval(60).formatted(.iso8601)
        let error = try await bench.error(
            "notify.schedule",
            #"{"cook":"c","alerts":[{"alertId":"a","at":"\#(at)","title":"T","body":"B","speak":"Now"}]}"#)
        XCTAssertEqual(error, .denied)
        await bench.time.advance(by: 60)
        XCTAssertEqual(bench.speech.said, ["Now"])
    }

    func testPassesOnEachDeviceMethod() async throws {
        let bench = Bench()
        var result = try await bench.result("notify.requestPermission")
        XCTAssertEqual(result, try json(#"{"state":"allowed"}"#))
        result = try await bench.result("notify.register")
        XCTAssertEqual(result, try json(#"{"deviceToken":"abc123","environment":"production"}"#))
        result = try await bench.result("speak", #"{"id":"1","text":"Hello"}"#)
        XCTAssertEqual(result, try json(#"{"spoke":true}"#))
        result = try await bench.result("cook.active", #"{"active":true}"#)
        XCTAssertEqual(result, try json("{}"))
        XCTAssertTrue(bench.presence.active)
        result = try await bench.result("reminders.add", #"{"list":"Shopping","items":["1 kg example","2 samples"]}"#)
        XCTAssertEqual(result, try json(#"{"added":2}"#))
        XCTAssertEqual(bench.reminders.lists, ["Shopping": ["1 kg example", "2 samples"]])
    }

    func testPassesOnWhyTheDeviceRefused() async throws {
        let bench = Bench()
        bench.reminders.error = BridgeError(.denied, "No")
        bench.push.result = .failure(BridgeError(.unavailable, "No network"))
        let reminders = try await bench.error("reminders.add", #"{"list":"Shopping","items":["x"]}"#)
        XCTAssertEqual(reminders, .denied)
        let push = try await bench.error("notify.register")
        XCTAssertEqual(push, .unavailable)
    }

    func testOpensOnlyWebPagesAndNamedApps() async throws {
        let bench = Bench()
        for address in ["https://other.example/a?b=c", "http://old.example/recipe", "helper://new?q=hello"] {
            let result = try await bench.result("openExternal", #"{"url":"\#(address)"}"#)
            XCTAssertEqual(result, try json(#"{"opened":true}"#), address)
        }
        for address in ["http://", "javascript:alert(1)", "file:///etc/hosts", "tel:123", "https://", ""] {
            let error = try await bench.error("openExternal", #"{"url":"\#(address)"}"#)
            XCTAssertEqual(error, .invalid, address)
        }
        XCTAssertEqual(bench.links.opened.count, 3)
        bench.links.canOpen = false
        let result = try await bench.result("openExternal", #"{"url":"helper://new"}"#)
        XCTAssertEqual(result, try json(#"{"opened":false}"#))
    }

    func testSigningOutForgetsTheTokenAndTheAlerts() async throws {
        let bench = Bench()
        _ = try await bench.result("session.set", #"{"token":"new-example"}"#)
        XCTAssertEqual(bench.session.value, "new-example")
        bench.alerts.replace(with: bench.list([bench.alert("a", in: 60)]))
        _ = try await bench.result("session.set", #"{"token":null}"#)
        XCTAssertNil(bench.session.value)
        XCTAssertEqual(bench.notifications.pending, [])
    }

    func testTellsEveryPageWhileSomethingSharedIsWaiting() async throws {
        let bench = Bench()
        var received: [BridgeEvent] = []
        bench.events.deliver = { received.append($0) }
        bench.shares.items = [.text("https://example.com/soup")]
        for _ in 1...2 {
            _ = try await bench.result("ready")
            bench.events.pageWentAway()
        }
        XCTAssertEqual(received, [.shareReceived, .shareReceived])
        _ = try await bench.result("share.take")
        _ = try await bench.result("ready")
        XCTAssertEqual(received.count, 2)
    }

    func testHoldsEventsUntilThePageIsReady() async throws {
        let bench = Bench()
        var received: [BridgeEvent] = []
        bench.events.deliver = { received.append($0) }
        let opened = BridgeEvent.notificationOpened(alertId: "a", cook: "c")
        bench.events.send(opened)
        bench.events.send(.appForeground)
        bench.events.send(.appForeground)
        XCTAssertEqual(received, [])
        _ = try await bench.result("ready")
        XCTAssertEqual(received, [opened, .appForeground])
        bench.events.pageWentAway()
        bench.events.send(.pushReceived(cook: "c"))
        XCTAssertEqual(received.count, 2)
        _ = try await bench.result("ready")
        XCTAssertEqual(received.last, .pushReceived(cook: "c"))
    }
}
