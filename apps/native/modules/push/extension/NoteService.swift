import Foundation
import UserNotifications

/// Shows a push from the relay (ADR-018). iOS runs this in a process of its own, with the app closed
/// too. A note it cannot read stays as it came: a general text that the relay put around it.
final class NoteService: UNNotificationServiceExtension {
  private var deliver: ((UNNotificationContent) -> Void)?
  private var general: UNNotificationContent?

  override func didReceive(
    _ request: UNNotificationRequest,
    withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void
  ) {
    deliver = contentHandler
    let plain = request.content.mutableCopy() as? UNMutableNotificationContent
    plain?.userInfo = [:]
    general = plain ?? request.content
    guard let encoded = request.content.userInfo["note"] as? String,
      let sealed = Data(base64Encoded: encoded),
      let (workspace, note) = read(sealed)
    else { return finish(general) }
    Task {
      await makeRoom(for: note, of: workspace)
      let buttons = await offer(note, of: workspace)
      finish(content(of: note, from: workspace, buttons: buttons))
    }
  }

  override func serviceExtensionTimeWillExpire() { finish(general) }

  private func finish(_ content: UNNotificationContent?) {
    guard let content, let deliver else { return }
    self.deliver = nil
    deliver(content)
  }

  /// The phone has one address for all its workspaces, so the keys that open a note name its own.
  private func read(_ sealed: Data) -> (String, Note)? {
    for (workspace, keys) in NoteKeys.all() {
      guard let text = try? keys.open(sealed) else { continue }
      return (try? JSONDecoder().decode(Note.self, from: text)).map { (workspace, $0) }
    }
    return nil
  }

  private func content(of note: Note, from workspace: String, buttons: String?) -> UNNotificationContent {
    let content = UNMutableNotificationContent()
    content.title = note.title
    content.body = note.body
    content.sound = note.silent == true ? nil : .default
    content.threadIdentifier = "\(workspace)/\(note.bot ?? "company")"
    if let buttons { content.categoryIdentifier = buttons }
    // expo-notifications hands a push's `body` to the app as its data (`push-notes.ts`).
    var data: [String: String] = [
      "href": note.href, "id": note.id, "device": note.device, "workspace": workspace,
      "tag": note.tag
    ]
    data["decision"] = note.decision
    data["call"] = note.call
    content.userInfo = ["body": data]
    return content
  }

  /// One conversation keeps one note.
  private func makeRoom(for note: Note, of workspace: String) async {
    let center = UNUserNotificationCenter.current()
    let older = await center.deliveredNotifications().filter {
      let data = $0.request.content.userInfo["body"] as? [String: Any]
      return data?["workspace"] as? String == workspace && data?["tag"] as? String == note.tag
    }
    center.removeDeliveredNotifications(withIdentifiers: older.map(\.request.identifier))
  }

  /// iOS takes buttons only as a category, so each note with buttons has one of its own.
  private func offer(_ note: Note, of workspace: String) async -> String? {
    guard let actions = note.actions, !actions.isEmpty else { return nil }
    let center = UNUserNotificationCenter.current()
    let name = "note.\(note.id)"
    let shown = Set(await center.deliveredNotifications().map(\.request.content.categoryIdentifier))
    let known = await center.notificationCategories().filter {
      !$0.identifier.hasPrefix("note.") || shown.contains($0.identifier)
    }
    let own = UNNotificationCategory(
      identifier: name,
      actions: actions.map {
        UNNotificationAction(
          identifier: $0.action, title: $0.title, options: [.authenticationRequired])
      },
      intentIdentifiers: [])
    center.setNotificationCategories(known.union([own]))
    // The system takes the new category up on its own time; reading them back waits for that.
    _ = await center.notificationCategories()
    return name
  }
}

/// A note as the server sends it (`pack` in packages/api/src/push/notifier.ts).
private struct Note: Decodable {
  struct Action: Decodable {
    let action: String
    let title: String
  }
  let id: String
  let device: String
  let title: String
  let body: String
  let tag: String
  let href: String
  let bot: String?
  let silent: Bool?
  let decision: String?
  let call: String?
  let actions: [Action]?
}
