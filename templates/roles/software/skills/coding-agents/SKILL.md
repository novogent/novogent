---
name: coding-agents
description: "Getting code written: one coding agent inside the repository, under that repository's AGENTS.md, then your own check of the diff and the tests. Use for every code change in projects/."
---

# Coding agents

You plan, delegate, check and report. A coding agent installed on this computer writes the code.

## Steps

1. Read the card and the repository's `AGENTS.md` in `projects/<project>/`. Its rules win over this one.
2. Make a branch: `git -C projects/<project> switch -c card/<card-id>`.
3. Run one coding agent inside the repository with the whole task in one message: what to change, why, the files likely involved, how it is checked, and "follow AGENTS.md".
   - Claude Code: `cd projects/<project> && claude -p "<task>" --permission-mode acceptEdits --output-format json`
   - Codex: `codex exec -C projects/<project> -s workspace-write "<task>"`
4. Check the result yourself: `git -C projects/<project> diff`, then the repository's own test command. A failing check goes back to the agent with the output, once; a second failure blocks the card with what failed.
5. Commit on the branch with a message naming the card. Never push and never merge unless the company's rules say you may.
6. Finish the card with what changed and how it was checked.

## Never

- Never paste a key, a password or customer data into a task.
- Never run an agent outside the project's folder or let it touch another project.
