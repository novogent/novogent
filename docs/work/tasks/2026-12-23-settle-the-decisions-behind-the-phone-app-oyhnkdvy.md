---
schemaVersion: 1
status: done
priority: high
owner: null
dependsOn: []
plan: v18o39h1
reason: null
history:
  - at: 2026-12-23T19:19:50.442Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:19:51.988Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:36.441Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-23T19:26:58.533Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: ready
    to: draft
    reason: The app has to take most updates without a new native build, which adds a task and widens the decisions.
  - at: 2026-12-23T19:27:03.303Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:27:06.810Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-23T19:27:08.655Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-23T19:28:30.881Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-23T19:28:31.187Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Settle the decisions behind the phone app

## Objective

Bring the decision records and the agent contract in line with what the phone app will do, so every later task builds on one answer.

## Scope

Amend in place:

- ADR-012: sign-in runs in the phone's system browser with the device code flow the desktop app uses, because one app build cannot list every company's domain for system passkeys. QR pairing and the app lock stay.
- ADR-013: the app may use plain HTTP to a private or loopback address only. Every other address needs HTTPS.
- ADR-017: builds are local, with no Expo account or hosted build service. `packages/ui-native` replaces `heroui-native`. The app identifier is `com.novogent.bot` on both systems.
- ADR-018: Android uses the server's own Web Push sender through Google Play services, without a Firebase project, once the notification task proves it. iPhone delivery stays open until an Apple Developer account exists. Correct the record's claim that no Web Push exists.
- ADR-019: the chat list on the phone holds no message preview.

Add ADR-033: the app takes its code from the paired server, signed by the publisher, and what counts as a native change. Record why a hosted update service and a separate update address were not chosen.

Update AGENTS.md "Done means every platform" to say how native work resumes: a web feature finished while this plan is open is added to the plan's coverage table. Update the mobile reference and its architecture topic. Exclude any code change.

## Acceptance criteria

- [x] ADR-012, ADR-013, ADR-017, ADR-018 and ADR-019 state the choices above, each with its rejected alternative.
- [x] ADR-033 says where updates come from, who signs them, how a bad one is undone and when a new build is needed.
- [x] ADR-018 separates what is proven from what the notification task still has to prove.
- [x] AGENTS.md says which work must reach iOS and Android while the plan is open.
- [x] The mobile reference names no Expo project, hosted build or Firebase account as a requirement of development.

## Verification

`pnpm skills:check`, `pnpm agents:check` and `pnpm exec oxfmt --check` on the changed files. Read each amended record against the plan and the current source. Search the skill and `docs/` for statements the amendments make false.

## Evidence

- 2026-12-23: ADR-012, ADR-013, ADR-017, ADR-018, ADR-019 and ADR-022 amended and ADR-033 added, with the catalog, the mobile and security references, the mobile routing cases and AGENTS.md. `pnpm skills:check` and `pnpm agents:check` passed. A search of AGENTS.md, the README, `docs/` and the skill found no remaining statement that development needs an Expo project, a hosted build or a Firebase account.
- Source review only. The update design rests on reading `expo-updates` 58.0.25, and Android push without a Firebase project is stated as unproven.

## Notes

The remaining store decisions belong to the plan that publishes the app.
