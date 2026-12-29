import Foundation
import XCTest

@testable import FrameKit

final class ShareInboxTests: XCTestCase {
    private let folder = FileManager.default.temporaryDirectory
        .appending(path: "shares-\(UUID().uuidString)")

    override func tearDown() {
        try? FileManager.default.removeItem(at: folder)
    }

    func testGivesBackEachItemOnceOldestFirst() throws {
        let start = Date(timeIntervalSince1970: 1_800_000_000)
        try ShareInbox(folder: folder).add(.photo(Data([0xFF, 0xD8])), at: start.addingTimeInterval(1))
        try ShareInbox(folder: folder).add(.text("https://example.com/crème"), at: start)

        let inbox = ShareInbox(folder: folder)
        XCTAssertEqual(inbox.count, 2)
        XCTAssertEqual(try inbox.take(), .text("https://example.com/crème"))
        XCTAssertEqual(try inbox.take(), .photo(Data([0xFF, 0xD8])))
        XCTAssertNil(try inbox.take())
    }

    func testNothingSharedYetIsNotAnError() throws {
        let inbox = ShareInbox(folder: folder)
        XCTAssertEqual(inbox.count, 0)
        XCTAssertNil(try inbox.take())
    }

    func testAnItemThatCannotBeReadDoesNotBlockTheNext() throws {
        let inbox = ShareInbox(folder: folder)
        try inbox.add(.text("https://example.com/"))
        try Data([0xFF, 0xFE, 0xFF]).write(to: folder.appending(path: "0-damaged.txt"))
        XCTAssertEqual(try inbox.take(), .text("https://example.com/"))
        XCTAssertEqual(inbox.count, 0)
    }
}
