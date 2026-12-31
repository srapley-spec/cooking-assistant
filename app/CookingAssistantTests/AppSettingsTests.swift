import AVFoundation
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

    func testTheSilentSoundCanBePlayed() async throws {
        XCTAssertEqual(try AVAudioPlayer(data: SilentSound.wav).duration, 1, accuracy: 0.01)
    }

    func testTheChimeCanBePlayed() async throws {
        XCTAssertEqual(try AVAudioPlayer(data: Chime.wav).duration, 1.25, accuracy: 0.01)
    }

    func testTheVoiceIsOffUntilTurnedOnAndThenKept() async throws {
        let name = "test-\(UUID().uuidString)"
        let store = try XCTUnwrap(UserDefaults(suiteName: name))
        addTeardownBlock { UserDefaults().removePersistentDomain(forName: name) }
        XCTAssertFalse(VoiceSetting(store: store).isAloud())
        VoiceSetting(store: store).setAloud(true)
        XCTAssertTrue(VoiceSetting(store: store).isAloud())
    }
}
