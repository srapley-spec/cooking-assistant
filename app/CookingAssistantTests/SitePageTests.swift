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

    func testDoesNotAnswerAFrameInsideThePage() async throws {
        let page = Frame(settings: settings).page
        let inner = Self.page.replacingOccurrences(of: "\"", with: "&quot;")
            .replacingOccurrences(of: "receive: message => window", with: "receive: message => window.top")
        let outer = "\(Self.page)<iframe srcdoc=\"\(inner)\" onload=\"window.innerLoaded = true\"></iframe>"
        page.webView.loadHTMLString(outer, baseURL: settings.site.site)
        _ = try await value(of: "window.innerLoaded && received[0]?.id", in: page)
        // The page asks again after its inner frame did, so by now any answer to that would be here.
        _ = try await page.webView.evaluateJavaScript("ask('last', 'info'); 0")
        _ = try await value(of: "received.some(message => message.id === 'last')", in: page)
        let count = try await page.webView.evaluateJavaScript("received.length")
        XCTAssertEqual(count as? Int, 2)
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
