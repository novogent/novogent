# Design decision input

Use inside the current task/ADR when useful; this template is not a second document or status ledger.

- Outcome: actor, trigger, changed behavior and visible result.
- Audience: the company owner, a person on the team or a Bot, and the clients that show it; confirmed basis or the question that blocks target-dependent work.
- Existing contract: owning ADR/rule and the inspected producer/consumer.
- Requirements: explicit versus inferred; applicable variation and rejected combinations.
- Decision to resolve: the one architectural/behavioral choice not already settled.

| Option      | Strongest case                            | Contract/ownership fit        | Operator, failure and migration cost |
| ----------- | ----------------------------------------- | ----------------------------- | ------------------------------------ |
| Selected    | Explain why it satisfies the full outcome | Name semantic owner and seam  | Name recovery and bounded effects    |
| Alternative | Give its real advantage                   | Name the requirement it loses | Name concrete downstream cost        |

- Chosen direction and reason.
- Pre-mortem: the likely failure causes of the chosen direction, the owner or stored data each would force to change, and whether the choice is reversible by a code change.
- Useful refinements: benefit, scope, added verification and any genuine configuration/default requirement. Distinguish a hypothesis from observed value.
- Reacher and registration changes.
- Negative case and acceptance proof.
- Durable home: ADR amendment, owning rule, authorized task Notes, or the current conversation.
- Unresolved reserved action, if any: exact target and existing authorization state.

Do not fill unknown facts with plausible APIs or call an unimplemented target current behavior.
