import FrameKit
import Observation
import WebKit

/// The one web view, and the bridge between it and the device.
@MainActor
@Observable
final class SitePage: NSObject {
    enum State {
        case loading, shown, unreachable
    }

    private static let handlerName = "bridge"

    private(set) var state = State.loading

    @ObservationIgnored let webView: WKWebView
    @ObservationIgnored private let site: SitePolicy
    @ObservationIgnored private let externalLinks: ExternalLinkPolicy
    @ObservationIgnored private let links: any LinksPort
    @ObservationIgnored private let router: BridgeRouter
    @ObservationIgnored private let events: EventQueue

    init(
        site: SitePolicy, externalLinks: ExternalLinkPolicy, links: any LinksPort, router: BridgeRouter,
        events: EventQueue
    ) {
        self.site = site
        self.externalLinks = externalLinks
        self.links = links
        self.router = router
        self.events = events
        let configuration = WKWebViewConfiguration()
        // With the site named in WKAppBoundDomains, this is what lets it keep itself for offline use.
        configuration.limitsNavigationsToAppBoundDomains = true
        configuration.allowsInlineMediaPlayback = true
        webView = WKWebView(frame: .zero, configuration: configuration)
        super.init()
        configuration.userContentController.add(self, name: Self.handlerName)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        events.deliver = { [weak self] event in
            self?.send(event.json)
        }
    }

    func load() {
        state = .loading
        webView.load(URLRequest(url: site.site))
    }

    private func send(_ message: JSONValue) {
        webView.callAsyncJavaScript(
            "window.__bridge?.receive(message)", arguments: ["message": message.foundation], in: nil,
            in: .page)
    }

    private func failed(_ error: Error) {
        let error = error as NSError
        // Being replaced by another load, or stopped by the rules below, is not a failure to reach it.
        let wasStopped =
            (error.domain == NSURLErrorDomain && error.code == NSURLErrorCancelled)
            || error.domain == WKError.errorDomain || error.domain == "WebKitErrorDomain"
        if !wasStopped { state = .unreachable }
    }
}

extension SitePage: WKScriptMessageHandler {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        let origin = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame,
            site.isSite(scheme: origin.protocol, host: origin.host, port: origin.port),
            let json = JSONValue(foundation: message.body)
        else { return }
        Task {
            if let reply = await router.answer(json) { send(reply.json) }
        }
    }
}

extension SitePage: WKNavigationDelegate {
    func webView(
        _ webView: WKWebView, decidePolicyFor action: WKNavigationAction
    ) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .cancel }
        // No target frame means the page asked for a new window.
        switch site.decision(for: url, inMainFrame: action.targetFrame?.isMainFrame ?? true) {
        case .showHere:
            return .allow
        case .openOutside:
            await openOutside(url)
            return .cancel
        case .refuse:
            return .cancel
        }
    }

    func webView(
        _ webView: WKWebView, decidePolicyFor response: WKNavigationResponse
    ) async -> WKNavigationResponsePolicy {
        let status = (response.response as? HTTPURLResponse)?.statusCode ?? 200
        guard response.isForMainFrame, status >= 500 else { return .allow }
        state = .unreachable
        return .cancel
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        events.pageWentAway()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        state = .shown
    }

    func webView(
        _ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error
    ) {
        failed(error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        failed(error)
    }

    /// iOS stops the page's process when memory is short, which leaves it blank.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        events.pageWentAway()
        load()
    }

    private func openOutside(_ url: URL) async {
        if externalLinks.allows(url) { _ = await links.open(url) }
    }
}

extension SitePage: WKUIDelegate {
    /// There is one web view, so a page of the site opens in it. The navigation rules above have
    /// already sent any other address outside.
    func webView(
        _ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
        for action: WKNavigationAction, windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = action.request.url, site.isSite(url) { webView.load(action.request) }
        return nil
    }
}
