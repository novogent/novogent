# Prepare executable briefs and slices

1. Start with the requested outcome and current source. Identify the initiating actor and entry point (a screen, a Bot, a routine), the domain owner, the returned or stored result, and required platform, locale, theme and device variation.
2. Describe inputs and validation, authority, state transitions, concurrency, asynchronous effects (event streams, Bot turns, push), and recovery only where they affect this outcome. Resolve unspecified behavior that changes compatibility or policy rather than silently picking a default.
3. Use the section requirements in the [work contract](../../../../../docs/work/README.md#brief-and-proof) when records are authorized. For session-only planning, keep the same substantive scope and evidence without creating files.
4. Write one independently observable acceptance condition per checkbox in a real record. Connect each to a named caller and proof level. A registered helper, a generated route or a declaration cannot stand in for the requested behavior.
5. Split at usable outcomes. Each slice owns its implementation and the connection that makes it run. Isolate shared prerequisites only when their contract and integration consumer are explicit. Mark dependencies before assigning parallel ownership.
6. Define plan-level integration evidence that members cannot establish individually. Under AGENTS.md "No legacy before launch" a slice replaces the old path and its callers together, so no slice leaves a compatibility interval.
7. Before handoff, state which decisions are accepted, which are proposals, and which are blocked. Include exact verification commands already run and their results separately from proposed next commands.

For positive review, walk one slice from user action to observable result. For negative review, consider a missing mount or a client that never calls the new procedure and identify the acceptance condition that would fail. Keep this a read-only walkthrough unless fixture execution is authorized. If no condition exposes that break, strengthen the brief before marking it ready. A general request for a plan does not authorize stored records, subagents, or scheduling.
