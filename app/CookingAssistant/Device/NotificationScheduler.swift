import FrameKit
import UserNotifications

/// Local notifications. The identifier of each is its alertId, which the server also uses as the
/// collapse id of a push, so that iOS replaces one with the other.
@MainActor
final class NotificationScheduler: NotificationsPort {
    private let center = UNUserNotificationCenter.current()
    private var pending = Set<String>()
    private var hasReplaced = false

    /// Learns what an earlier run of the app left pending, so the next list can remove it. If a list
    /// came first, removes it now.
    func start() {
        Task {
            let earlier = Set(await center.pendingNotificationRequests().map(\.identifier))
            if hasReplaced {
                center.removePendingNotificationRequests(withIdentifiers: Array(earlier.subtracting(pending)))
            } else {
                pending = earlier
            }
        }
    }

    func permission() async -> Permission {
        switch await center.notificationSettings().authorizationStatus {
        case .notDetermined: .notAsked
        case .denied: .denied
        default: .allowed
        }
    }

    func requestPermission() async -> Permission {
        // An error here means the same as a refusal, and the state read afterwards says so.
        _ = try? await center.requestAuthorization(options: [.alert, .sound, .badge])
        return await permission()
    }

    /// Removes only what is no longer wanted. Adding a request with a known identifier replaces it,
    /// and removing it first could race with the adding, because iOS does both in the background.
    func replacePending(with alerts: [ScheduledAlert]) {
        hasReplaced = true
        let wanted = Set(alerts.map(\.alert.alertId))
        center.removePendingNotificationRequests(withIdentifiers: Array(pending.subtracting(wanted)))
        pending = wanted
        for alert in alerts {
            let wait = max(alert.alert.at.timeIntervalSinceNow, Self.shortestWait)
            add(alert, trigger: UNTimeIntervalNotificationTrigger(timeInterval: wait, repeats: false))
        }
    }

    func showNow(_ alert: ScheduledAlert) {
        add(alert, trigger: nil)
    }

    /// iOS refuses a wait of zero.
    private static let shortestWait: TimeInterval = 0.1

    private func add(_ scheduled: ScheduledAlert, trigger: UNNotificationTrigger?) {
        let content = UNMutableNotificationContent()
        content.title = scheduled.alert.title
        content.body = scheduled.alert.body
        content.interruptionLevel = .timeSensitive
        content.sound = scheduled.sound.notificationSound
        content.userInfo = AlertReference(alertId: scheduled.alert.alertId, cook: scheduled.cook).userInfo
        center.add(
            UNNotificationRequest(identifier: scheduled.alert.alertId, content: content, trigger: trigger))
    }
}

extension ScheduledAlert.Sound {
    fileprivate var notificationSound: UNNotificationSound? {
        switch self {
        case .none: nil
        case .standard: .default
        case .file(let name): UNNotificationSound(named: UNNotificationSoundName(name))
        }
    }
}

/// Which alert a notification is about. Local and pushed notifications carry the same two fields.
struct AlertReference {
    let alertId: String
    let cook: String

    init(alertId: String, cook: String) {
        self.alertId = alertId
        self.cook = cook
    }

    init?(userInfo: [AnyHashable: Any]) {
        guard let alertId = userInfo["alertId"] as? String, let cook = userInfo["cook"] as? String
        else { return nil }
        self.init(alertId: alertId, cook: cook)
    }

    var userInfo: [AnyHashable: Any] { ["alertId": alertId, "cook": cook] }
}
