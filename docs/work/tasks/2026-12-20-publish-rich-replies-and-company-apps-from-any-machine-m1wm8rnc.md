---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn:
  - h29yvbn8
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:38.200Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:33:06.997Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:29.995Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:58.870Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T01:54:08.043Z
    actor: claude-code-16318b39
    action: transition
    from: ready
    to: draft
    reason: "Add the home-bound parts of company apps: source folder, the app's Bot, the server part, name collisions and guide versions."
  - at: 2026-12-21T01:54:31.599Z
    actor: claude-code-16318b39
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-21T01:54:36.243Z
    actor: claude-code-16318b39
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T10:43:23.129Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T12:10:36.143Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T12:10:36.389Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Publish rich replies and company apps from any machine

## Objective

Let a Bot on any enrolled machine publish a rich answer, reusable view, or company app that works on another device with the reader's permissions.

## Scope

Cover the `views`, `pages`, and `apps` routers, their records, `packages/api/src/apps/`, chat renderers, `packages/core/src/apps/`, web components, and the plugin's publishing guide. Resolve source folders, pictures, artifacts, and proof requests through the owning Bot. Preserve Markdown, diagrams, charts, widgets, live cards, page validation, review, version history, and removal.

Publish an immutable version from the shared file contract. Keep company app collections and revisions central. Preserve the isolated frame, expiring grants, allowed origins, action restrictions, error reporting, audit and undo. Bind bridge messages to the actual frame, version, viewer, and Bot. Route hidden prompts to the correct author without conferring new rights.

An app's source folder lives on the home of the Bot that built it. Publishing names that home, by default the publishing Bot's. The main home reads its own folder directly. A remote home packs its folder through Novogent's plugin under the same build limits, unless Hermes offers a file transfer of its own. Each version records its home. The manifest's `bot` is resolved within that home and stored as the company Bot ID, never as a profile name. A prompt from the app reaches only that Bot. Never fall back to a namesake on another home. While its home is offline, the prompt reports `UNDELIVERED`.

An app's server part (`apps.backend`) runs as a dashboard plugin. Only the main installation's dashboard is reachable from the server. Run every server part there from the files stored with its version, whatever home published it. Record which installation runs it. While that installation is unreachable, a call reports the server part unavailable. Only an owner publishes a server part, as today.

App names stay company-wide. A publication from another home under an existing name becomes that app's next version, recorded with its home and undone like any version. Each home's plugin carries the guide and the app template (`references/apps.md`, `assets/app/`). [Machine maintenance](2026-12-20-install-and-maintain-hermes-machines-independently-zm07g8nr.md) keeps those plugin versions equal, so a Bot on any home builds from the same template.

## Acceptance criteria

- [x] A remote Bot's reply renders its own assets and updates live company values in web and desktop.
- [x] A view or app survives its publisher going offline and reports any unavailable dynamic action.
- [x] A forged frame message, expired asset grant, or wrong Bot reference cannot read files or invoke an action.
- [x] Conflicting publications and record writes preserve the last accepted version and its history.
- [x] An app built on a second home publishes with that home on its version. Undo restores the previous version and its home.
- [x] With the same profile name on two homes, an app's prompts reach only its own Bot. An offline Bot gives `UNDELIVERED`.
- [x] A server part published from a second home runs on the main installation. An unreachable installation gives an unavailable error and never a call to another home.
- [x] A publication under an existing app name from another home becomes that app's next version, attributed to its home.

## Verification

Publish from a second home, render on the first, invoke an allowed action, and inspect its target. Test a disallowed action through the frame, a missing image, a stale revision, and a disconnected author. Publish the same app name from both homes with colliding profile names. Call a server part while the main installation's dashboard is down. Exercise the real page proof and app smoke paths.

## Evidence

- c09285ed validates the source installation at publication, keeps immutable versions on the company server, and binds frame actions, problems and hidden prompts to an authenticated viewer, session, version and Bot. ADR-028 describes the boundary.
- A local TLS run published the same folder name from both Hermes homes. The remote prompt appeared only in its Bot Chat. A forbidden action was refused. Undo restored the previous source and Bot, and disconnect left the app readable while refusing further prompts. Tests cover record conflicts, replacement of a profile, forged and expired grants, stale revisions and page proof routing for an offline publisher.
- The real browser app case published, opened the frame, persisted a record and removed the app. The view and proof case rendered data, rejected invalid data, detected an unknown icon and exercised the company catalog. The desktop and web rich reply cases rendered math, a diagram and an interactive page, sent its hidden prompt and opened a second conversation by its decoded company Bot ID.

## Notes

Follow ADR-025 and ADR-028. Keep app permissions separate from the machine that supplied the files. Do not serve raw remote paths or executable server code.

A server part on the main installation sees only the main profile's keys. A part that needs a service of another home asks that home's Bot through an action instead. `packages/api/src/apps/desk.ts` currently reads folders from the main home (`folder.readTree(hub.api, …)`) and checks `manifest.bot` as a profile there. `packages/hermes/src/app-backends.ts` places server parts on the main profile.

The two gateways used the same Mac. Company app backends run on the primary installation. A remote publisher cannot cause backend code to run there. iOS and Android remain outside the current platform phase.
