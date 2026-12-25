import CryptoKit
import Foundation
import Security

/// The keys one workspace's server encrypts notes for (RFC 8291). They stay on this phone, where the
/// app makes them and the extension that shows notes reads them; a Keychain group
/// holds them for both.
/// This file is compiled into the app and into the extension (`scripts/push-plugin.ts`).
struct NoteKeys: Codable {
  let privateKey: Data
  let auth: Data

  private static let service = "com.novogent.push"
  /// The group with the signing team's prefix, which only the built Info.plist knows.
  private static let group =
    Bundle.main.object(forInfoDictionaryKey: "NovogentKeychainGroup") as? String ?? ""

  private static func query(_ workspace: String?) -> [CFString: Any] {
    var query: [CFString: Any] = [
      kSecClass: kSecClassGenericPassword,
      kSecAttrService: service,
      kSecAttrAccessGroup: group
    ]
    if let workspace { query[kSecAttrAccount] = workspace }
    return query
  }

  /// The workspace's keys, made at the first call.
  static func keep(for workspace: String) throws -> NoteKeys {
    if let known = all()[workspace] { return known }
    var random = Data(count: 16)
    let made = random.withUnsafeMutableBytes { SecRandomCopyBytes(kSecRandomDefault, 16, $0.baseAddress!) }
    guard made == errSecSuccess else { throw KeychainError(status: made) }
    let keys = NoteKeys(
      privateKey: P256.KeyAgreement.PrivateKey().rawRepresentation, auth: random)
    var item = query(workspace)
    item[kSecValueData] = try JSONEncoder().encode(keys)
    // A note arrives on a locked phone too, once it was unlocked after its start.
    item[kSecAttrAccessible] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    let status = SecItemAdd(item as CFDictionary, nil)
    guard status == errSecSuccess else { throw KeychainError(status: status) }
    return keys
  }

  static func forget(_ workspace: String) {
    SecItemDelete(query(workspace) as CFDictionary)
  }

  /// The keys of every workspace on this phone, by its id.
  static func all() -> [String: NoteKeys] {
    var search = query(nil)
    search[kSecMatchLimit] = kSecMatchLimitAll
    search[kSecReturnAttributes] = true
    search[kSecReturnData] = true
    var found: CFTypeRef?
    guard SecItemCopyMatching(search as CFDictionary, &found) == errSecSuccess,
      let items = found as? [[CFString: Any]]
    else { return [:] }
    var known: [String: NoteKeys] = [:]
    for item in items {
      guard let workspace = item[kSecAttrAccount] as? String,
        let data = item[kSecValueData] as? Data,
        let keys = try? JSONDecoder().decode(NoteKeys.self, from: data)
      else { continue }
      known[workspace] = keys
    }
    return known
  }

  func publicKey() throws -> Data {
    try P256.KeyAgreement.PrivateKey(rawRepresentation: privateKey).publicKey.x963Representation
  }

  /// The text of a note encrypted for these keys (RFC 8291 in RFC 8188's `aes128gcm`, one record).
  func open(_ note: Data) throws -> Data {
    let bytes = [UInt8](note)
    guard bytes.count > 21, bytes[20] == 65, bytes.count > 86 + 16 else { throw UnreadableNote() }
    let salt = Data(bytes[0..<16])
    let sender = Data(bytes[21..<86])
    let sealed = bytes[86...]
    let own = try P256.KeyAgreement.PrivateKey(rawRepresentation: privateKey)
    let shared = try own.sharedSecretFromKeyAgreement(
      with: P256.KeyAgreement.PublicKey(x963Representation: sender))
    let input = shared.hkdfDerivedSymmetricKey(
      using: SHA256.self, salt: auth,
      sharedInfo: Data("WebPush: info\0".utf8) + own.publicKey.x963Representation + sender,
      outputByteCount: 32)
    func derive(_ name: String, _ length: Int) -> SymmetricKey {
      HKDF<SHA256>.deriveKey(
        inputKeyMaterial: input, salt: salt, info: Data("Content-Encoding: \(name)\0".utf8),
        outputByteCount: length)
    }
    let nonce = derive("nonce", 12).withUnsafeBytes { Data($0) }
    let box = try AES.GCM.SealedBox(
      nonce: AES.GCM.Nonce(data: nonce), ciphertext: Data(sealed.dropLast(16)),
      tag: Data(sealed.suffix(16)))
    let padded = try AES.GCM.open(box, using: derive("aes128gcm", 16))
    // The text ends at the mark of the last record, 2, which zeros may follow.
    guard let end = padded.lastIndex(where: { $0 != 0 }), padded[end] == 2 else {
      throw UnreadableNote()
    }
    return Data(padded[..<end])
  }
}

struct UnreadableNote: Error {}

struct KeychainError: LocalizedError {
  let status: OSStatus
  var errorDescription: String? { "The Keychain answered \(status)" }
}
