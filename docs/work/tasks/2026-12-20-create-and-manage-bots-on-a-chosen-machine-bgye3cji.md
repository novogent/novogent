---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn:
  - gaewkv8s
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:36.353Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:31:03.064Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:57.186Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T08:26:38.107Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T09:05:05.921Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T09:05:06.164Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Create and manage Bots on a chosen machine

## Objective

Let a person create, configure, duplicate, import, and remove a Bot on the intended installation while preserving the original first-run experience.

## Scope

Own `botAdmin`, `setup`, `company.joinBot`, Bot creation by chat, `packages/api/src/bot-making.ts`, setup and editor screens, and profile lifecycle in `packages/hermes/src/profiles.ts`. Keep a single owner onboarding and main Bot. Offer placement when more than one home exists. Check availability, allowed profile names, and name uniqueness on the destination. Handle existing profiles created outside Novogent.

Apply name, picture, color, role, instructions, answer style, model, tools, shared knowledge, policy, budget, memory, and plugin initialization on the correct host. Preserve weekly activity. Use the existing export contract for duplication and transfer. Keep secrets and sign-ins out of exports. Preserve audit references on removal and prevent deletion of a required main Bot.

## Acceptance criteria

- [x] A new Bot on a second home answers from that home with its selected settings and company rules.
- [x] Adding a home with a default profile cannot rerun company onboarding or replace its main Bot.
- [x] A duplicate or import receives a distinct identity and has no access to the source credentials.
- [x] An interrupted creation resumes at the incomplete step without a second profile or a false ready state.

## Verification

Exercise setup, create by chat and editor, change the avatar and instructions, then inspect the destination Bot Chat. Interrupt setup after profile creation and resume. Test same-name import and removal with disposable fixtures, including an offline target. Check the original remains unchanged.

## Evidence

- ad1946b covers profile placement, setup, transfers and recovery. The API suite passed 64 tests, the server passed four, and the Hermes archive and checkpoint tests and the installed gateway contract passed. Hermes, API, server, translations and web typechecks passed.
- The Bot editor passed eight web cases and three Electron cases. These exercised first run, selection after failure, setup by conversation, the editor, and a real template and reply.
- A TLS connection between two development homes on one Mac exercised a companion creation interrupted after appearance, resumption with the original identity, changed instructions, company rules, a fake-model reply, export, same-name rejection, duplication, import and setup by chat. All four disposable identities were distinct. Removal left the original and the primary unchanged. A disconnected target refused access.

## Notes

Never infer an identity transfer from an import. A copy creates a new Bot. Restore can preserve a binding only after explicit verification of the original identity.

The archive excludes credentials, sign-ins, sessions and runtime files. There is no content scan of arbitrary user-authored text. The placement control follows the Bot editor and Server settings. Separate physical computers and the native clients remain outside this evidence.
