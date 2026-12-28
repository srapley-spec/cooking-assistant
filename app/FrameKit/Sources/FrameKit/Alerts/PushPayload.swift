/// What the server put in a push, beside Apple's own fields.
public struct PushPayload: Equatable, Sendable {
    public let cook: String
    public let alertId: String?
    public let speak: String?

    public init(cook: String, alertId: String? = nil, speak: String? = nil) {
        self.cook = cook
        self.alertId = alertId
        self.speak = speak
    }

    /// Nil when the push is not one of ours, or is in a version this frame does not know.
    public init?(_ json: JSONValue) {
        guard json["v"] == .number(1), let cook = json["cook"]?.string else { return nil }
        self.init(cook: cook, alertId: json["alertId"]?.string, speak: json["speak"]?.string)
    }
}
