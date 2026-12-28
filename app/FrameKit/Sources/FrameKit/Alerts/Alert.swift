import Foundation

/// One thing to tell the cook at one time. The words are decided by the server or the screens.
public struct Alert: Equatable, Sendable {
    public let alertId: String
    public let at: Date
    public let title: String
    public let body: String
    /// The sentence to say, or nil for a notification without a sound.
    public let speak: String?

    public init(alertId: String, at: Date, title: String, body: String, speak: String?) {
        self.alertId = alertId
        self.at = at
        self.title = title
        self.body = body
        self.speak = speak
    }
}

/// The alerts of one cook. The same shape comes from the screens and from the server.
public struct AlertList: Decodable, Equatable, Sendable {
    public let cook: String
    public let alerts: [Alert]

    public init(cook: String, alerts: [Alert]) {
        self.cook = cook
        self.alerts = alerts
    }
}

extension Alert: Decodable {
    private enum Key: CodingKey { case alertId, at, title, body, speak }

    public init(from decoder: Decoder) throws {
        let box = try decoder.container(keyedBy: Key.self)
        alertId = try box.decodeSentence(forKey: .alertId)
        title = try box.decode(String.self, forKey: .title)
        body = try box.decode(String.self, forKey: .body)
        speak = try box.decodeIfPresent(String.self, forKey: .speak).flatMap { $0.isBlank ? nil : $0 }
        let text = try box.decode(String.self, forKey: .at)
        guard let date = Self.date(from: text) else {
            throw DecodingError.dataCorruptedError(
                forKey: .at, in: box, debugDescription: "Not an ISO 8601 time with an offset.")
        }
        at = date
    }

    static func date(from text: String) -> Date? {
        let styles = [false, true].map { Date.ISO8601FormatStyle(includingFractionalSeconds: $0) }
        return styles.lazy.compactMap { try? $0.parse(text) }.first
    }
}

/// An alert as it is handed to the notification system.
public struct ScheduledAlert: Equatable, Sendable {
    public enum Sound: Equatable, Sendable {
        case none, standard
        case file(String)
    }

    public let alert: Alert
    public let cook: String
    public let sound: Sound

    public init(alert: Alert, cook: String, sound: Sound) {
        self.alert = alert
        self.cook = cook
        self.sound = sound
    }
}
