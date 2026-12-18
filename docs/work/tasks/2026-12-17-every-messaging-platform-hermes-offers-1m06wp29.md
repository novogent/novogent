---
schemaVersion: 1
status: done
priority: high
owner: null
dependsOn: []
plan: 3hkwmryl
reason: null
history:
  - at: 2026-12-17T07:47:11.836Z
    actor: claude-code-26bc0508
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-17T07:47:18.904Z
    actor: claude-code-26bc0508
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-17T07:47:19.122Z
    actor: claude-code-26bc0508
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-17T08:04:36.390Z
    actor: claude-code-26bc0508
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T08:21:40.372Z
    actor: claude-code-26bc0508
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-17T08:21:40.609Z
    actor: claude-code-26bc0508
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Every messaging platform Hermes offers

## Objective

A company owner connects a Bot to any messaging platform its Hermes supports (Slack, Discord, e-mail, Signal, Matrix, SMS and the others Hermes lists), not only Telegram and WhatsApp, from the Bot's Messaging page.

## Scope

Included: the list of platforms Hermes reports for the Bot's profile with their state; a form built from the fields Hermes declares for each platform, with secrets shown only as set or not set; turning a platform on and off; the allowlist and home channel Hermes keeps; Hermes's restart notice when a change needs the messaging gateway restarted; errors in Hermes's words. The guided Telegram and WhatsApp setups stay as they are.

Excluded: the hosted team relay, installing platform adapters from Hermes's catalog, and webhooks (routines already own them).

## Acceptance criteria

- [x] The Bot's Messaging page lists every platform Hermes reports for that Bot, with its connected, configured or off state.
- [x] The owner can set up a platform other than Telegram and WhatsApp through a form made from Hermes's field list, and Hermes saves it for that Bot only.
- [x] Secret fields are never sent back to the client; the page shows them as set or not set and can replace or clear them.
- [x] The owner can turn a configured platform off and on again.
- [x] A change that needs the messaging gateway restarted says so and offers the restart.
- [x] A refused change shows Hermes's message next to the field it concerns.
- [x] Every new string exists in Turkish and English, and the page passes the accessibility scan in light and dark.

## Verification

The Hermes-first check confirms `/api/messaging/platforms` and its write route on the development Hermes, profile-scoped. API tests with a fake Hermes API cover listing, saving a platform, secret masking, turning off, and a refused change. A smoke spec on the Bot's Messaging page sets up one generic platform with mocked Hermes routes and reaches the error state, at 390 px in Turkish with the accessibility scan in light and dark. A platform connected to a real service is a named gap.

## Evidence

Delivered in 691fb00 (`feat(api,web): set up every messaging platform Hermes offers`).

- Hermes-first, source review of the installed Hermes v1.0.5: `hermes_cli/web_routers/messaging.py` serves `GET /api/messaging/platforms?profile=` (each card's `env_vars` with `is_set`, `is_password`, `is_list`, a redacted preview and a value only for lists), `PUT /api/messaging/platforms/{id}` (validates every key before writing, 400 for a key the platform does not take, a redacted preview or a value rule, 409 for a listener conflict, `hot_served` from the running gateway) and `POST /api/messaging/platforms/{id}/test`; `hermes_cli/web_server_messaging.py` builds the catalog from the gateway's platforms and plugins. Novogent never sends Hermes's redacted preview back.
- Fixture execution: `packages/api/src/routers/messaging.test.ts` passes 10 of 10, among them: the overview lists Discord with its fields for the owner, without the redacted preview, the `.env` path or a non-https link, and leaves out the relay, webhooks and the API server; a member gets no fields; a save goes to `PUT .../slack?profile=bora` with the values, the cleared keys and the switch, and a save the gateway did not pick up turns `restartNeeded` on; turning off restarts messaging; Telegram is refused before Hermes; a refusal names the setting Hermes's words point at (by label), and a 409 belongs to the whole form; a member is refused `savePlatform`. `packages/core/src/messaging/messaging.test.ts` passes 8 of 8, among them another platform counting for the tile, the status words and the polling.
- Static checks: `check-types` of `@novogent/hermes`, `@novogent/api`, `@novogent/core` and `web`, and `pnpm lint`, pass.
- Local runtime against the development Hermes: `pnpm hermes:contract` passes on Hermes 1.0.5 with the fake model. On the smoke stack, "ada's Messaging page lists Telegram and WhatsApp" reads ada's real platform list from the development Hermes through the new schema and shows the other apps.
- Browser on the smoke stack: `messaging.spec.ts` "another app is set up from the settings Hermes declares" and "messaging off, a restart to finish" pass at 390 px in Turkish with the accessibility scan in light and dark (states `messaging-platform-refused`, `messaging-platform-saved`, `messaging-platform-member`): the list with the one in use first, the form with both required tokens, the values sent once with the switch on, Hermes's refusal under the Bot token, the saved form with the restart taking focus, and a member's view without settings.

Named gaps: no platform was connected to a real service, and the save routes were mocked in the browser (a real save on the development Hermes would write a Bot's `.env`). Hermes's home chat is shown when Hermes reports one; Hermes sets it from the chat (`/sethome`), and Novogent offers no way to change it beyond a platform's own home-channel setting. iOS and Android are not built (native work is closed); the desktop app shows the same web page and was not run separately.

## Notes

Existing pieces: `packages/api/src/routers/messaging.ts` owns the Telegram and WhatsApp flows, pairing requests and the gateway restart.
