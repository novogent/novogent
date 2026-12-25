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

The native app keeps two files for each workspace ([lib/storage.ts](../../../../apps/native/lib/storage.ts)). One holds which chats were seen and the look. The other holds the chat list without the words of any message and the pages last opened from the search; it lies in the cache folder, which an iPhone leaves out of its iCloud backup. Android backs up nothing of the app. The sign-in, the workspace's addresses and the person's name lie in secure storage ([lib/workspaces.ts](../../../../apps/native/lib/workspaces.ts)). When a sign-in ends, on the phone or from another device, the app removes the session key, the chat list and the pages last opened. The marks of seen chats and the look stay for the next sign-in and name no content. Taking a workspace off the phone deletes both files. An iPhone keeps the Keychain when the app is deleted, so an app that finds sign-ins there and no file of theirs removes them and starts as new. The server marks each answer `no-store` unless its route says otherwise ([application.ts](../../../../apps/server/src/application.ts)), because an iPhone writes an unmarked answer to its disk, and the app removes what the phone kept of answers when it starts and when a session ends. Files a person opened lie in the cache folder and go when the app locks, starts or loses its session ([lib/temporary-files.ts](../../../../apps/native/lib/temporary-files.ts)).

## Verification

After using the app and signing out or closing the device remotely, the device's storage holds no message text. Opening the app without a connection shows the chat list and an unreachable state, not old messages.

## Revisit conditions

Revisit if owners need offline reading, which would need encrypted, expiring storage and a new decision.
