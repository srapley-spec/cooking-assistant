import XCTest

@testable import FrameKit

/// Reads what the Worker really sends, from the fixtures the Worker's own tests check.
@MainActor
final class ServerContractTests: XCTestCase {
    private func bench(answering response: String) async throws -> Bench {
        let fixture = try ContractFixtures.read(JSONValue.self, from: "i2/cooks-active-alerts.json")
        let answer = try XCTUnwrap(fixture["responses"]?[response])
        let bench = Bench()
        bench.time.set("2027-01-03T12:00:00Z")
        bench.alerts.replace(with: bench.list([bench.alert("earlier", in: 60)]))
        bench.http.status = try XCTUnwrap(answer["status"]).decode(Int.self)
        bench.http.body = try answer["body"].map { try JSONEncoder().encode($0) } ?? Data()
        await bench.alerts.refresh()
        return bench
    }

    func testReadsTheNextAlerts() async throws {
        let fixture = try ContractFixtures.read(JSONValue.self, from: "i2/cooks-active-alerts.json")
        guard case .array(let sent)? = fixture["responses"]?["ok"]?["body"]?["alerts"] else {
            return XCTFail("The fixture has no alerts")
        }
        XCTAssertFalse(sent.isEmpty)
        let bench = try await bench(answering: "ok")
        let ids = bench.notifications.pending.map(\.alert.alertId)
        XCTAssertEqual(ids, sent.compactMap { $0["alertId"]?.string })
        XCTAssertEqual(bench.notifications.pending.first?.cook, "example-1")
    }

    func testClearsWhenThereIsNothingOrNoSignIn() async throws {
        for response in ["nothing", "unauthorised"] {
            let bench = try await bench(answering: response)
            XCTAssertEqual(bench.notifications.pending, [], response)
        }
    }

    func testReportsWhatWasSpokenAsTheWorkerExpects() async throws {
        let fixture = try ContractFixtures.read(JSONValue.self, from: "i2/cooks-spoken.json")
        let expected = try XCTUnwrap(fixture["request"]?["body"])
        let bench = Bench()
        bench.http.status = 500
        try bench.alerts.setCookActive(true)
        let alertId = try XCTUnwrap(expected["alertId"]?.string)
        await bench.alerts.received(PushPayload(cook: "example-1", alertId: alertId, speak: "Now"))
        await settle()
        let sent = try XCTUnwrap(bench.http.spokenReports.first?.httpBody)
        XCTAssertEqual(try JSONDecoder().decode(JSONValue.self, from: sent), expected)
    }

    func testReadsBothKindsOfPush() async throws {
        let fixture = try ContractFixtures.read(JSONValue.self, from: "i8/push.json")
        let alert = try XCTUnwrap(fixture["messages"]?["alert"]?["payload"])
        XCTAssertEqual(
            PushPayload(alert),
            PushPayload(
                cook: "example-1", alertId: "a-4a0cf8751431eb2f",
                speak: "Put the example vegetables on to steam."))
        let refresh = try XCTUnwrap(fixture["messages"]?["refresh"]?["payload"])
        XCTAssertEqual(PushPayload(refresh), PushPayload(cook: "example-1"))
    }
}
