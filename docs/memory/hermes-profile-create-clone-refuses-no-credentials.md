---
id: hermes-profile-create-clone-refuses-no-credentials
type: trap
scope:
  - scripts/dev/setup-hermes.mjs
created: 2026-11-28
verified: 2026-11-28
links:
  - scripts/dev/setup-hermes.mjs
tags:
  - hermes
  - dev
---

# hermes profile create refuses --no-credentials together with --clone

`hermes profile create <name> --clone` cannot be combined with `--no-credentials`; Hermes refuses the pair. The development setup creates ada and bora with `--clone --no-alias`.

**Why:** Skipping credentials looks like the safe choice for test Bots, but the refused command makes execFileSync throw and stops setup-hermes.mjs at the first profile.

**Apply:** Keep `--clone --no-alias` in setup-hermes.mjs. The development home holds no real credentials anyway: its config.yaml points at the fake model with a fake key.
