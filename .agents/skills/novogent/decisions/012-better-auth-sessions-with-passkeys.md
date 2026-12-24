# ADR-012: better-auth sessions with passkey sign-in

> Status: Accepted
> Date: 2026-11-28
> Basis: The server stack signs people in with better-auth, and one sign-in guards the whole company.
> Evidence: Source review

## Context

People reach Novogent from phones, browsers and a desktop app, often over the internet through the company's tunnel. The session is the only gate in front of every Bot: there is no re-verification step by design ([ADR-004](004-minimum-verification-with-audit-and-undo.md)), so the sign-in method, device control and phone lock carry the safety.

## Decision

- Identity and sessions are owned by better-auth in `packages/auth`, stored in Novogent's SQLite through its Drizzle adapter, and checked by the server on every request.
- Passkeys are the sign-in method: WebAuthn in a browser on every platform. A password is only a fallback.
- A person may add an authenticator app to their password: a password sign-in then also asks for the app's code or a backup code. It is optional, and a passkey never asks for it, because it already proves a device the person holds.
- The desktop and phone apps sign in through the person's own browser with the device code flow, and get a session of their own. The phone opens the system's browser sheet for it. The app holds no passkey itself, because iOS accepts one only for a domain listed in the signed app and one build cannot list every company's domain.
- Sessions are listed per device; a person can close one device. A closed device's next contact clears its local chat list.
- On the phone, the app opens with Face ID or a fingerprint. This is the phone's own lock, not an approval step. The session key lives in the Keychain or the Android Keystore.
- A new device pairs by QR code from an existing device or from the installation screen.
- Accounts: the installation's first account is the superadmin, and every later account comes through an invitation the superadmin creates ([ADR-023](023-invite-only-accounts-with-a-first-superadmin.md)). Roles beyond superadmin and member come in phase 4 (plan 5.7).
- Only the sign-in and pairing endpoints are reachable without a session, with rate limits and audit records.

## Alternatives and consequences

| Option                               | Benefit                                                                                            | Cost or reason not selected                                     |
| ------------------------------------ | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| better-auth with passkeys (selected) | Phishing-resistant sign-in; sessions in the company's own database; plugins for Expo and passkeys. | The phone app signs in through a browser sheet.                 |
| System passkeys inside the phone app | No browser sheet.                                                                                  | The signed app must list each company's domain; it cannot.      |
| Passwords only                       | Simplest.                                                                                          | Weak for a single gate in front of every Bot.                   |
| An outside identity provider         | Mature features.                                                                                   | Company identity leaves the machine; another account to manage. |

## Implementation and evidence

[packages/auth](../../../../packages/auth/src/index.ts) configures better-auth with passkeys ([passkeys.ts](../../../../packages/auth/src/passkeys.ts)), email and password as the fallback, the Expo plugin and secure cookies; [schema/auth.ts](../../../../packages/db/src/schema/auth.ts) holds the generated tables; the [server](../../../../apps/server/src/application.ts) mounts `/api/auth/*`, and [createContext](../../../../apps/server/src/context.ts) reads the session per request. better-auth's two-factor plugin checks the authenticator app's codes ([two-factor.ts](../../../../packages/auth/src/two-factor.ts)). The web client uses better-auth's React client. The phone app asks the same endpoints itself, because it keeps a session for each workspace. The first-account superadmin and invite-only sign-up are implemented ([ADR-023](023-invite-only-accounts-with-a-first-superadmin.md)). On the web a person creates an account with a passkey (the first account or through an invitation) and signs in with one; the relying party is the trusted address the person opened Novogent at, so each address in `BETTER_AUTH_URL`, `CORS_ORIGIN` and `TRUSTED_ORIGINS` keeps its own passkeys ([security architecture](../references/security/architecture.md)). The desktop app signs in through the person's browser with better-auth's device-code flow, so a passkey is its main way in too and the password the fallback. On the web, Settings > Sign-in and security lists the person's passkeys, the password, the authenticator app and signed-in devices and closes one device or all others; a closed device's next request is refused and its notifications stop. The phone app signs in through the phone's browser, with a password or with a pairing code from a signed-in device, and has an app lock with Face ID, a fingerprint or the phone's passcode. Rate limits beyond better-auth's production default and the pairing code's own are not implemented. Plan S4 is answered for the web: better-auth's passkey plugin registers a passkey before an account exists through a server-issued ticket, and a passkey binds to one domain, so a passkey made at one trusted address does not sign in at another, and an installation reached by IP address uses the password there. Its native half is answered by the browser sheet: iOS and macOS system passkeys need the domain listed in the signed app's associated-domains entitlement and served in an `apple-app-site-association` file, which a single app build cannot list for every company's own domain.

## Verification

Sign-in with a passkey, through the browser on the phone, reaches the Bot roster on web, iOS and Android; a request without a session is refused; closing a device refuses its next request; a sign-up without an invitation after the first account is refused ([ADR-023](023-invite-only-accounts-with-a-first-superadmin.md)). Each is proven through the real client, with device evidence for the native parts.

## Revisit conditions

Revisit if iOS and Android let an app use passkeys for domains it does not list at build time, which would remove the browser sheet but not change the session owner.
