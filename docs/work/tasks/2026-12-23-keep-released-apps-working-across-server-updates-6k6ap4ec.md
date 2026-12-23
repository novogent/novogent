---
schemaVersion: 1
status: draft
priority: normal
owner: null
dependsOn: []
plan: jqcv8idx
reason: null
history:
  - at: 2026-12-23T19:20:27.900Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:29.496Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
---

# Keep released apps working across server updates

## Objective

A person whose store app is one release behind or ahead of the company's server keeps working.

## Scope

Define how long an API change stays readable by released apps, how a removal is announced through the minimum version, and a check that compares the API with the last released app. Amend AGENTS.md "No legacy before launch" and ADR-010 for the period after the first store release.

## Acceptance criteria

- [ ] A written rule says which app and server releases work together.
- [ ] A check refuses an API change that breaks a supported released app.
- [ ] The previous app release completes the main journey against the new server.

## Verification

Run the released build's native suite against the current server, and the check against a deliberately broken procedure.

## Evidence

<!-- Actual results go here. -->

## Notes

The version answer itself is built in the app plan.
