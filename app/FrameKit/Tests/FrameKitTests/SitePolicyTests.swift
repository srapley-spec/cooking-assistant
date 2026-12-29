import XCTest

@testable import FrameKit

final class SitePolicyTests: XCTestCase {
    private let policy = SitePolicy(host: "site.example")

    func testOnlyTheSiteItselfIsShownAndAnswered() throws {
        let policy = try XCTUnwrap(policy)
        for address in ["https://site.example/", "https://SITE.example/cook?x=1#y", "https://site.example:443/"] {
            XCTAssertTrue(policy.isSite(try XCTUnwrap(URL(string: address))), address)
        }
        let others = [
            "http://site.example/", "https://site.example:8443/", "https://a.site.example/", "https://example/",
            "https://site.example.evil.example/", "https://site.example@evil.example/", "about:blank",
            "data:text/html,hello", "file:///site.example"
        ]
        for address in others {
            let url = try XCTUnwrap(URL(string: address))
            XCTAssertFalse(policy.isSite(url), address)
            XCTAssertEqual(policy.decision(for: url, inMainFrame: true), .openOutside, address)
            XCTAssertEqual(policy.decision(for: url, inMainFrame: false), .refuse, address)
        }
    }

    func testTellsAnotherPageFromAnotherPlaceInTheSameOne() throws {
        let policy = try XCTUnwrap(policy)
        let shown = try XCTUnwrap(URL(string: "https://site.example/join/#one"))
        let same = ["https://site.example/join/#two", "https://site.example/join/"]
        for address in same {
            XCTAssertTrue(policy.isSamePage(try XCTUnwrap(URL(string: address)), as: shown), address)
        }
        for address in ["https://site.example/", "https://site.example/join/?x=1#one"] {
            XCTAssertFalse(policy.isSamePage(try XCTUnwrap(URL(string: address)), as: shown), address)
        }
        XCTAssertFalse(policy.isSamePage(shown, as: nil))
    }

    func testReadsTheOriginTheWayWebKitReportsIt() throws {
        let policy = try XCTUnwrap(policy)
        XCTAssertTrue(policy.isSite(scheme: "https", host: "site.example", port: 0))
        XCTAssertFalse(policy.isSite(scheme: "", host: "", port: 0))
        XCTAssertFalse(policy.isSite(scheme: nil, host: nil, port: nil))
    }

    func testRefusesAHostThatIsNotOne() {
        for host in ["", "site.example/path", "user@site.example", "site.example:80", "$(SITE_HOST)"] {
            XCTAssertNil(SitePolicy(host: host), host)
        }
    }
}
