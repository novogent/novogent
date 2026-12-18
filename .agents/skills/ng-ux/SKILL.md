---
name: ng-ux
description: "Use when designing or reviewing a Novogent user journey that spans screens, platforms or time before or apart from building it: task flows, entry points and navigation, onboarding and first-run, multi-step or asynchronous outcomes such as a Bot working or waiting for the person, error recovery, and interface copy in Turkish and English, including writing or reviewing labels, errors, empty states and notifications on their own. Produces a flow brief that web and native work implement. Composing one page belongs to ng-web-ui; native screens to ng-mobile."
---

# Novogent user experience

## Scope

Inputs are the actor, the job they are trying to finish, the surfaces involved (web, iOS, iPadOS, Android, desktop where it applies), the existing routes and records, and any stated constraints. Output is a flow brief in the form of [the flow brief template](references/flow-brief.md), or a ranked review of an existing journey. Implementation stays with the surface skills; a design request ends with the brief. A copy-only request (write or review the strings of one screen or component) runs step 6 alone and returns the keys and their text in both languages, or copy findings in the format of [interface copy](references/interface-copy.md).

## Procedure

1. Name the actor (the company owner, a team member, or a Bot whose flow ends in a person) and the job in their words, with the event that starts it and the result that ends it. Read the [product catalog](../../../docs/product/README.md) before designing a flow the product already describes, and test it against "ask less of the person".
2. Map where the journey starts: the roster, a Bot's chat, a push notification, a "Waiting for you" card, a deep link or an empty state. Run `pnpm ctx find <words>` for the routes that exist today (`apps/web/src/routes`, `apps/native/app`), label a planned screen as planned, and name what the person sees when a dependency or the server is unreachable.
3. Write the steps as decisions, not screens. For each step state what the actor must know, what they decide, what the system does, and how they undo or leave. Remove a step a Bot or the system can decide itself (AGENTS.md "Minimum verification is the product default").
4. For every step, fill the state inventory in the [flow brief](references/flow-brief.md): loading, empty, denied, error, partial, success, disabled, overflow, stale, offline, and for work a Bot performs: sent, thinking, working, waiting for the person, done and failed, which the Bot face carries. Each state names its copy and the action that moves the actor forward.
5. Design recovery. A failed step keeps the actor's input, says what failed in terms of their task, and offers the next action. Long work shows progress the actor can leave and return to. An irreversible action names its consequence; a reversible one acts and offers undo.
6. Write the copy as translation keys in `packages/i18n` with both a Turkish and an English entry, following [interface writing](references/ux-writing.md) and the method and rules in [interface copy](references/interface-copy.md). Use the main-screen words (Bot, Chat, Routine, Task), never profile, session, cron or toolset, and check that the copy survives Turkish length at 390 px.
7. Hand the brief to the surface skill: [ng-web-ui](../ng-web-ui/SKILL.md) for web pages and forms, [ng-mobile](../ng-mobile/SKILL.md) for native screens. The brief's acceptance section becomes the `pnpm smoke` spec that proves the flow on the isolated stack, and names what the spec cannot reach.

## References

- Use [interface writing](references/ux-writing.md) for labels, errors, empty states, confirmations and notification text.
- Use [interface copy](references/interface-copy.md) for the string inventory, voice and tone, the copy rules, their detection table and the copy review format.
- Use [copy patterns](references/copy-patterns.md) for destructive-flow and status templates, plural keys and locale formatting.
- Use [the flow brief template](references/flow-brief.md) for every design output and as the checklist for reviewing an existing journey.
- Read the [design system](../ng-web-ui/references/design-system.md) for screens, Bot face states and vocabulary.
- Use [ng-api](../ng-api/SKILL.md) when a step's outcome depends on the event stream or error semantics of the Bots API.

## Failure handling

- If the actor, the starting event or the finishing result cannot be stated, ask for that before designing screens. Continue with the parts of the flow that do not depend on it.
- If a step needs data or an operation that no owner provides, list it as a dependency with its owning skill instead of designing around an invented capability.
- If the requested flow conflicts with an existing rule, such as the closed list of risks that reach a person, keep the rule and design the denied or disabled state; changing the rule is a separate decision.
- If a review finds a defect in an implemented flow, report the step, the state and the actor's consequence. Repairs follow the surface skill under the root implementation rules.

## Completion

The brief names the actor, trigger, result and every step as a decision, with each step's full state inventory, copy keys in both languages and recovery path. Every entry point and dependency maps to a real route, capability or named gap, and each platform is covered or named as a gap. The acceptance section lists the smoke-spec steps, widths and states that will prove the flow on the isolated stack.

## Decisions

None owned.
