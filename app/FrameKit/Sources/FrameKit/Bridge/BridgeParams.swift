import Foundation

struct InfoResult: Encodable {
    let bridge: Int
    let app: String
    let device: DeviceKind
    let notifications: Permission
    let reminders: Permission
    let aloud: Bool
}

struct SpeakParams: Decodable {
    let text: String

    private enum Key: CodingKey { case text }

    init(from decoder: Decoder) throws {
        text = try decoder.container(keyedBy: Key.self).decodeSentence(forKey: .text)
    }
}

struct CookActiveParams: Decodable {
    let active: Bool
}

struct AloudParams: Decodable {
    let on: Bool
}

struct OpenParams: Decodable {
    let url: String
}

struct RemindersParams: Decodable {
    let list: String
    let items: [String]

    private enum Key: CodingKey { case list, items }

    init(from decoder: Decoder) throws {
        let box = try decoder.container(keyedBy: Key.self)
        list = try box.decodeSentence(forKey: .list)
        items = try box.decode([String].self, forKey: .items)
        guard items.allSatisfy({ !$0.isBlank }) else {
            throw DecodingError.dataCorruptedError(
                forKey: .items, in: box, debugDescription: "An item is empty.")
        }
    }
}

extension String {
    var isBlank: Bool { allSatisfy(\.isWhitespace) }
}

extension KeyedDecodingContainer {
    /// A string that must say something.
    func decodeSentence(forKey key: Key) throws -> String {
        let text = try decode(String.self, forKey: key)
        guard !text.isBlank else {
            throw DecodingError.dataCorruptedError(
                forKey: key, in: self, debugDescription: "\(key.stringValue) is empty.")
        }
        return text
    }
}
