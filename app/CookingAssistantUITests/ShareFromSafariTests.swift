import XCTest

/// Shares a page from the real Safari through the real share sheet.
@MainActor
final class ShareFromSafariTests: XCTestCase {
    private static let patience: TimeInterval = 30
    private let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")

    func testAPageSharedFromSafariIsKeptForTheApp() async throws {
        // Installs the app, and with it the extension.
        let app = XCUIApplication()
        app.launch()
        let appName = app.label

        let page = try InventedPage(title: "Invented page")
        defer { page.stop() }
        let served = await page.start()
        safari.launch()
        safari.open(try XCTUnwrap(served))
        try await find(safari.staticTexts["Invented page"])

        try await openShareSheet()
        let ours = safari.cells.matching(NSPredicate(format: "label == %@", appName)).firstMatch
        try await find(ours)
        tap(ours)
        try await find(safari.staticTexts["Ready to add"])
        tap(safari.buttons["Done"].firstMatch)
    }

    /// Where there is little room, Safari keeps Share in a menu.
    private func openShareSheet() async throws {
        let share = safari.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Share'")).firstMatch
        if !share.waitForExistence(timeout: 5) {
            let more = safari.buttons.matching(
                NSPredicate(format: "label == 'More' OR identifier == 'MoreMenuButton'")).firstMatch
            try await find(more)
            tap(more)
        }
        try await find(share)
        tap(share)
    }

    /// Taps the middle of where it is drawn. Safari's floating buttons do not give a point to tap.
    private func tap(_ element: XCUIElement) {
        element.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
    }

    private func find(_ element: XCUIElement) async throws {
        guard element.waitForExistence(timeout: Self.patience) else {
            throw NotOnScreen(description: "\(element) is not in:\n\(safari.debugDescription)")
        }
    }

    private struct NotOnScreen: Error, CustomStringConvertible {
        let description: String
    }
}
