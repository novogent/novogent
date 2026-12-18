---
id: parity-with-a-reference-covers-when-each-call-runs
type: feedback
scope:
  - packages/api/src/lookout
  - apps/web/src/components/chat
created: 2026-12-18
verified: 2026-12-18
links:
  - packages/api/src/lookout/prompts.ts
  - packages/api/src/schemas/lookout.ts
tags: []
---

# Working like a reference product means each step does what the reference's does

A request to build a feature that works the way another product's does covers what each step of its flow does, not only its screens and choices: which call produces each piece the person sees and when, and where each choice puts its result. The reference's prompt labels, output format and interface strings show both.

**Why:** Side notes matched the reference's screens and choices in commit 79bda09 but differed in two steps: opening a note asked the model for an explanation the reference writes in the same check as the note, and asking the Bot attached the note unseen to the next message where the reference quotes it, editable, in the empty message box and refuses a box that holds text.

**Apply:** When studying a reference flow, list every step with the call behind it, its output fields, the moment it runs and where its result lands, map each to the Novogent step that matches it, and name every deliberate difference in the report's first lines.
