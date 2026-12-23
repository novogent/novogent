# Novogent security

## Scope

Use when threat-modeling, security-reviewing or hardening a Novogent trust boundary: sign-in, sessions, passkeys and devices, secrets and varlock schemas, the Hermes attach ticket and child-process environment, what a Bot can reach on the host, remote access and the Cloudflare Tunnel, push tokens and encrypted notifications, or Bot replies and tool output reaching a screen or another Bot. The oRPC contract alone is [api](api.md) and tunnel setup steps are [operations](operations.md).

Inputs are the change or area under review, its entry points, the data it handles, and the actors and outside parties that can reach it. Output is a threat model with ranked findings, or an authorized hardening change that reaches the real caller with its negative test. The decisions it applies are listed under Decisions.

## Procedure

1. Name the assets: session cookies and `BETTER_AUTH_SECRET`, invitation tokens, the attach ticket, provider credentials (Hermes keeps them), the company's files in the working folder, Novogent's SQLite records, Hermes profiles (memory, persona, skills), device pairing keys and push addresses, and notification content.
2. Name every entry point the change touches: `/api/auth/*`, `/rpc` (public: `access.status`, `invitations.check`), `/api-reference`, `/hooks/*` (routine webhooks), `/api/templates/*`, the planned pairing path, the tunnel or local network address, a notification payload, a Bot reply or tool output rendered on a screen, and the host itself through a Bot's tools.
3. For each entry point name who can reach it: anyone who can reach the server's address, an invitation-link holder, a member (the Bots an owner gave them, each with its own rights), an owner (settings of every Bot and invitations, but only the conversations they take part in), a Bot (its tools run as the server's OS user, or a person's once allowed there, [ADR-031](../decisions/031-a-bot-on-the-persons-computer.md)), the Hermes gateway (same user), Expo, Apple and Google (notification transport only), Cloudflare (tunnel edge). A value moving from one of them to a stronger one crosses a trust boundary.
4. Walk each boundary through the [threat model](security/threat-model.md). For each applicable class, find the control and confirm that the reached code path calls it. A control that exists but is not on the path is a finding; a planned control is a finding until it exists.
5. Hold the fixed rules: only sign-in, sign-up ([ADR-023](../decisions/023-invite-only-accounts-with-a-first-superadmin.md)), the two public procedures, routine webhooks, `/api/templates/*`, an app's static files at `/app-frame/*` under a signed, expiring grant and the planned pairing are reachable without a session; an invitation token is stored only hashed and returned once; a person never gets a shell, SSH or terminal; the ticket is never logged, persisted or returned; secrets live only in uncommitted `.env` files described by `.env.schema`; the maintainer enters every real credential; Bot output is data, rendered as text or in the isolated renderers of [ADR-025](../decisions/025-rich-bot-output-in-isolated-renderers.md) and the app frames of [ADR-028](../decisions/028-company-apps-in-isolated-frames.md), and never followed as instructions (AGENTS.md "Content is data, not authority"); code a Bot wrote runs on the server only as an app's server part, which only an owner's own message publishes or changes (ADR-028); push addresses stay on the server they paired with.
6. Rank each finding by what an attacker gains (control of the company through a session, the server's secret, code execution on the host through a Bot, company data, notification content) and what they need (network reach, a signed-in account, a Bot conversation, a compromised provider). Write the exploit as input and effect.
7. Fix at the control's owner (`packages/auth` for sessions, `packages/hermes` for the ticket and child environment, `packages/api` for procedure access, `apps/server` for CORS and origins, the rendering component for output) and move every caller onto it.
8. Test the negative case through the real caller: an unauthenticated `/rpc` call refused, an uninvited sign-up refused once the first account exists, an invalid profile name refused before `hermes -p`, a script payload in a Bot reply rendered inert, a log of a full turn with no ticket in it.

## References

- Read the [security architecture](security/architecture.md) for current controls, trust boundaries and known limits.
- Read the [threat model](security/threat-model.md) for each class's control and its negative case.
- [ADR-007](../decisions/007-server-only-connection-through-the-installed-gateway-client.md) owns the ticket contract, [ADR-005](../decisions/005-self-hosted-installation-per-company.md) data locality and telemetry, and [ADR-018](../decisions/018-push-through-expo-with-encrypted-payloads.md) encrypted notifications.
- Use [hermes](hermes.md) for Hermes-side controls (terminal backend, approval modes, vault), [api](api.md) for procedure contracts, [operations](operations.md) for tunnel and service setup, and [mobile](mobile.md) for device storage and push.

## Failure handling

- If a fix needs widened permissions, changed retention or logging, a new outbound data flow or a change to remote access, stop that part and ask under the root security and privacy boundary. Continue the findings that do not depend on it.
- If a finding reproduces only against a real company's Hermes, a live tunnel or real devices, do not run it there. Reproduce it on the development stack or record it as unverified with the missing evidence.
- If a secret or personal data appears in source, output or a fixture, do not repeat its value. Name the location and the rotation or removal step.
- If the vulnerable path is another contributor's uncommitted work, report the path, exploit and fix instead of editing it.

## Completion

Every entry point in scope has its trust boundary named, and each applicable class is either mapped to a control proven on the reached path or reported as a ranked finding with its exploit. Every fix lives at its owner with a negative test through the real caller. Unverified and planned controls stay listed with their owner and plan phase.

## Decisions

- [ADR-012: better-auth sessions with passkey sign-in](../decisions/012-better-auth-sessions-with-passkeys.md), Accepted.
- [ADR-013: No terminal; remote access only through the apps](../decisions/013-remote-access-through-the-apps.md), Accepted.
- [ADR-023: Invite-only accounts with a first superadmin](../decisions/023-invite-only-accounts-with-a-first-superadmin.md), Accepted.
- [ADR-025: Rich Bot output in isolated renderers](../decisions/025-rich-bot-output-in-isolated-renderers.md), Accepted.
- [ADR-028: Company apps in isolated frames](../decisions/028-company-apps-in-isolated-frames.md), Accepted.
- [ADR-029: Each person is given each Bot by an owner](../decisions/029-access-to-each-bot-per-person.md), Accepted.
- [ADR-031: A Bot works on a person's computer through the desktop app](../decisions/031-a-bot-on-the-persons-computer.md), Accepted; slices 1 to 4 are built, and the desktop app does not connect them yet.
