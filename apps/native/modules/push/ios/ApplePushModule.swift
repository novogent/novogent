import ExpoModulesCore

/// What signing up at the relay needs of an iPhone (ADR-018).
public final class ApplePushModule: Module {
  public func definition() -> ModuleDefinition {
    Name("NovogentApplePush")

    Function("relay") { () -> String? in
      Bundle.main.object(forInfoDictionaryKey: "NovogentRelay") as? String
    }

    Function("keys") { (workspace: String) -> [String: String] in
      let keys = try NoteKeys.keep(for: workspace)
      return ["p256dh": base64url(try keys.publicKey()), "auth": base64url(keys.auth)]
    }

    Function("environment") { () -> String in environment() }

    Function("forget") { (workspace: String) in NoteKeys.forget(workspace) }
  }
}

private func base64url(_ data: Data) -> String {
  data.base64EncodedString()
    .replacingOccurrences(of: "+", with: "-")
    .replacingOccurrences(of: "/", with: "_")
    .replacingOccurrences(of: "=", with: "")
}

/// Which of Apple's two services knows this app's address. The profile an app is signed with says it;
/// an app from the store has no profile any more.
private func environment() -> String {
#if targetEnvironment(simulator)
  return "development"
#else
  guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
    let profile = try? Data(contentsOf: url),
    let start = profile.range(of: Data("<plist".utf8)),
    let end = profile.range(of: Data("</plist>".utf8)),
    let plist = try? PropertyListSerialization.propertyList(
      from: profile[start.lowerBound..<end.upperBound], format: nil) as? [String: Any],
    let entitlements = plist["Entitlements"] as? [String: Any]
  else { return "production" }
  return entitlements["aps-environment"] as? String ?? "production"
#endif
}
