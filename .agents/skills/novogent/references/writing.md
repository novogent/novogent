# Write for a reader

## Scope

Use when writing or reviewing prose a person or another agent reads: documentation, a decision record, a guide, a readme, a rule, a comment, a commit message body or a report. Interface copy in Turkish and English is [ux](ux.md), the form of a commit message is [commit](commit.md), and the structure of a work record is [work](work.md).

Inputs are the reader, what they do with the text, and the source that holds each fact. Output is text in its one right place that states the present system. [unslop](writing/unslop.md) applies to every reply from the first one on (AGENTS.md "Load unslop at session start"); this procedure adds placement and structure for text that stays.

## Procedure

1. Decide whether the text should exist. A report, a worklog or a summary of completed work does not (AGENTS.md "No narration documents"). A fact the source already states is linked, not copied.
2. Find the one owner with [the documentation standard](../../../../docs/standards/documentation.md): a repository-wide rule in `AGENTS.md`, a procedure or an area's current architecture in this skill, a decision in [decisions/](../decisions/), a trap in `docs/memory/`, an ordinary document under `docs/`, and a constraint on one line of code beside that line.
3. Read the owner and what links to it, then edit in place. Change every dependent statement in the same commit.
4. Pick the mode before the first sentence, with [technical writing](writing/technical-writing.md): a tutorial, a how-to, a reference and an explanation are different documents.
5. Describe the present system. State what holds and why, never who asked for it, who decided it, when they did, or how the text reached its current form (AGENTS.md "Describe the present system", "Keep credentials and personal data out"). Never name a product an idea came from (AGENTS.md "Everything in Novogent's own name").
6. Write each rule as a condition, the action and the response to failure, under a title that can be cited. A rule that no check enforces says so.
7. Run the [unslop](writing/unslop.md) pass last, over the whole changed text.

## References

- Before any prose, and for a review of existing prose: [unslop](writing/unslop.md), the catalog of patterns to remove.
- A document, a decision or a long explanation: [technical writing](writing/technical-writing.md), the sentence and structure rules with a review checklist.
- Placement, ownership and maintenance of `docs/`: [documentation standard](../../../../docs/standards/documentation.md).

## Failure handling

- When two documents state the same fact differently, find the owner from the source, correct it there and replace the other statement with a link.
- When a fact cannot be verified against source, mark it as unverified or leave it out. Do not write a plausible path, command or API.
- When a checker refuses the text (`pnpm emoji:check`, `pnpm attribution:check`, `pnpm agents:check`, `pnpm skills:check`), change the text rather than the check.

## Completion

The text sits with its one owner, every path and command in it was checked, dependent statements agree with it, and `pnpm exec oxfmt --check <files>` passes. The catalog or the procedure that should send a reader to a new document links it; a document nobody links to is not delivered.
