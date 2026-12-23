---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - ndkvyxz5
  - fby8mdkv
plan: v18o39h1
reason: null
history:
  - at: 2026-12-23T19:20:17.642Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:19.456Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:41.374Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
---

# Run the company from the phone

## Objective

An owner reads and changes how the company works without a computer.

## Scope

Build the company overview, organization, budget, usage, reports and scorecards, policy, rules, templates, the plan, company memory and its team view. The organization uses a list that opens level by level on a phone and the chart on an iPad. Charts carry a table or a text of their values.

## Acceptance criteria

- [ ] Each company page shows the web's figures for the same period.
- [ ] A changed budget, rule or policy takes effect and can be undone.
- [ ] The organization can be read and rearranged on a phone without a drag.
- [ ] A template can be read, adapted and applied after the owner's yes.
- [ ] A member without the right sees neither the change nor the figures reserved for the owner.

## Verification

Native specs on both systems against a demo company, comparing figures with the API. Cover one change and undo on each page that writes, and a member account.

## Evidence

<!-- Actual results go here. -->

## Notes

The scorecard and reports are long. Keep the reading order of the web page.
