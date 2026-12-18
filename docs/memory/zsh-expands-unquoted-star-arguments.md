---
id: zsh-expands-unquoted-star-arguments
type: trap
scope:
  - "**"
created: 2026-11-28
verified: 2026-11-28
links: []
tags:
  - shell
  - zsh
---

# zsh expands unquoted workspace:* and --include=*.ts arguments

In zsh, the shell agents run here, an unquoted argument holding `*`, such as `workspace:*` or `--include=*.ts`, is a glob; with no match zsh aborts the whole command with `no matches found` instead of passing the text through.

**Why:** bash passes an unmatched glob through unchanged, so a command copied from documentation works in one shell and fails before it starts in the other.

**Apply:** Quote such arguments: `'workspace:*'`, `--include='*.ts'`, and scope globs such as `--scope 'packages/hermes/**'` for ctx remember.
