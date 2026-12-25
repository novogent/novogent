# ADR-030: Working rules for everyone, a team or a person

> Status: Accepted
> Date: 2026-12-22
> Basis: People repeat to each Bot how they want work done, and a rule kept in one Bot's instructions reaches no other Bot. In a workspace with several people each one has rules of their own, and none of them should have to wait for an owner to write one down.
> Evidence: Source review; API tests against a real database without Hermes; plugin tests

## Context

A Bot already reads its instructions (`SOUL.md`), the operating policy, the company facts, its memory and its skills. None of them holds how a person wants work done with every Bot. Instructions belong to one Bot. The policy says what Bots may do and only an owner changes it ([ADR-024](024-company-layer-on-hermes.md)). Memory keeps facts, found by likeness to the message, so a rule can be missed. A shared skill is read by everyone and cannot depend on whose turn it is, and Hermes does not load an always-used skill into a routine's run.

Hermes has no notion of a workspace's people or teams, so the records are Novogent's (rung 4, the Novogent server) and Novogent's plugin tells them (rung 3).

## Decision

- **A rule** has a title, a text and optionally `readWhen`, the work it is for. Without `readWhen` it is told in every conversation. With it the rule is a guide: the Bot sees its title and when to open it, and reads the text with `rules.get`.
- **Four scopes.** `person` holds in the turns that act for that person, with any Bot. `bot` holds in every turn of one Bot, whoever it works for. `team` holds for the people and Bots of a team of the chart ([ADR-024](024-company-layer-on-hermes.md)), named by its lead. `company` holds for every Bot. A rule never changes scope. A Bot that cannot tell which one is meant saves for the person and asks.
- **Anyone writes.** Each person writes their own rules, the rules of the teams they are in or above, the company's, and those of a Bot they manage ([ADR-029](029-access-to-each-bot-per-person.md)), in the app or through a Bot.
- **A Bot at work alone proposes.** A routine, a card or a conversation several people read writes no rule. The Bot proposes one, a change or a removal with `rules.propose`, which opens a `rule` decision for whoever answers for that scope. It holds for nobody until they accept it, by the rights they have then. A repeat, a proposal declined in the last 90 days and more than `RULE_PROPOSALS_MAX` waiting ones of a Bot are refused. A turn with nobody on record proposes none.
- **A lesson for its own work holds at once.** When a Bot at work alone proposes a rule for itself and the person it works for manages it, the rule holds from the next turn, because it changes nobody else's work and the change log takes it back. It may later change or remove only a rule it wrote this way. Work whose words somebody outside may have written still proposes, and so does a conversation several people read. A lesson a person took back is refused for 90 days.
- **One order.** The note lists the rules strongest first and names whom each is for. Binding rules come first, the widest scope on top, so a unit cannot loosen what a unit above it bound. The others follow from the nearest: the person's, the Bot's, the nearest team's and so on up to the company's. A person's request in the conversation comes before every rule that is not binding.
- **Whoever answers for a scope binds it.** An owner binds a company rule, the team's lead, anyone above the lead or an owner a team's, and whoever manages the Bot a Bot's. A person's own rule is never binding.
- **A rule grants nothing.** Rights ([ADR-029](029-access-to-each-bot-per-person.md)), budgets, the closed list and the approval mode are enforced where they are. The note that tells the rules says so first.
- **A change applies at once and is shown to whoever answers for it.** That is an owner for a company rule, and the nearest person at or above the lead for a team's. The change opens a decision of kind `rule` with the text before and after, who asked and why, and a notification. They keep it, undo it or edit the rule. The people who asked are told the outcome. A change by that person themselves opens nothing, and neither does a personal rule. A Bot's rule opens nothing either: like a change of its instructions, it is in the change log with an undo.
- **Until they answer, the earlier text holds for their own work,** and in turns nobody stands behind. Without this, somebody else's text would steer a turn that carries an owner's rights before the owner had read it. Since a forgotten record would keep the rule out of those turns for good, whoever it waits for is reminded after a day and then every three days, in one notification for all of them.
- **One open record per rule.** A newer change closes the waiting record and opens another that shows the same earlier text, so nobody approves a text they were not shown. Everyone whose change waits is told the outcome.
- **Personal rules are private.** No owner lists or reads them, and they stay out of the change log, which owners read. In a conversation several people read, no personal rule is told.
- **From another assistant.** An instruction in text a person pastes is a line in a list. It becomes one rule of theirs only when they tick it on `/bring-over`.
- **Room.** The text told in every conversation is limited per scope (`RULE_CHARS`), as are the guides (`RULE_GUIDES_MAX`). A save past the limit is refused with the numbers. What still does not fit in Hermes's note is counted in the note, never dropped in silence.
- **Upkeep.** The review Bot's weekly and nightly reviews name rules that contradict each other or no longer fit, and rules several teams share. They propose and change nothing, and leave personal rules alone.

