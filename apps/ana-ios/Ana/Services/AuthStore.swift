import Foundation
import Security

struct AnaDeviceCredential: Codable, Equatable {
    let deviceId: AnaId
    let token: String
}

protocol AnaAuthStore {
    func loadDeviceCredential() throws -> AnaDeviceCredential?
    func saveDeviceCredential(_ credential: AnaDeviceCredential) throws
    func deleteDeviceCredential() throws
}

enum AnaAuthStoreError: Error, Equatable {
    case unexpectedStatus(OSStatus)
}

struct KeychainAnaAuthStore: AnaAuthStore {
    private let service = "com.twin-sparrow.ana.device-credential"
    private let account = "ana-device-credential"
    private let encoder = JSONEncoder()
    private let decoder = JSONDecoder()

    func loadDeviceCredential() throws -> AnaDeviceCredential? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]

        var result: AnyObject?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess else { throw AnaAuthStoreError.unexpectedStatus(status) }
        guard let data = result as? Data else { return nil }
        return try decoder.decode(AnaDeviceCredential.self, from: data)
    }

    func saveDeviceCredential(_ credential: AnaDeviceCredential) throws {
        try deleteDeviceCredential()
        let data = try encoder.encode(credential)
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        ]
        let status = SecItemAdd(query as CFDictionary, nil)
        guard status == errSecSuccess else { throw AnaAuthStoreError.unexpectedStatus(status) }
    }

    func deleteDeviceCredential() throws {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
        let status = SecItemDelete(query as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else {
            throw AnaAuthStoreError.unexpectedStatus(status)
        }
    }
}
