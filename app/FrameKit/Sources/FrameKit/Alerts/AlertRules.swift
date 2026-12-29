import Foundation

/// The numbers that govern alerts on the device.
public struct AlertRules: Sendable {
    /// iOS keeps at most 64 pending notifications; the contract allows 60.
    public var maximumPending = 60
    /// How long before an alert the running app takes over its sound from the notification.
    public var claimLead: TimeInterval = 1
    /// An alert later than this is not spoken: the notification has already been and gone.
    public var latestSpeech: TimeInterval = 10

    public init() {}
}
