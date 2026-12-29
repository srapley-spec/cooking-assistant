import SwiftUI
import WebKit

/// The whole of the frame's own interface: the page, or why it is not there yet.
struct FrameView: View {
    let page: SitePage

    var body: some View {
        ZStack {
            WebPage(webView: page.webView)
                .ignoresSafeArea()
                .opacity(page.state == .shown ? 1 : 0)
            switch page.state {
            case .loading: ProgressView("Loading")
            case .unreachable: UnreachableView(retry: page.load)
            case .shown: EmptyView()
            }
        }
        .onAppear(perform: page.loadIfEmpty)
    }
}

private struct UnreachableView: View {
    let retry: () -> Void

    var body: some View {
        ContentUnavailableView {
            Label("Cannot reach the app", systemImage: "wifi.slash")
        } description: {
            Text("Check the connection, then try again. Timers already set will still sound.")
        } actions: {
            Button("Try again", action: retry)
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
        }
    }
}

private struct WebPage: UIViewRepresentable {
    let webView: WKWebView

    func makeUIView(context: Context) -> WKWebView { webView }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
