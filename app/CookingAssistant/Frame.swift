import FrameKit
import UIKit

/// Puts the frame together: the real device behind FrameKit's protocols, and the web page.
@MainActor
final class Frame {
    let page: SitePage
    let pushRegistration: PushRegistrar
    private let alerts: AlertCoordinator
    private let events = EventQueue()
    private let shares: any SharesPort
    private let notifications = NotificationScheduler()
    private let notificationResponder: NotificationResponder

    init(
        settings: AppSettings,
        shares: any SharesPort = SharedWithApp(inbox: ShareSettings(bundle: .main).inbox)
    ) {
        self.shares = shares
        let audio = CookAudio()
        let session = KeychainSession()
        let links = AppLinks()
        let kind: DeviceKind = UIDevice.current.userInterfaceIdiom == .pad ? .pad : .phone
        pushRegistration = PushRegistrar(environment: settings.pushEnvironment)
        let device = DevicePorts(
            appVersion: settings.appVersion, kind: kind, notifications: notifications,
            pushRegistration: pushRegistration, reminders: RemindersList(), links: links,
            session: session, speech: Speaker(audio: audio, recordings: SentenceRecordings()),
            voice: VoiceSetting(), presence: CookPresence(audio: audio), shares: shares)
        let service = AlertsService(
            site: settings.site.site, http: SiteRequests(), session: session, device: kind)
        alerts = AlertCoordinator(device: device, service: service)
        let router = BridgeRouter(
            device: device, alerts: alerts, events: events, externalLinks: settings.externalLinks)
        page = SitePage(
            site: settings.site, externalLinks: settings.externalLinks, links: links, router: router,
            events: events)
        notificationResponder = NotificationResponder(alerts: alerts, events: events)
    }

    func start() {
        notificationResponder.start()
        notifications.start()
    }

    func cameToForeground() {
        events.send(.appForeground)
        if shares.count > 0 { events.send(.shareReceived) }
    }

    func received(_ push: PushPayload) async {
        events.send(.pushReceived(cook: push.cook))
        await alerts.received(push)
    }
}
