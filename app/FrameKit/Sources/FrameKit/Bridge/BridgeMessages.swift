import Foundation

/// The bridge version this frame speaks (docs/interfaces.md section 13).
public let bridgeVersion = 1

/// What the frame can answer instead of a result. The raw values are part of the contract.
public enum BridgeErrorCode: String, Codable, Sendable {
    case denied, invalid, unsupported, unavailable, failed
}

public struct BridgeError: Error, Codable, Equatable, Sendable {
    public let code: BridgeErrorCode
    public let message: String

    public init(_ code: BridgeErrorCode, _ message: String) {
        self.code = code
        self.message = message
    }
}

/// A call from the web screens.
public struct BridgeRequest: Equatable, Sendable {
    public let version: Int
    public let id: String
    public let method: String
    public let params: JSONValue

    /// Nil when the message has no usable id, because then there is nobody to answer.
    public init?(_ message: JSONValue) {
        guard let id = message["id"]?.string, !id.isEmpty else { return nil }
        self.id = id
        if case .number(let version)? = message["v"] {
            self.version = Int(exactly: version) ?? 0
        } else {
            self.version = 0
        }
        method = message["method"]?.string ?? ""
        params = message["params"] ?? .object([:])
    }
}

/// The frame's answer to one call.
public struct BridgeReply: Equatable, Sendable {
    public let id: String
    public let outcome: Result<JSONValue, BridgeError>

    public init(id: String, outcome: Result<JSONValue, BridgeError>) {
        self.id = id
        self.outcome = outcome
    }

    public var json: JSONValue {
        var fields: [String: JSONValue] = ["v": .number(Double(bridgeVersion)), "id": .string(id)]
        switch outcome {
        case .success(let result):
            fields["result"] = result
        case .failure(let error):
            fields["error"] = .object([
                "code": .string(error.code.rawValue), "message": .string(error.message)
            ])
        }
        return .object(fields)
    }
}

/// Something the frame tells the web screens without being asked.
public enum BridgeEvent: Equatable, Sendable {
    case notificationOpened(alertId: String, cook: String)
    case pushReceived(cook: String)
    case appForeground
    /// Something shared from another app is waiting for `share.take`.
    case shareReceived

    public var json: JSONValue {
        let name: String
        let data: [String: JSONValue]
        switch self {
        case .notificationOpened(let alertId, let cook):
            name = "notification.opened"
            data = ["alertId": .string(alertId), "cook": .string(cook)]
        case .pushReceived(let cook):
            name = "push.received"
            data = ["cook": .string(cook)]
        case .appForeground:
            name = "app.foreground"
            data = [:]
        case .shareReceived:
            name = "share.received"
            data = [:]
        }
        return .object([
            "v": .number(Double(bridgeVersion)), "event": .string(name), "data": .object(data)
        ])
    }
}
