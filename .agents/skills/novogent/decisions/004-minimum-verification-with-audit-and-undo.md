# ADR-004: Minimum verification with audit records and undo

> Status: Accepted
> Date: 2026-11-27
> Basis: Minimum verification is the product default: Bots act without approval (approval mode `off`), and audit records and undo keep the company safe.
> Evidence: Source review

## Context

Novogent exists so a person can hand work to Bots instead of managing them. Approval prompts and confirmation dialogs turn every task back into the person's work and stall Bots that run around the clock. The company still needs safety: what a Bot or a person did must be visible and reversible, and some topics must reach a person.

## Decision

Minimum verification is the default operating mode for every installation.

- A given task is done. Bots do not ask for approval and settle obstacles among themselves through the problem-solving ladder in plan section 5.4.
- A person receives only the closed list of risks (by default: spending above the limit and recurring commitments, legal and identity matters, account health, goal conflicts) and the inputs only a person can give (a login nobody saved yet, a step that needs their own phone, passkey or identity).
- A Bot gets past the obstacles in its own browser itself when its task needs it: it signs in with the logins saved for it (Hermes's `browser_vault`, which fills a login only on the site it was saved for and never shows the password to the model), enters codes and solves captchas. It asks a person to take its computer over only for a closed-list topic, for an input only a person can give, and for a sign-in that also gives another app access or changes the account's security. A company that wants more of these steps for a person adds them to its closed list. Hermes asks a person before it fills in a saved payment card.
- An escalation arrives as a record with the rest of the work done: options, a recommendation, the cost of waiting and, where no option spends, sends, deletes or gives access, the silence default.
- Safety comes from audit records and easy undo. Do not add a confirmation dialog or an approval step where a record plus undo works. A destructive action with no undo is the case for a record that says so, not for a generic prompt.
- An action that leaves the company and has no undo (an email, an invitation, a message to someone outside) goes out at once by default and leaves its record under Decisions. A person who had to press Send for each message would be the bottleneck this decision removes. An owner can switch the company to hold them, and then each waits as a draft a person sends or cancels, while the Bot carries on with the rest. One case waits under either setting: work whose words somebody outside may have written, or that nobody here is known to stand behind, because such a text could otherwise make a Bot write to anyone in the company's name.
- An owner sets how far Bots decide alone, for the company, a team or one Bot, and the nearest setting holds. `standard` is the policy above. `independent` widens it to everything an undo brings back, closed-list topics included; money above the limit or recurring, binding statements, what could close an account and what cannot be taken back still reach a person. `guided` narrows it: what others notice goes to the Bot above first, spending needs a person and messages to people outside wait as drafts. A Bot may narrow its own level and never widen one, for the reason it may not loosen the policy.
- A company may tighten the policy: Hermes approval mode (`manual`, `smart`, `off`, default `off`) and its own closed-list items. Each tightening is itself a decision record.

## Alternatives and consequences

| Option                                    | Benefit                                         | Cost or reason not selected                                       |
| ----------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------- |
| Records and undo, closed list (selected)  | Work continues; people see only their own work. | Every company-layer write needs an audit record and an undo path. |
| Approval before each consequential action | Prevents some mistakes up front.                | The person becomes the bottleneck; Bots wait instead of working.  |
| No records, trust the Bots                | Least work.                                     | Nothing to review or reverse.                                     |

## Implementation and evidence

The operating policy, the audit log with its undo, escalations and held sends are implemented; [ADR-024](024-company-layer-on-hermes.md) names their owners. `holdSends` starts off ([policy.ts](../../../../packages/api/src/company/policy.ts)). The hook in [sends.py](../../../../hermes-plugin/sends.py) holds Hermes's own tools that reach someone outside, a connection's (MCP or connector) tool whose name or recipients say it sends, and the commands Hermes's email, message and call skills send with.

The level is a record with its undo ([autonomy.ts](../../../../packages/api/src/company/autonomy.ts)), told in the working-rules note of every turn, a routine's and a card's included. The server applies `guided` to sends in the same check as `holdSends`. The rest of a level is the Bot's judgment, as the policy's decision rights are, and the record of its decisions shows how it used it.

Three limits remain. A connection does not say whether its tool sends, so a tool with an unusual name goes out unheld, and one that posts inside the company's own chat service is held. A send from a browser, a script or another command is not seen; the policy tells the Bots to escalate with the text first. A Bot's reply in a chat that a person connected, such as Telegram, is the conversation itself and is not held.

## Verification

For each company-layer action: the action runs without a prompt, leaves an audit record naming the actor, and its undo restores the previous state and is recorded too. For a closed-list topic: the person receives the escalation record and the Bot continues the rest of the work. A tightened approval mode must reach Hermes and change the Bot's behavior.

## Revisit conditions

Revisit when measured use shows a class of action whose undo cannot restore the state, or when the maintainer changes the default policy.
