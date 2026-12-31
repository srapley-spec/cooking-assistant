import Foundation

public enum DeviceKind: String, Codable, Sendable {
    case phone, pad
}

public enum Permission: String, Codable, Sendable {
    case allowed, denied
    case notAsked = "not-asked"
}

public struct PushRegistration: Codable, Equatable, Sendable {
    public enum Environment: String, Codable, Sendable {
        case sandbox, production
    }

    public let deviceToken: String
    public let environment: Environment

    public init(deviceToken: String, environment: Environment) {
        self.deviceToken = deviceToken
        self.environment = environment
    }
}

@MainActor
public protocol NotificationsPort {
    func permission() async -> Permission
    func requestPermission() async -> Permission
    /// Replaces every pending notification. Must not suspend, so that two calls cannot interleave.
    func replacePending(with alerts: [ScheduledAlert])
    /// Shows one alert at once, in place of any notification already shown for it.
    func showNow(_ alert: ScheduledAlert)
}

@MainActor
public protocol PushRegistrationPort {
    func register() async throws -> PushRegistration
}

@MainActor
public protocol RemindersPort {
    func permission() -> Permission
    /// Adds every item or none, asking for permission the first time. Answers how many were added.
    func add(_ items: [String], toList list: String) async throws -> Int
}

@MainActor
public protocol LinksPort {
    /// False when no app on the device can open the address.
    func open(_ url: URL) async -> Bool
}

/// The device's copy of the sign-in token, readable while the device is locked.
@MainActor
public protocol SessionPort {
    func token() -> String?
    func store(_ token: String?) throws
}

@MainActor
public protocol SpeechPort {
    /// Says one sentence and answers true once it has been said to the end.
    func say(_ sentence: String) async -> Bool
    /// Plays a short sound without words and answers true once it has been heard to the end.
    func chime() async -> Bool
    /// The name of a sound file of the sentence that a notification can play, if one is ready.
    func soundFile(for sentence: String) -> String?
    /// Makes sound files for these sentences and forgets all others.
    func prepareSoundFiles(for sentences: [String]) async
}

/// Whether this device says alerts in words. When it does not, each one makes a short sound instead.
@MainActor
public protocol VoiceSettingPort {
    func isAloud() -> Bool
    func setAloud(_ aloud: Bool)
}

/// Keeps the app running and the screen awake while a cook is active.
@MainActor
public protocol CookPresencePort {
    func setActive(_ active: Bool) throws
}

/// What other apps have shared with this one and the screens have not taken yet.
public protocol SharesPort {
    var count: Int { get }
    /// Removes the oldest and answers with it, or nil when nothing waits.
    func take() throws -> SharedItem?
}

/// Everything the frame needs from the device, so tests can stand in for it.
@MainActor
public struct DevicePorts {
    public let appVersion: String
    public let kind: DeviceKind
    public let notifications: any NotificationsPort
    public let pushRegistration: any PushRegistrationPort
    public let reminders: any RemindersPort
    public let links: any LinksPort
    public let session: any SessionPort
    public let speech: any SpeechPort
    public let voice: any VoiceSettingPort
    public let presence: any CookPresencePort
    public let shares: any SharesPort

    public init(
        appVersion: String, kind: DeviceKind, notifications: any NotificationsPort,
        pushRegistration: any PushRegistrationPort, reminders: any RemindersPort,
        links: any LinksPort, session: any SessionPort, speech: any SpeechPort,
        voice: any VoiceSettingPort, presence: any CookPresencePort, shares: any SharesPort
    ) {
        self.appVersion = appVersion
        self.kind = kind
        self.notifications = notifications
        self.pushRegistration = pushRegistration
        self.reminders = reminders
        self.links = links
        self.session = session
        self.speech = speech
        self.voice = voice
        self.presence = presence
        self.shares = shares
    }
}
