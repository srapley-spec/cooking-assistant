import FrameKit
import UIKit
import UniformTypeIdentifiers
import XCTest

@testable import CookingAssistant

/// What the share extension keeps, from the forms in which other apps share.
@MainActor
final class SharedItemsTests: XCTestCase {
    private let reader = SharedItemReader(photo: SharedPhoto(longestSide: 100, quality: 0.8))

    private func picture(width: Int, height: Int) throws -> URL {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let png = UIGraphicsImageRenderer(size: CGSize(width: width, height: height), format: format)
            .pngData { context in
                UIColor.orange.setFill()
                context.fill(CGRect(x: 0, y: 0, width: width, height: height))
            }
        let file = FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString).png")
        try png.write(to: file)
        addTeardownBlock { try? FileManager.default.removeItem(at: file) }
        return file
    }

    func testAPageIsKeptAsItsLinkEvenWithAPictureAndATitle() async throws {
        let link = try XCTUnwrap(URL(string: "https://example.com/soup?serves=4"))
        let item = await reader.read([
            NSItemProvider(object: "Invented page" as NSString),
            try XCTUnwrap(NSItemProvider(contentsOf: try picture(width: 10, height: 10))),
            NSItemProvider(object: link as NSURL)
        ])
        XCTAssertEqual(item, .text("https://example.com/soup?serves=4"))
    }

    func testAPhotoIsKeptAsASmallerJPEG() async throws {
        let provider = try XCTUnwrap(NSItemProvider(contentsOf: try picture(width: 400, height: 200)))
        guard case .photo(let jpeg)? = await reader.read([provider]) else {
            return XCTFail("no photo was read")
        }
        XCTAssertEqual(jpeg.prefix(2), Data([0xFF, 0xD8]))
        XCTAssertEqual(try XCTUnwrap(UIImage(data: jpeg)).size, CGSize(width: 100, height: 50))
    }

    func testWordsAreKeptAndNothingIsNot() async {
        let words = await reader.read([NSItemProvider(object: "Two leeks, one onion" as NSString)])
        XCTAssertEqual(words, .text("Two leeks, one onion"))
        let blank = await reader.read([NSItemProvider(object: " \n" as NSString)])
        XCTAssertNil(blank)
        let none = await reader.read([])
        XCTAssertNil(none)
    }

    /// The extension is a separate program, so the folder must be one that both are signed for.
    func testTheAppCarriesAnExtensionThatSharesItsFolder() async throws {
        XCTAssertNotNil(ShareSettings(bundle: .main).inbox, "the app is not signed for its group")
        let plugIns = try XCTUnwrap(Bundle.main.builtInPlugInsURL)
        let appex = try XCTUnwrap(Bundle(url: plugIns.appending(path: "ShareExtension.appex")))
        let key = "FrameAppGroup"
        XCTAssertEqual(
            appex.object(forInfoDictionaryKey: key) as? String,
            try XCTUnwrap(Bundle.main.object(forInfoDictionaryKey: key) as? String))
        XCTAssertEqual(appex.bundleIdentifier, "\(try XCTUnwrap(Bundle.main.bundleIdentifier)).share")
    }
}
