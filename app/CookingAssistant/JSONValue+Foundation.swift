import FrameKit
import Foundation

extension JSONValue {
    /// Reads what WebKit and the notification system hand over. Nil when it is not JSON.
    init?(foundation value: Any) {
        guard let data = try? JSONSerialization.checkedData(value),
            let json = try? JSONDecoder().decode(JSONValue.self, from: data)
        else { return nil }
        self = json
    }

    /// The same value as WebKit accepts it for a call into the page.
    var foundation: Any {
        switch self {
        case .null: NSNull()
        case .bool(let value): value
        case .number(let value): value
        case .string(let value): value
        case .array(let values): values.map(\.foundation)
        case .object(let fields): fields.mapValues(\.foundation)
        }
    }
}

extension JSONSerialization {
    /// `data(withJSONObject:)` stops the app when given something that is not JSON; this throws.
    fileprivate static func checkedData(_ value: Any) throws -> Data {
        guard isValidJSONObject([value]) else { throw CocoaError(.propertyListWriteInvalid) }
        return try data(withJSONObject: value, options: .fragmentsAllowed)
    }
}
