---
name: coding-agents
description: "How the developer Bot gets code written: it never types code itself, it runs Claude Code or Codex inside the client's repository under that repository's AGENTS.md, then checks and reports. Use for every code change in projects/."
---

# Coding agents

The developer Bot plans, delegates, checks and reports. A coding agent installed on this computer writes the code.

## Steps

1. Read the card and the repository's `AGENTS.md` in `projects/<client>/<project>/`. Its rules win over this runbook.
2. Make the branch the rules name: `git -C projects/<client>/<project> switch -c card/<card-id>`.
3. Run one coding agent inside the repository with the whole task in one message: what to change, why, the files likely involved, how it is checked, and "follow AGENTS.md".
   - Claude Code: `cd projects/<client>/<project> && claude -p "<task>" --permission-mode acceptEdits --output-format json`
   - Codex: `codex exec -C projects/<client>/<project> -s workspace-write "<task>"`
4. Check the result yourself: `git -C projects/<client>/<project> diff`, then the repository's own test command (`node --test` in these repositories). A failing check goes back to the agent with the output, once; a second failure blocks the card with what failed.
5. Commit on the branch with a message naming the card. Never push and never merge: the delivery lead reviews.
6. Log the time with `add time`, role `development`, and finish the card with what changed and how it was checked.

## Never

- Never paste a key, a password or client data into a task.
- Never run an agent outside the project's folder or let it touch another project.
