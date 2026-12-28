import XCTest

@testable import CookingAssistant

@MainActor
final class KeychainSessionTests: XCTestCase {
    func testKeepsReplacesAndForgetsTheToken() async throws {
        let name = "test-\(UUID().uuidString)"
        let session = KeychainSession(service: name)
        XCTAssertNil(session.token())
        try session.store("example-one")
        try session.store("example-two")
        XCTAssertEqual(KeychainSession(service: name).token(), "example-two")
        try session.store(nil)
        XCTAssertNil(session.token())
        try session.store(nil)
    }
}
