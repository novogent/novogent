---
name: novogent
description: "Every procedure for working on Novogent, the self-hosted system that runs a company with AI employees (Bots) on Hermes Agent. Load it for any Novogent code, schema, contract, screen, Bot, installer, test, decision, review, commit or document, and pick the references that match the work. Areas: ownership and decisions, the Hermes connection and plugin, the oRPC API, SQLite data, the web, native and desktop apps, security, installation and release, performance. Interface craft: accessibility, journeys and copy, layout, typography, color, polish and motion. Procedures: choosing a design, briefs and work records, research, delegation, diagnosis and proof, reviews, commits, corrections and writing. On request: building from a design file, stress tests, state workbenches, design variants, a security audit, explaining how an interface was built, technical illustrations."
---

# Novogent procedures

This file routes. The references hold the procedures, and each one names the decisions, topics and traps of its subject.

1. **Match the work, not the words.** Read every row below whose work you are about to do, and no other. A keyword in the request is not a match. Work that no row covers needs no reference.
2. **Read the reference before the first edit.** It is the instruction set for the work, not a lookup for when you are stuck. Its Scope names the neighbour to use instead when you opened the wrong one.
3. **Read every area the work crosses.** The row that leads is often not the only one. A new capability or module adds [hermes](references/hermes.md), which settles what Hermes already does. Data that leaves the installation, a push or a usage event included, adds [security](references/security.md), and so does content from outside that a screen renders. A native half adds [mobile](references/mobile.md), a web half [web-ui](references/web-ui.md). Read them in the order the contract flows: Hermes, then data, then the API, then the screens.
4. **Add the procedure for the kind of work.** An area says how its part of the system is built. A procedure says how to review, diagnose, delegate, commit or write, whatever the area.
5. **Open topics on their condition.** The References section of each file says when a topic under `references/<name>/` is needed. Read that one, not the folder.

## Areas

| Work | Read |
| --- | --- |
| An unsettled owner or runtime boundary for a behavior, a contract several owners share, a request that an accepted decision may rule out, a decision record to write or amend | [architecture](references/architecture.md) |
| Whether Hermes already offers a capability; `packages/hermes`: the processes it starts and what they inherit, gateway attach, methods, events, Bot profiles and the Bot Chat; `hermes-plugin/`; the development Hermes; a Hermes update | [hermes](references/hermes.md) |
| An oRPC procedure, its zod schemas, streams, errors and authentication; the typed clients; shared client logic in `packages/core` | [api](references/api.md) |
| Novogent's own SQLite: Drizzle tables, migrations, company records with their audit and undo. What Hermes stores is [hermes](references/hermes.md) | [data](references/data.md) |
| A web page or route: what it shows, what it leads with, how it is built; `packages/ui`, design tokens, the Bot face, Turkish and English strings, the PWA | [web-ui](references/web-ui.md) |
| A native screen or flow on iPhone, iPad or Android, push notifications, Swift system extensions | [mobile](references/mobile.md) |
| The Electron shell: tray, badge, global shortcut, native notifications, `novogent://` links | [desktop](references/desktop.md) |
| A trust boundary: sign-in, sessions, secrets, the attach ticket, what a Bot reaches on the host, remote access, untrusted Bot output, data that leaves the installation | [security](references/security.md) |
| How Novogent is installed, run, exposed, backed up, updated and released on a company's machine; containers, license, telemetry | [operations](references/operations.md) |
| A slow request, screen, query, stream, bundle or startup, reported or at risk | [performance](references/performance.md) |

## Interface craft

One concern of an interface, on web or native. When the screen itself changes, [web-ui](references/web-ui.md) or [mobile](references/mobile.md) leads and sends you here for the concern that is the substance of the work.

| Work | Read |
| --- | --- |
| WCAG 2.2 AA: which requirement applies, semantics, keyboard, focus, names, announcements, target size, zoom, reduced motion | [accessibility](references/accessibility.md) |
| A journey across screens or time: onboarding, navigation, waiting on a Bot, error recovery; writing or reviewing the words of an interface | [ux](references/ux.md) |
| Spatial structure of content whose importance is settled: spacing, grouping, alignment, reading order, responsive structure, safe areas, room for longer strings | [layout](references/layout.md) |
| How text renders: type roles, sizes, line height, measure, wrapping, truncation, figures, fonts | [typography](references/typography.md) |
| Choosing, changing or auditing color: token use, measured contrast, gamut, ramps, Bot hues. Whether a pair must pass is [accessibility](references/accessibility.md) | [colors](references/colors.md) |
| Surfaces, icons and motion once the interaction works: radius, elevation, press feedback, enter and exit, a review of motion code | [ui-polish](references/ui-polish.md) |

## Procedures

| Work | Read |
| --- | --- |
| An unclear product outcome, or competing approaches, before a brief exists | [brainstorming](references/brainstorming.md) |
| Requirements into a brief, spec, slices or handoff; the build cycle of a new product module; authorized `docs/work` records | [work](references/work.md) |
| A question that needs outside evidence before a decision: how a library, Hermes or a provider behaves at our version, what a standard requires, market facts | [research](references/research.md) |
| Handing a unit to a worker agent: whether to, the brief, the model, judging the result; your limits when you received a brief | [delegation](references/delegation.md) |
| A failure whose cause is unknown; whether a test, check or audit proves what it claims; proof that something is unused | [verification](references/verification.md) |
| Reviewing a diff, branch or pull request across several concerns | [review](references/review.md) |
| Reviewing the interface quality of a screen, a flow or the interface part of a change, with one ranked report and a verdict | [interface-review](references/interface-review.md) |
| A commit message, staging, and committing a finished unit in the shared checkout | [commit](references/commit.md) |
| A correction from the maintainer, so that the mistake's class fails the next time it is written | [correct](references/correct.md) |
| Documentation, decision records, rules, guides and reports as the substance of the work | [writing](references/writing.md) |

## On request

Read these only when the user asks for the thing itself. None of them follows from ordinary work on a screen.

| Work | Read |
| --- | --- |
| Building interface from a Figma file or a design image so that it matches | [build-design](references/build-design.md) |
| Stress testing one web component with worst-case content | [break](references/break.md) |
| Seeing or working through every state of one web component | [state-machine](references/state-machine.md) |
| Exploring alternative designs for one piece of interface | [variant](references/variant.md) |
| A full security audit or source pen-test with report artifacts | [security-audit](references/security-audit.md) |
| How a website, a visual effect or an animation was built | [explain-interface](references/explain-interface.md) |
| A technical drawing of an object or a concept: exploded view, section, layers. It also answers a request for a drawing to make a part from | [teardown](references/teardown.md) |

## Prose

Every reply and every text a person reads follows [unslop](references/writing/unslop.md) from the first reply on (AGENTS.md "Load unslop at session start").

## Decisions

Every architecture decision is a record in [decisions/](decisions/), listed once in [the catalog](../../README.md#decision-catalog) with the area that owns it and a table that finds the decisions for a change. An accepted record outranks the references. Cite it by number, and edit it in place when the decision changes ([ADR-040](decisions/040-agent-operated-repository.md)).

## Keep it true

When your change makes a reference wrong, correct the reference in the same commit: an agent that reads it later has nothing else to go by. [The authoring contract](../../README.md#author-novogent-procedures) says where a new procedure, topic or decision goes, and `pnpm skills:check` checks its shape. The other skills in this folder are vendor guides to a framework or a tool. Where one disagrees with a reference or a decision here, this skill wins.