- **A helper holds what its Bot holds.** A step handed to a helper (`delegate_task`) starts with the rules of the turn that briefed it.
- **The server away.** A conversation keeps the rules it holds. A new one gets the copy the plugin kept from this Bot's last answered turn, with its date: the company's, the teams' and the Bot's rules in the text their overseer has seen. A person's own rules are never written to that file, because any turn reads it. A home the company manages stops its Bots instead while the policy cannot be verified.

A copy of a Bot takes the Bot's rules along, and deleting a Bot deletes them. When a team is handed over, its rules move to the new lead with the rest and come back with the undo.

## Alternatives and consequences

- **A shared Hermes skill with references.** It loads the way the guide does, but it reads the same for everyone. Personal rules would be visible to all, the text an owner has not seen could not be withheld from their turns, and routines would not load it.
- **Only owners change company rules.** The simplest guard. Everyone else would wait for an owner to write down how their own work is done.
- **Approval before a company rule applies.** It turns each rule into a request. A record with an undo keeps people moving, and the owner's own work is unaffected until they answer.
- **A Bot that watches for changes.** A record written in the same transaction as the change cannot miss one. A Bot is used for what needs judgment: contradictions, age and overlap.

The cost is one call to the server before each turn, on this computer, and up to 10,000 characters in a conversation, told again only when they changed.

A model follows a rule or does not. Nothing here enforces one, `binding` included. What must not happen belongs in rights, budgets or the policy's closed list.

## Implementation and evidence

- Records: [`work_rule`](../../../../packages/db/src/schema/rules.ts). Every read and write goes through [rules.ts](../../../../packages/api/src/company/rules.ts). Procedures: [routers/rules.ts](../../../../packages/api/src/routers/rules.ts), contracts in [schemas/rules.ts](../../../../packages/api/src/schemas/rules.ts).
- The note: the plugin's [rules.py](../../../../hermes-plugin/rules.py) asks the loopback route `work_rules` before each turn. How a Bot writes a rule: [references/rules.md](../../../../hermes-plugin/skills/guide/references/rules.md).
- The page: `/company/rules`. The record: [rule-change.tsx](../../../../apps/web/src/components/company/rule-change.tsx) in the decision and For you screens.
- Missing: the page on iOS and Android, and the desktop app's own notification for a changed rule (Web Push carries it).
- Not verified: how well a real model follows rules, and when it offers to keep one.

## Verification

`packages/api/src/company/rules.test.ts` goes through the plugin's entry: whose turns hear a rule, what waits for whom, keep, undo and the change log's undo, a refused binding change, a team's lead and the limits. `hermes-plugin/tests/test_rules.py` covers the note, and `tooling/e2e/specs/smoke/rules.spec.ts` the page, the owner's answer and a Bot's turn that holds the rule.

## Revisit conditions

- Hermes gains rules per person or per team that also reach routines.
- Owners undo most company rules others write. Then a rule waits for the answer before it applies.
- The room runs out in real workspaces although long texts are guides.
