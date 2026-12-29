import XCTest

@testable import CookingAssistant

/// Checks that the values in app/Config reach the running app.
@MainActor
final class AppSettingsTests: XCTestCase {
    func testReadsTheSettingsBuiltIntoTheApp() async throws {
        let settings = AppSettings(bundle: .main)
        XCTAssertEqual(settings.site.site.scheme, "https")
        XCTAssertEqual(settings.pushEnvironment, .sandbox)
        XCTAssertNotNil(settings.appVersion.range(of: #"^[0-9.]+ \([0-9]+\)$"#, options: .regularExpression))
        for scheme in try XCTUnwrap(Bundle.main.object(forInfoDictionaryKey: "FrameExternalAppSchemes") as? [String]) {
            XCTAssertNotNil(settings.externalLinks.url(from: "\(scheme)://"), scheme)
        }
    }

    /// iOS lets a page keep itself for offline use only when its host is on this list.
    func testTheSiteIsAnAppBoundDomain() async throws {
        let domains = Bundle.main.object(forInfoDictionaryKey: "WKAppBoundDomains") as? [String]
        XCTAssertEqual(domains, [try XCTUnwrap(AppSettings(bundle: .main).site.site.host())])
    }

    /// Apple's review objects to playing silence to keep running, so the app never asks to play in the background (D315).
    func testTheAppRunsInTheBackgroundOnlyForAPush() async throws {
        let modes = Bundle.main.object(forInfoDictionaryKey: "UIBackgroundModes") as? [String]
        XCTAssertEqual(modes, ["remote-notification"])
    }
}
