import FrameKit
import Foundation

/// The settings written into Info.plist by app/Config.
struct AppSettings {
    let site: SitePolicy
    let externalLinks: ExternalLinkPolicy
    let pushEnvironment: PushRegistration.Environment
    let appVersion: String

    init(bundle: Bundle) {
        guard let site = SitePolicy(host: Self.text("FrameSiteHost", in: bundle)),
            let environment = PushRegistration.Environment(
                rawValue: Self.text("FramePushEnvironment", in: bundle))
        else {
            fatalError("SITE_HOST or PUSH_ENVIRONMENT is not set. See app/Config/Shared.xcconfig.")
        }
        self.site = site
        pushEnvironment = environment
        let schemes = bundle.object(forInfoDictionaryKey: "FrameExternalAppSchemes") as? [String]
        externalLinks = ExternalLinkPolicy(appSchemes: schemes ?? [])
        let version = Self.text("CFBundleShortVersionString", in: bundle)
        appVersion = "\(version) (\(Self.text("CFBundleVersion", in: bundle)))"
    }

    private static func text(_ key: String, in bundle: Bundle) -> String {
        bundle.object(forInfoDictionaryKey: key) as? String ?? ""
    }
}
