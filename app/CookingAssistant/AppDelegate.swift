import FrameKit
import UIKit

/// Passes on what only an app delegate is told. It exists before any screen does, so a push that
/// starts the app in the background is handled without one.
@MainActor
final class AppDelegate: NSObject, UIApplicationDelegate {
    let frame = Frame(settings: AppSettings(bundle: .main))

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        frame.start()
        return true
    }

    func application(
        _ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken token: Data
    ) {
        frame.pushRegistration.finished(with: .success(token))
    }

    func application(
        _ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error
    ) {
        frame.pushRegistration.finished(with: .failure(error))
    }

    func application(
        _ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any]
    ) async -> UIBackgroundFetchResult {
        guard let push = JSONValue(foundation: userInfo).flatMap(PushPayload.init) else { return .noData }
        await frame.received(push)
        return .newData
    }
}
