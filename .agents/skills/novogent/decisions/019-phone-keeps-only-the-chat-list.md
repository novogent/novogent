# ADR-019: The phone keeps only the chat list and the session key

> Status: Accepted
> Date: 2026-12-23
> Basis: The phone stores only the chat list; content is read from the server each time a chat opens.
> Evidence: Source review

## Context

Company data stays on the company's machine ([ADR-005](005-self-hosted-installation-per-company.md)). Phones are lost, shared and backed up to outside clouds, and a closed device must not keep company content.

## Decision

- The phone stores only the chat list (the roster of Bots and groups, so it draws without waiting for the server) and the session key. It holds no preview of a message.
- The app's own code, taken from the server under [ADR-033](033-the-phone-app-takes-its-code-from-the-server.md), is stored too. It holds no company content.
- Message content, files and records are read from the server on every open and are not persisted on the device.
- The session key lives in the Keychain or the Android Keystore through secure storage; the app opens behind the phone's own Face ID or fingerprint lock.
- When a device is closed from another device, its next contact with the server clears the local chat list.
- The same rule applies to the desktop shell and the PWA: no message content in persistent storage.

## Alternatives and consequences

| Option                                    | Benefit                            | Cost or reason not selected                                       |
| ----------------------------------------- | ---------------------------------- | ----------------------------------------------------------------- |
| Chat list and session key only (selected) | A lost phone holds almost nothing. | No offline reading; every open needs the server.                  |
| Full offline cache of chats               | Works without a connection.        | Company content leaves the machine on every phone.                |
| Nothing stored                            | Least exposure.                    | The roster would be empty on every open until the server answers. |

## Implementation and evidence

The native app stores the better-auth session in `expo-secure-store` ([lib/auth-client.ts](../../../../apps/native/lib/auth-client.ts)) and keeps query results only in memory. No chat list cache, app lock or remote device closing exists yet. The web app keeps the theme choice in browser storage and query results in memory.

## Verification

After using the app and signing out or closing the device remotely, the device's storage holds no message text. Opening the app without a connection shows the chat list and an unreachable state, not old messages.

## Revisit conditions

Revisit if owners need offline reading, which would need encrypted, expiring storage and a new decision.
