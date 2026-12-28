import FrameKit
import UserNotifications

/// Decides what to do with a notification that arrives while the app is open, and tells the screens
/// when one is tapped.
@MainActor
final class NotificationResponder: NSObject, UNUserNotificationCenterDelegate {
    private let alerts: AlertCoordinator
    private let events: EventQueue

    init(alerts: AlertCoordinator, events: EventQueue) {
        self.alerts = alerts
        self.events = events
    }

    func start() {
        UNUserNotificationCenter.current().delegate = self
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter, willPresent notification: UNNotification
    ) async -> UNNotificationPresentationOptions {
        let reference = AlertReference(userInfo: notification.request.content.userInfo)
        return await present(reference)
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse
    ) async {
        guard response.actionIdentifier == UNNotificationDefaultActionIdentifier,
            let reference = AlertReference(userInfo: response.notification.request.content.userInfo)
        else { return }
        await opened(reference)
    }

    private func present(_ reference: AlertReference?) -> UNNotificationPresentationOptions {
        guard let reference else { return [.banner, .list, .sound] }
        return alerts.shouldShow(reference.alertId) ? [.banner, .list, .sound] : []
    }

    private func opened(_ reference: AlertReference) {
        events.send(.notificationOpened(alertId: reference.alertId, cook: reference.cook))
    }
}
