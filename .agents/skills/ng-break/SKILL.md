---
name: ng-break
description: "Use only when the user explicitly asks to stress test or break one Novogent web component: renders the real component on a throwaway scratch route once per worst-case scenario (long and unbreakable text, Turkish and emoji, zero and many items, narrow containers, loading and error states), looks once, marks each visible break and reports it with the domain skill that owns the fix. Product states are ng-state-machine, design alternatives ng-variant, standards reviews ng-interface-review."
---

# Break a component

## Scope

Inputs are one component and where it renders in production. Output is a harness page on a scratch route that renders the component once per applicable scenario, with each break marked under its scenario's label, plus a findings table. The page is half the report, so it stays up until the user says they are done.

It observes rather than judges. A finding is something that visibly broke on the page, named in the vocabulary of the domain skill that owns the fix. Where [ng-variant](../ng-variant/SKILL.md) insists on the real page, this skill isolates on purpose: it checks whether the component defends itself when the content is worst-case. The run is build, look once and report, in minutes; nothing in it justifies instrumentation, browser debugging or a second pass.

It runs only on an explicit request, because an agent firing it after every component would litter the shared checkout with harness pages.

## Procedure

1. Scope one component. "The settings page" is not a component; the composer's text field is. Where the request spans several, list the candidates and ask which one. Restate in one sentence what it accepts, what it renders and where it will live.
2. Read the component's props, slots, states and rendered data, then walk [the scenario axes](references/scenarios.md) and keep only the axes whose cue matches. Write the kept scenarios down, one line each, and say in one line which axes you dropped and why.
3. Build the harness on a [scratch route](references/scratch-route.md): the real component imported untouched, rendered once per scenario in a single column with a short label above each instance. Labels, container widths and fixture props are everything the page adds: no fonts, themes, token swaps or probes of its own. Feed scenarios as props and fixture data in `-fixtures.ts`, use product-shaped data in Turkish and English, never wire live data and never import from the harness in product code.
4. Look once. Load the page a single time in a browser already at hand on the maintainer's running dev server, skim every scenario and note what visibly broke, such as "text escapes the field's right edge", never "spacing feels tight". A predicted failure is not a finding. With no browser or no running server, say so, hand over the URL and skip the findings table and page notes; never start the maintainer's servers unasked.
5. Mark each observed break in a one-line note under its scenario's label, in a single edit, so the page reads as the report on its own.
6. Report what broke and stop, in the table under "Report what broke" in [the checks](references/checks.md), each break with its owner: [ng-accessibility](../ng-accessibility/SKILL.md), [ng-layout](../ng-layout/SKILL.md), [ng-typography](../ng-typography/SKILL.md), [ng-colors](../ng-colors/SKILL.md), [ng-ui-polish](../ng-ui-polish/SKILL.md), [ng-ux](../ng-ux/SKILL.md) or [ng-web-ui](../ng-web-ui/SKILL.md) for a Bot face or shared component. Do not fix anything unasked; on a request to fix, follow the owner skill and re-render the failing scenarios.
7. Leave the page up. Remove it only on the user's word, following "Removal" in the scratch route reference.

## References

- [Scenarios](references/scenarios.md): the axes, the values on each and the cue that says whether an axis applies. Read it at step 2.
- [Scratch route](references/scratch-route.md): where the route lives, fixture placement, the running-stack rules and removal. Read it before writing the harness.
- [Checks](references/checks.md): the report table and the detection table to run before handing over.

## Failure handling

- If a scenario renders without the content it was fed, the harness is broken, not the component: fix the fixture plumbing and reload once before reporting anything.
- If the scoped validate hook refuses a harness file, follow the scratch route reference; never add a suppression, baseline entry or translation key for harness code.
- If the dev server is not running, do not start it. Hand over the harness, the scenario list and the URL, and say the look was skipped.
- If the component cannot render outside its page without editing it, say so and ask before adding a seam.
- If the component is a native screen, say the harness cannot host it and stop; name the shared logic a web harness could still reach.

## Completion

The harness renders the real, untouched component under every kept scenario, the dropped axes are named, each observed break is marked on the page and listed with its owner, and the hand-over says where the page runs and that neither it nor the regenerated route tree is to be committed. "Everything survived" with the scenario list is a complete report.

## Decisions

None owned.
