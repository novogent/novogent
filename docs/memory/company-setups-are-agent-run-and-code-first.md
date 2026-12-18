---
id: company-setups-are-agent-run-and-code-first
type: feedback
scope:
  - scripts/dev/**
created: 2026-12-12
verified: 2026-12-17
links: []
tags:
  - company-setup
  - bots
---

# A company setup is agent-run, structured and code first

A company set up on an installation (Bots, skills, routines, working folder) is a company whose staff are almost all Bots, with people only in the field. Records are structured and split into many files by dataset and day, never one flat sheet per topic. Repeated work runs as code: calculators, cleaners, import maps, site recipes, browser automation and API integrations, with routines that run their script first and wake the Bot only when needed. The technology unit includes a developer Bot that never types code and sends software work to the coding agents installed on the computer, inside each project and under that project's own rules.

**Why:** A first setup of the development company b with single CSV files and manual procedures written as prose fell short: a company needs multi-file, daily tracked, structured records, a code path wherever possible, and a developer that works through Claude Code or Codex.

**Apply:** Before writing a company setup, design the record store, the commands, the queues and the jobs first, then write skills as command runbooks and Bot instructions on top of them. Check every command a skill names against the real tool.
