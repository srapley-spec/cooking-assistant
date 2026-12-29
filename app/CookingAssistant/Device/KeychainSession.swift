import FrameKit
import Foundation
import Security

/// Keeps the device's sign-in token. It can be read while the device is locked, because that is when
/// the frame needs it, but it never leaves this device in a backup.
@MainActor
final class KeychainSession: SessionPort {
    private let service: String

    init(service: String = "device-session") {
        self.service = service
    }

    private var item: [CFString: Any] {
        [kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecAttrAccount: "token"]
    }

    func token() -> String? {
        var found: CFTypeRef?
        let query = item.merging([kSecReturnData: true]) { $1 }
        guard SecItemCopyMatching(query as CFDictionary, &found) == errSecSuccess,
            let data = found as? Data
        else { return nil }
        return String(data: data, encoding: .utf8)
    }

    func store(_ token: String?) throws {
        let removed = SecItemDelete(item as CFDictionary)
        guard removed == errSecSuccess || removed == errSecItemNotFound else { throw Self.refused(removed) }
        guard let token else { return }
        let new = item.merging([
            kSecValueData: Data(token.utf8),
            kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        ]) { $1 }
        let added = SecItemAdd(new as CFDictionary, nil)
        guard added == errSecSuccess else { throw Self.refused(added) }
    }

    private static func refused(_ status: OSStatus) -> BridgeError {
        BridgeError(.failed, "The Keychain refused the change (\(status)).")
    }
}
