import FrameKit
import WebKit
import XCTest

@testable import CookingAssistant

/// The bridge through a real web view, with a page made up here instead of the site.
@MainActor
final class SitePageTests: XCTestCase {
    private static let page = """
        <script>
        window.received = [];
        window.__bridge = { receive: message => window.received.push(message) };
        window.ask = (id, method) =>
          window.webkit.messageHandlers.bridge.postMessage({ v: 1, id, method, params: {} });
        ask("first", "info");
        </script>
        """

    private let settings = AppSettings(bundle: .main)

    func testAnswersAPageOfTheSite() async throws {
        let page = Frame(settings: settings).page
        page.webView.loadHTMLString(Self.page, baseURL: settings.site.site)
        let version = try await value(of: "received[0]?.id === 'first' && received[0].result.bridge", in: page)
        XCTAssertEqual(version as? Int, bridgeVersion)
        XCTAssertEqual(page.state, .shown)
    }

    func testHoldsAnEventUntilThePageIsReady() async throws {
        let frame = Frame(settings: settings)
        frame.cameToForeground()
        frame.page.webView.loadHTMLString(Self.page, baseURL: settings.site.site)
        _ = try await value(of: "received[0]?.id", in: frame.page)
        _ = try await frame.page.webView.evaluateJavaScript("ask('second', 'ready'); 0")
        let name = try await value(of: "received.find(message => message.event)?.event", in: frame.page)
        XCTAssertEqual(name as? String, "app.foreground")
    }

    func testTellsThePageThatSomethingWasShared() async throws {
        let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        addTeardownBlock { try? FileManager.default.removeItem(at: folder) }
        let inbox = ShareInbox(folder: folder)
        try inbox.add(.text("https://example.com/soup"))
        let frame = Frame(settings: settings, shares: SharedWithApp(inbox: inbox))
        frame.cameToForeground()
        frame.page.webView.loadHTMLString(Self.page, baseURL: settings.site.site)
        _ = try await value(of: "received[0]?.id", in: frame.page)
        _ = try await frame.page.webView.evaluateJavaScript("ask('second', 'ready'); 0")
        _ = try await value(of: "received.some(message => message.event === 'share.received')", in: frame.page)
        _ = try await frame.page.webView.evaluateJavaScript("ask('third', 'share.take'); 0")
        let text = try await value(
            of: "received.find(message => message.id === 'third')?.result.text", in: frame.page)
        XCTAssertEqual(text as? String, "https://example.com/soup")
        XCTAssertEqual(inbox.count, 0)
    }

    func testDoesNotAnswerAFrameInsideThePage() async throws {
        let page = Frame(settings: settings).page
        page.webView.loadHTMLString(Self.page, baseURL: settings.site.site)
        _ = try await value(of: "received[0]?.id", in: page)
        let asked = try await page.webView.evaluateJavaScript(
            """
            const inner = document.createElement("iframe");
            document.documentElement.append(inner);
            inner.contentWindow.webkit.messageHandlers.bridge.postMessage(
              { v: 1, id: "inner", method: "info", params: {} });
            ask("last", "info");
            true
            """)
        XCTAssertEqual(asked as? Bool, true)
        // "last" was asked after "inner", so any answer to "inner" would be here first.
        _ = try await value(of: "received.some(message => message.id === 'last')", in: page)
        let ids = try await page.webView.evaluateJavaScript("received.map(message => message.id)")
        XCTAssertEqual(ids as? [String], ["first", "last"])
    }

    func testDoesNotShowAPageFromElsewhere() async throws {
        let page = Frame(settings: settings).page
        page.webView.loadHTMLString(Self.page, baseURL: nil)
        try await Task.sleep(for: .seconds(2))
        XCTAssertEqual(page.state, .loading)
    }

    func testALinkOfTheSiteIsLoadedAndNotReplacedByTheFirstPage() throws {
        let page = Frame(settings: settings).page
        let link = try XCTUnwrap(URL(string: "join/#example", relativeTo: settings.site.site)).absoluteURL
        page.open(link)
        page.loadIfEmpty()
        XCTAssertEqual(page.webView.url, link)
        page.load()
        XCTAssertEqual(page.webView.url, link)
    }

    func testALinkFromElsewhereOpensNothing() throws {
        let page = Frame(settings: settings).page
        page.open(try XCTUnwrap(URL(string: "https://elsewhere.example/join/#example")))
        XCTAssertNil(page.webView.url)
    }

    func testAnInviteIsNotOpenedAgainOnceItWasShown() async throws {
        let page = Frame(settings: settings).page
        page.open(settings.site.site.appending(path: "join/"))
        page.webView.loadHTMLString(Self.page, baseURL: settings.site.site)
        _ = try await value(of: "received[0]?.id", in: page)
        while page.state != .shown { try await Task.sleep(for: .milliseconds(100)) }
        page.load()
        XCTAssertEqual(page.webView.url, settings.site.site)
    }

    /// Waits until the expression is something other than nothing or false.
    private func value(of expression: String, in page: SitePage) async throws -> Any {
        for _ in 0..<100 {
            let found = try? await page.webView.evaluateJavaScript("(\(expression)) || null")
            if let found, !(found is NSNull) { return found }
            try await Task.sleep(for: .milliseconds(100))
        }
        throw Failure.neverHappened(expression)
    }

    private enum Failure: Error {
        case neverHappened(String)
    }
}
