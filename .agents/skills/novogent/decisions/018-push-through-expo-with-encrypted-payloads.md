# ADR-018: Push through the Expo push service with encrypted payloads

> Status: Accepted
> Date: 2026-12-20
> Basis: Notifications go through Expo's free push service, and a company's data stays on the company's machine.
> Evidence: Source review

## Context

A notification to an app distributed through the stores can only be sent with the publisher's Apple and Google keys, and those keys cannot be given to every installation. Each company runs its own server ([ADR-005](005-self-hosted-installation-per-company.md)), and Novogent must not operate a relay that sees notification content.

## Decision

- Device registration belongs to a company session. Resolve the company Bot and conversation before checking presence or grouping alerts. A second Hermes home shares the employer's device policy and never receives device credentials.

- iPhone, iPad, Apple Watch and Android notifications go through Expo's free push service, which holds the publisher keys and forwards to APNs and FCM. Each installation sends directly to Expo with the device's push address; Novogent runs no intermediary.
- Browsers and the PWA use Web Push (VAPID) directly from the Novogent server; the desktop shell uses Electron's native notifications.
- Sending needs no access token: Expo's extra token setting stays off, because that token could not be given to installations either. A device's push address is stored only on the server it paired with.
- Content is encrypted and signed by the server with the device's pairing key. The iOS notification service extension (Swift) and the Android app decrypt it; a notification that cannot be decrypted shows a generic text. Expo, Apple and Google never see the content.
- Delivery receipts are read after 15 minutes, and addresses no longer registered are deleted.
- Expo accepts 600 notifications per second per project, shared by all installations; the server applies a per-installation rate limit and retries, and a second path is prepared if usage approaches the limit (S19).
- Decision options appear as action buttons that answer without opening the app. The default per Bot is "tell me when done or when waiting for me", with quiet hours, device choice and a "hide content" option.
- A Bot may call a person inside their open web and desktop apps, never on a phone number and not through push. Nothing rings until the person switches calls on, and every other case leaves an ordinary notification. A Bot calls on its own judgment only where the person chose that Bot for it. The server owns each call, in memory, and the first device to answer gets it.
- Someone who builds their own app uses their own Expo project.
- The one-time publisher setup (APNs key and Firebase account linked to the Expo project) is the maintainer's.

## Alternatives and consequences

| Option                                        | Benefit                                                      | Cost or reason not selected                           |
| --------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------- |
| Expo push with encrypted payloads (selected)  | Free, widely used, no Novogent relay; content stays private. | Depends on Expo's terms and its shared rate limit.    |
| A Novogent-run push relay                     | Full control of limits.                                      | Novogent operates infrastructure for every company.   |
| Each company brings its own APNs and FCM keys | No shared service.                                           | Impossible for an app distributed through the stores. |

## Implementation and evidence

Calls are built in [push/calls.ts](../../../../packages/api/src/push/calls.ts), with their rules in [push/call-rules.ts](../../../../packages/api/src/push/call-rules.ts). Hermes and its plugin catalog offer only calls to phone numbers.

The existing push path still needs distinct Bot bindings for same-named profiles.

Nothing is implemented: no push dependency in [apps/native](../../../../apps/native/package.json), no device or notification records ([data architecture](../references/data/architecture.md)), no notification service extension and no Web Push. The key agreement (X25519 with AES-GCM, or P-256 ECDH, S9) and the payload design (S19) are open. Phase 0 lists the notification path and a test notification.

## Verification

Verify that presence in one chat cannot suppress a namesake's alert. A stale notification must not open another Bot or company.

An encrypted notification shows readable text on a locked iPhone and Android phone, and its action button works while the app is closed (plan section 7). The payload Expo receives carries no readable content. A removed device stops receiving. Sending a real notification needs explicit authorization.

## Revisit conditions

Revisit if Expo changes the service's terms or limits (plan section 11 watches them), or if the shared 600 per second limit is approached (S19).
