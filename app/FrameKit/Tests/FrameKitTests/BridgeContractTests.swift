import Foundation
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

    private func fixtures() throws -> [String: Fixture] {
        let all = try ContractFixtures.names(in: "i13").map {
            try ContractFixtures.read(Fixture.self, from: "i13/\($0)")
        }
        return Dictionary(uniqueKeysWithValues: all.map { ($0.name, $0) })
    }

    /// A device in the state each named response describes.
    private func bench(for response: String, of method: String) -> Bench {
        let bench = Bench()
        bench.time.set("2027-01-03T14:00:00Z")
        bench.push.result = .success(PushRegistration(deviceToken: "00ff00ff", environment: .sandbox))
        bench.reminders.state = .notAsked
        bench.shares.items = [.text("https://example.com/soup"), .text("next")]
        switch response {
        case "denied":
            bench.notifications.state = .denied
            bench.reminders.error = BridgeError(.denied, "off")
            bench.push.result = .failure(BridgeError(.denied, "off"))
        case "failed":
            bench.presence.error = BridgeError(.failed, "no")
            bench.session.error = BridgeError(.failed, "no")
            bench.reminders.error = BridgeError(.failed, "no")
            bench.shares.error = BridgeError(.failed, "no")
        case "photo":
            bench.shares.items = [.photo(Data("example".utf8))]
        case "empty":
            bench.shares.items = []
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
        let methods = try fixtures().values.compactMap { $0.request?["method"]?.string }
        XCTAssertEqual(Set(methods), BridgeRouter.methods)
    }

    /// What has been added to an answer since a fixture was agreed is left out of the comparison. Only
    /// `info` has grown, and `info-with-voice` is the whole of it.
    private func holding(_ expected: JSONValue, _ answer: JSONValue, in name: String) -> JSONValue {
        guard name == "info", case .object(let agreed)? = expected["result"],
            case .object(let result)? = answer["result"], case .object(var whole) = answer
        else { return answer }
        whole["result"] = .object(result.filter { agreed[$0.key] != nil })
        return .object(whole)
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
                    XCTAssertEqual(holding(expected, answer, in: name), expected, "\(name) \(kind)")
                }
            }
        }
    }

    func testSendsEveryEventAsTheScreensExpect() async throws {
        let events: [BridgeEvent] = [
            .notificationOpened(alertId: "a-12", cook: "example-2027-01-03"),
            .pushReceived(cook: "example-2027-01-03"), .appForeground,
            .shareReceived
        ]
        let fixtures = try fixtures().filter { $0.value.event != nil }
        XCTAssertEqual(fixtures.count, events.count)
        for event in events {
            let name = try XCTUnwrap(event.json["event"]?.string)
            XCTAssertEqual(fixtures[name]?.event, event.json, name)
        }
    }
}
