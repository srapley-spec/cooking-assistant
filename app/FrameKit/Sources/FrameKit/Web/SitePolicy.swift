import Foundation

/// Which pages the frame shows and which of them the bridge answers: the site's own, and no other.
public struct SitePolicy: Equatable, Sendable {
    public enum Decision: Equatable, Sendable {
        case showHere, openOutside, refuse
    }

    public let site: URL

    /// The site is always reached over https on the standard port.
    public init?(host: String) {
        let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-."))
        guard !host.isEmpty, host.unicodeScalars.allSatisfy(allowed.contains), let url = URL(string: "https://\(host)/"), url.host() == host else {
            return nil
        }
        site = url
    }

    public func isSite(scheme: String?, host: String?, port: Int?) -> Bool {
        let isStandardPort = port == nil || port == 0 || port == 443
        return scheme?.lowercased() == "https" && host?.lowercased() == site.host()?.lowercased()
            && isStandardPort
    }

    public func isSite(_ url: URL) -> Bool {
        isSite(scheme: url.scheme, host: url.host(), port: url.port)
    }

    /// Whether two addresses differ at most in what follows the `#`, which loads nothing.
    public func isSamePage(_ url: URL, as shown: URL?) -> Bool {
        guard let shown else { return false }
        return Self.withoutFragment(url) == Self.withoutFragment(shown)
    }

    private static func withoutFragment(_ url: URL) -> URL? {
        var parts = URLComponents(url: url, resolvingAgainstBaseURL: true)
        parts?.fragment = nil
        return parts?.url
    }

    public func decision(for url: URL, inMainFrame: Bool) -> Decision {
        if isSite(url) { return .showHere }
        return inMainFrame ? .openOutside : .refuse
    }
}

/// Which addresses may leave the app: web pages, and the assistants named in the app's settings.
public struct ExternalLinkPolicy: Sendable {
    private static let webSchemes: Set<String> = ["https", "http"]
    private let schemes: Set<String>

    public init(appSchemes: [String]) {
        schemes = Self.webSchemes.union(appSchemes.map { $0.lowercased() })
    }

    public func url(from text: String) -> URL? {
        guard let url = URL(string: text) else { return nil }
        return allows(url) ? url : nil
    }

    public func allows(_ url: URL) -> Bool {
        guard let scheme = url.scheme?.lowercased(), schemes.contains(scheme) else { return false }
        return !Self.webSchemes.contains(scheme) || url.host()?.isEmpty == false
    }
}
