import Foundation

/// Answers every bridge method by handing it to the part of the device that does it.
@MainActor
public final class BridgeRouter {
    private typealias Handler = @MainActor (BridgeRouter, JSONValue) async throws -> JSONValue

    private let device: DevicePorts
    private let alerts: AlertCoordinator
    private let events: EventQueue
    private let externalLinks: ExternalLinkPolicy

    public init(
        device: DevicePorts, alerts: AlertCoordinator, events: EventQueue,
        externalLinks: ExternalLinkPolicy
    ) {
        self.device = device
        self.alerts = alerts
        self.events = events
        self.externalLinks = externalLinks
    }

    /// Nil when the message is not a call that can be answered.
    public func answer(_ message: JSONValue) async -> BridgeReply? {
        guard let request = BridgeRequest(message) else { return nil }
        return BridgeReply(id: request.id, outcome: await outcome(of: request))
    }

    private func outcome(of request: BridgeRequest) async -> Result<JSONValue, BridgeError> {
        guard request.version == bridgeVersion else {
            return .failure(BridgeError(.unsupported, "This app speaks bridge version \(bridgeVersion)."))
        }
        guard let handler = Self.handlers[request.method] else {
            return .failure(BridgeError(.unsupported, "This app has no method \(request.method)."))
        }
        do {
            return .success(try await handler(self, request.params))
        } catch let error as BridgeError {
            return .failure(error)
        } catch is DecodingError {
            return .failure(BridgeError(.invalid, "The parameters of \(request.method) are not valid."))
        } catch {
            return .failure(BridgeError(.failed, error.localizedDescription))
        }
    }

    private static let nothing = JSONValue.object([:])

    static var methods: Set<String> { Set(handlers.keys) }

    private static let handlers: [String: Handler] = [
        "info": { router, _ in try .from(await router.info()) },
        "notify.requestPermission": { router, _ in
            .object(["state": .string(await router.device.notifications.requestPermission().rawValue)])
        },
        "notify.schedule": { router, params in
            let count = router.alerts.replace(with: try params.decode(AlertList.self))
            guard await router.device.notifications.permission() != .denied else {
                throw BridgeError(.denied, "Notifications are turned off for this app.")
            }
            return .object(["scheduled": .number(Double(count))])
        },
        "notify.register": { router, _ in try .from(await router.device.pushRegistration.register()) },
        "speak": { router, params in
            let sentence = try params.decode(SpeakParams.self).text
            return .object(["spoke": .bool(await router.alerts.say(sentence))])
        },
        "alerts.aloud": { router, params in
            router.alerts.setAloud(try params.decode(AloudParams.self).on)
            return nothing
        },
        "cook.active": { router, params in
            try router.alerts.setCookActive(try params.decode(CookActiveParams.self).active)
            return nothing
        },
        "reminders.add": { router, params in
            let request = try params.decode(RemindersParams.self)
            let added = try await router.device.reminders.add(request.items, toList: request.list)
            return .object(["added": .number(Double(added))])
        },
        "openExternal": { router, params in
            guard let url = router.externalLinks.url(from: try params.decode(OpenParams.self).url) else {
                throw BridgeError(.invalid, "That address cannot be opened from this app.")
            }
            return .object(["opened": .bool(await router.device.links.open(url))])
        },
        "session.set": { router, params in
            try router.setSession(params)
            return nothing
        },
        "share.take": { router, _ in
            let item = try router.device.shares.take()
            return sharedItem(item, left: router.device.shares.count)
        },
        "ready": { router, _ in
            if router.device.shares.count > 0 { router.events.send(.shareReceived) }
            router.events.pageBecameReady()
            return nothing
        }
    ]

    private static func sharedItem(_ item: SharedItem?, left: Int) -> JSONValue {
        var text = JSONValue.null
        var photo = JSONValue.null
        switch item {
        case .text(let words)?: text = .string(words)
        case .photo(let jpeg)?:
            photo = .object(["type": .string("image/jpeg"), "data": .string(jpeg.base64EncodedString())])
        case nil: break
        }
        return .object(["text": text, "photo": photo, "left": .number(Double(left))])
    }

    private func info() async -> InfoResult {
        InfoResult(
            bridge: bridgeVersion, app: device.appVersion, device: device.kind,
            notifications: await device.notifications.permission(),
            reminders: device.reminders.permission(), aloud: device.voice.isAloud()
        )
    }

    private func setSession(_ params: JSONValue) throws {
        switch params["token"] {
        case .string(let token)? where !token.isEmpty:
            try device.session.store(token)
        case .null?:
            try device.session.store(nil)
            alerts.clear()
        default:
            throw BridgeError(.invalid, "session.set needs a token, or null to sign out.")
        }
    }
}
