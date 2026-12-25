# ADR-018: Push with payloads the company's server encrypts

> Status: Accepted
> Date: 2026-12-23
> Basis: A company's data stays on the company's machine, so a push service carries only what the company's server encrypted. Every device gets Web Push from the company's server. Only Apple's service reaches a closed iPhone, so Novogent's relay carries those notes, encrypted, with the publisher's key.
> Evidence: Source review; the library's documentation for Android; Apple's documentation of APNs

## Context

A notification to an app distributed through the stores can only be sent with the publisher's Apple and Google keys, and those keys cannot be given to every installation. Each company runs its own server ([ADR-005](005-self-hosted-installation-per-company.md)), and Novogent must not operate a relay that can read a notification.

## Decision

- Device registration belongs to a company session. Resolve the company Bot and conversation before checking presence or grouping alerts. A second Hermes home shares the employer's device policy and never receives device credentials.

- Browsers, the PWA and Android receive Web Push (VAPID, RFC 8291) directly from the Novogent server, signed with the installation's own key. On Android the message travels through Google Play services with no Firebase project and no relay. Whether that holds is proven before the rest of the phone's notifications are built. If it does not, choose between a connection an Android foreground service keeps open and a Firebase project, and amend this record.
- The desktop shell uses Electron's native notifications.
- An iPhone or iPad gets the same Web Push through **Novogent's relay** ([apps/relay](../../../../apps/relay)), because only Apple's service (APNs) wakes a closed app and its key belongs to the publisher and cannot be given to installations. To a company's server the relay is one more Web Push service: the phone makes the keys, signs up at the relay for one server's public key and gives its server the address it gets. The server encrypts and signs as for a browser. The relay checks the signature, puts the encrypted note into an APNs message with a general text around it and forgets it.
- The relay keeps no phone, no address and no note. An address holds the phone's own address at Apple and the one public key that may send to it, sealed with a key derived from the publisher's push key. Losing or replacing that key ends every address, and each phone signs up again when its app opens.
- The relay sees the phone's address at Apple, the company server's public key, contact address and network address, the time and the size of a note. It cannot read a note. It costs one small process and a public https address, and Apple's yearly fee for the publisher's account.
- A device's push address is stored only on the server it paired with.
- The server encrypts content for the device, and only the device decrypts it: the browser, the Android app or an iOS notification service extension (Swift). A notification that cannot be decrypted shows a generic text. No push service sees the content. It does see the device's address and when a note was sent.
- An address the push service reports as gone is deleted.
- An Android phone also takes the progress of a long reply as one lasting line. That push names its device inside `progress` and not at the top level, so an app that does not know it shows nothing. An iPhone or iPad gets none.
- The relay takes at most 60 notes a minute for one phone and refuses a note larger than Apple carries. A fault of its own key never reaches a server as a refusal, because the server would forget the phone.
- Decision options appear as action buttons that answer without opening the app. The default per Bot is "tell me when done or when waiting for me", with quiet hours, device choice and a "hide content" option.
- A Bot may call a person inside their open web and desktop apps, never on a phone number and not through push. Nothing rings until the person switches calls on, and every other case leaves an ordinary notification. A Bot calls on its own judgment only where the person chose that Bot for it. The server owns each call, in memory, and the first device to answer gets it.
- The publisher runs one relay for every installation of the published app. A company that builds the app under its own Apple account and app id runs its own relay with its own key ([how to run it](../../../../apps/relay/README.md)).
- The publisher's Apple account and push key are the maintainer's.

## Alternatives and consequences

| Option                                        | Benefit                                             | Cost or reason not selected                                |
| --------------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------- |
| Web Push to browsers and Android (selected)   | One sender, already built; no account and no relay. | A phone without Google Play services needs another way.    |
| A Novogent-run relay for iPhones (selected)   | The servers' sender stays as it is; nothing stored. | Novogent operates one small service for every company.     |
| Expo's push service for every phone           | One path for both systems.                          | Needs an Expo project, a Firebase project and Apple's key. |
| Each company brings its own APNs and FCM keys | No shared service.                                  | Impossible for an app distributed through the stores.      |

## Implementation and evidence

Calls are built in [push/calls.ts](../../../../packages/api/src/push/calls.ts), with their rules in [push/call-rules.ts](../../../../packages/api/src/push/call-rules.ts). Hermes and its plugin catalog offer only calls to phone numbers.

The existing push path still needs distinct Bot bindings for same-named profiles.

Web Push exists for browsers, the installed web app and Android: [the sender](../../../../packages/api/src/push/web-push.ts), [its rules](../../../../packages/api/src/push/notifier.ts) and [the device records](../../../../packages/db/src/schema/notifications.ts). An Android phone is a device record like a browser's.

On Android the module [modules/push](../../../../apps/native/modules/push/index.ts) signs up with Google Play services through UnifiedPush's embedded distributor (Apache-2.0). Its source sends the installation's public VAPID key as the sender and no project id, app id or API key, so the source needs no Firebase project. No real push has been delivered to a phone, so the decision's proof is still open. The module decrypts and shows a note in Kotlin while the app is closed. A button starts the app's JavaScript without a screen, which answers with the person's session, and the payload carries no token. A config plugin takes the Firebase receivers of `expo-notifications` out of the manifest, because they would hear the same pushes.

An iPhone or iPad signs up through [push-carrier.ts](../../../../apps/native/lib/push-carrier.ts) at the relay its native build names (`NOVOGENT_RELAY` when the iOS project is generated). The app makes each workspace's keys and keeps them in a Keychain group it shares with the notification service extension ([NoteService.swift](../../../../apps/native/modules/push/extension/NoteService.swift)). The extension decrypts a note, shows it with its buttons, and shows the general text when it cannot. [push-plugin.ts](../../../../apps/native/scripts/push-plugin.ts) adds the extension to the generated iOS project.

A build that names no relay, and a phone that has not reached it, writes local notifications from the live channel while the app is open ([push-news.ts](../../../../apps/native/lib/push-news.ts)), by the rules the desktop app uses. The relay has no permanent public address yet, so a distributed build needs one first.

## Verification

Verify that presence in one chat cannot suppress a namesake's alert. A stale notification must not open another Bot or company.

An encrypted notification shows readable text on a locked iPhone and Android phone, and its action button works while the app is closed (plan section 7). The payload a push service receives carries no readable content. A removed device stops receiving. Sending a real notification needs explicit authorization.

## Revisit conditions

Revisit the relay if Apple lets an app take Web Push itself. Revisit Android if Google stops accepting Web Push without a project.
