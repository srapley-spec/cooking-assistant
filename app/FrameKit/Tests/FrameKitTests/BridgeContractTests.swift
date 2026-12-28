import XCTest

@testable import FrameKit

/// Runs the fixtures the web screens are tested against, so both sides agree on every message.
@MainActor
final class BridgeContractTests: XCTestCase {
    private struct Fixture: Decodable {
        let name: String
        let request: JSONValue?
        let responses: [String: JSONValue]?
        let event: JSONValue?
    }

    private static let folder = URL(filePath: #filePath)
        .deletingLastPathComponent().appending(path: "../../../../tests/contracts/i13").standardized

    private func fixtures() throws -> [String: Fixture] {
        let files = try FileManager.default.contentsOfDirectory(at: Self.folder, includingPropertiesForKeys: nil)
            .filter { $0.pathExtension == "json" }
        let all = try files.map { try JSONDecoder().decode(Fixture.self, from: Data(contentsOf: $0)) }
        return Dictionary(uniqueKeysWithValues: all.map { ($0.name, $0) })
    }

    /// A device in the state each named response describes.
    private func bench(for response: String, of method: String) -> Bench {
        let bench = Bench()
        bench.time.set("2027-01-03T14:00:00Z")
        bench.push.result = .success(PushRegistration(deviceToken: "00ff00ff", environment: .sandbox))
        bench.reminders.state = .notAsked
        switch response {
        case "denied":
            bench.notifications.state = .denied
            bench.reminders.error = BridgeError(.denied, "off")
            bench.push.result = .failure(BridgeError(.denied, "off"))
        case "failed":
            bench.presence.error = BridgeError(.failed, "no")
            bench.session.error = BridgeError(.failed, "no")
            bench.reminders.error = BridgeError(.failed, "no")
        case "unavailable":
            bench.push.result = .failure(BridgeError(.unavailable, "no"))
        case "interrupted":
            bench.speech.works = false
        case "notInstalled":
            bench.links.canOpen = false
        default:
            break
        }
        return bench
    }

    func testEveryMethodHasAFixtureAndEveryFixtureAMethod() async throws {
        let methods = try fixtures().values.filter { $0.request != nil }.map(\.name)
        XCTAssertEqual(Set(methods), BridgeRouter.methods)
    }

    func testAnswersEveryFixtureAsTheScreensExpect() async throws {
        // Answers no state of this frame produces: it would have to be an older frame, a different
        // request, or (for speak) a failure this frame reports as spoke: false.
        let notOurs = ["unsupported", "invalid"]
        for (name, fixture) in try fixtures() {
            guard let request = fixture.request, let responses = fixture.responses else { continue }
            for (kind, expected) in responses where !notOurs.contains(kind) && (name, kind) != ("speak", "failed") {
                let reply = await bench(for: kind, of: name).router.answer(request)
                let answer = try XCTUnwrap(reply?.json, "\(name) \(kind)")
                if let error = expected["error"] {
                    XCTAssertEqual(answer["error"]?["code"], error["code"], "\(name) \(kind)")
                    XCTAssertNil(answer["result"], "\(name) \(kind)")
                } else {
                    XCTAssertEqual(answer, expected, "\(name) \(kind)")
                }
            }
        }
    }

    func testSendsEveryEventAsTheScreensExpect() async throws {
        let events: [BridgeEvent] = [
            .notificationOpened(alertId: "a-12", cook: "example-2027-01-03"),
            .pushReceived(cook: "example-2027-01-03"), .appForeground
        ]
        let fixtures = try fixtures().filter { $0.value.event != nil }
        XCTAssertEqual(fixtures.count, events.count)
        for event in events {
            let name = try XCTUnwrap(event.json["event"]?.string)
            XCTAssertEqual(fixtures[name]?.event, event.json, name)
        }
    }
}
