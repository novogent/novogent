# Interface copy

The principles, detection patterns and reporting format for writing and reviewing interface copy. [Interface writing](ux-writing.md) holds the Novogent voice and patterns table; this file adds the method and the rules behind them.

## Inventory the existing strings first

Before writing or reviewing, find where the copy lives and read the copy around the change:

1. Search for the translation call (`t(` from `useTranslation` in `@novogent/i18n`) and the catalogs in `packages/i18n/src/locales`: `en.ts` is the key source and `tr.ts` is typed to have exactly its keys. Copy may also come from the API as an error code, which the client maps to a key.
2. Check terms against the [glossary](../../../../docs/glossary.md), then list the noun used for each object and the verb used for each action, as in "project" or "workspace" and "Delete" or "Remove".
3. Note the case used per element type and any voice or content style guide.

New copy uses the terms on that list. A synonym is a finding only where the same thing is named two ways.

## One voice, one vocabulary

The product has one voice and its existing copy establishes it. A local edit does not get to invent a new one. If it's "Archive" in the menu, it isn't "Move to storage" in the toast.

A multi-step flow uses one vocabulary throughout: "Get started" to enter, either "Continue" or "Next" to advance, "Done" to finish. Tone flexes with the stakes:

| Context                           | Tone                          |
| --------------------------------- | ----------------------------- |
| Success, onboarding, empty states | Warm, can be light            |
| Routine actions, settings         | Neutral, minimal              |
| Errors, destructive confirmations | Calm, plain, zero playfulness |
| Data loss, security               | Serious, explicit             |

## Address the reader directly

In instructional copy, write "you", not "the user". In errors, "we" reads as deflection, so prefer "Unable to load content. Check your connection and try again." An established first-person voice can stay in low-stakes copy where it still reads clearly.

Use possessives sparingly: "Favorites" beats "Your favorites". Never mix perspectives in one flow, such as "My account" beside "Your settings".

## Plain words over clever ones

Choose words a tired reader gets on the first pass, and delete every word that does no work. No idioms, no colloquialisms and no humor that won't translate.

Skip unnecessary gender: "Subscribers can post recipes", not "each subscriber can post his or her recipes". Match the input device: "tap" on touch, "click" with a pointer, "select" when both are possible.

## Build strings whole

Never assemble a sentence from fragments around a variable (`"You have " + n + " new messages"`), because word order changes per language. Write one message with placeholders, and use the locale's plural rules rather than `n === 1 ? "" : "s"`. Many languages have more than two plural forms. Novogent uses i18next keys with `_one` and `_other` suffixes and `{{count}}` interpolation. Format numbers, dates, durations and percentages through `Intl` with the active locale, never by hand in the string. Recipes are in [copy patterns](copy-patterns.md#plurals-and-placeholders).

## Verb-first buttons

A button label starts with a verb naming the action: "Send", "Save draft", "Delete project". Never "OK!" or "Let's go!".

An icon-only button's accessible name follows the same rule. It names the action, "Delete project", never the glyph, "Trash icon". The attribute that carries it is `ng-accessibility`'s.

## Links describe their destination

Link text makes sense out of context, because screen-reader users navigate by a list of the page's links. Write "Read the billing docs", never "Click here".

A bare "Learn more" breaks down as soon as two appear on one page. Suffix each one: "Learn more about exports".

## One capitalization policy

Pick title case or sentence case per element type, then apply it to every instance of that type. Novogent's policy is sentence case for every element type, buttons, tabs, headings and menu items included (Turkish follows its own capitalization, with `lang="tr"` set so `i` and `İ` map correctly). "Save Changes" beside "Discard changes" reads as sloppiness.

## Settings describe the ON state

Label a toggle for what happens when it is on. "Send read receipts" lets users infer the off state; "Don't send read receipts" turns the toggle into a double negative.

Link straight to a referenced setting rather than describing the path to it: a "Notification settings" link, not "Go to Settings > Notifications > Email".

## Errors say how to fix, next to where it broke

An error is an instruction, and it belongs beside the field that failed:

| Bad                         | Good                                                 |
| --------------------------- | ---------------------------------------------------- |
| That password is too short  | Choose a password with at least 8 characters         |
| Invalid date                | Enter a date as DD/MM/YYYY                           |
| Oops! Something went wrong. | Unable to save. Check your connection and try again. |

No blame, no "oops" and no exclamation marks. Phrase hints positively, as in "Use at least 8 characters" rather than "Don't use fewer than 8". Show a known requirement as helper text before input, not only in the error. When the same error keeps firing, redesign the interaction so it cannot happen.

## Undo beats confirmation

Prefer undo when the action can be reversed and people perform it often, such as archiving, moving or deleting into a trash. Act at once and offer undo in the result: "Project archived. Undo".

Confirm before acting when the action cannot be reversed, affects other people or destroys many items at once. The confirmation repeats the consequence, so the dialog is answerable without reading the body:

- The title names the action and the object, "Delete 'Q3 report'?", never "Are you sure?".
- The body says what is lost and what cannot be recovered, with counts where they apply.
- The buttons are verb plus object, `Delete project` and `Cancel`, never `Yes` and `No`.
- For an account, a workspace or a repository, ask the person to type the object's name.

Templates are in [copy patterns](copy-patterns.md#destructive-flows). The destructive button's distinct color is `ng-colors`'.

## Empty states point forward

An empty state says what this place is and how to fill it, and offers one clear next action:

```html
<!-- Bad: a shrug -->
<p>No results.</p>

<!-- Good: orientation plus a next step -->
<p class="font-medium">No projects yet</p>
<p class="text-muted-foreground text-sm">Projects keep your tasks and files together.</p>
<button class="mt-4">Create a project</button>
```

A filtered empty state names the query and offers an exit: "No results for 'quarterly'. Clear filters". Never park persistent information in an empty state. It disappears the moment content exists.

Loading, saving and success copy is in [copy patterns](copy-patterns.md#status-copy). Novogent states every empty, narrowed, failed, denied and missing state with a reason and a way forward: `EmptyState` in `apps/web/src/components/states.tsx`, `ListSkeleton` rows after 120 ms for loading, and for an unreachable server `LoadError` with an `offline` Bot face, what happened, what to do and a "Try again" action (`common.retry`).

## Placeholders show an example

A placeholder shows a realistic example in the format the field accepts, `name@example.com` or `DD/MM/YYYY`, never an instruction. Whether the field also needs a visible label is `ng-accessibility`'s.

## Before you finish

| Detection pattern                                                                  | Fix                                                      |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `Click here`, a link reading `here` or two identical `Learn more` links            | Name the destination                                     |
| `Oops`, `Something went wrong` or `!` in an error string                           | Say what failed and the next step                        |
| `" + n + "`, a template literal holding a sentence fragment, or `=== 1 ? "" : "s"` | One key with `_one` and `_other` forms and `{{count}}`   |
| `>OK<`, `>Yes<` or `>No<` on a dialog button                                       | Verb plus object                                         |
| `Are you sure`                                                                     | Name the action and the object                           |
| `successfully`                                                                     | Cut it: "Changes saved"                                  |
| `Please` in a routine instruction                                                  | Cut it                                                   |
| A toggle label starting `Don't`, `Disable` or `Hide`                               | Describe the ON state                                    |
| `aria-label="Trash"`, `"Close icon"` or `"X"`                                      | Name the action: "Delete project", "Close dialog"        |
| `toLocaleDateString()` with no locale, or a date built from `getMonth()`           | `DateTime` or `formatDate` from the value display owners |
| `Save Changes` beside `Discard changes`                                            | One case per element type                                |

## Reporting

Severity uses the [ng-review scale](../../ng-review/references/review-dimensions.md#severity) without `Critical`, an interface finding reaches only when it also crosses a security, secret or data-loss boundary.

**Severity.** `High` misleads the user or hides how to recover from an error. An error that names no way to recover is always `High`, as is a destructive action with neither confirmation nor undo. `Medium` breaks voice, terminology or capitalization consistency. `Low` is isolated wording polish.

**Verification.** Check every label against the action it invokes, every error for a stated fix and every term against the inventory. Read locale files as well as components. Report strings supplied by the server or a CMS that you could not see as `Not verified`.

On Novogent, rendered evidence comes from the page's `pnpm smoke` spec, which starts its own isolated stack on the development Hermes, checks each state at 390 pixels in Turkish and runs the axe scan in light and dark; for a visual judgment, `pnpm smoke --evidence <spec>` adds stamped screenshots at 1280, 768 and 390 pixels in light and dark and in Turkish and English. Then walk the page by hand. Never start the maintainer's dev servers for evidence; a state or platform the spec cannot reach is a named gap with its `pnpm smoke <spec>` rerun command.

**Format.** Group findings under the principle each violates, ordered by severity, one row per root cause listing every location it appears in:

| Severity | Location | Before | After | Why |
| -------- | -------- | ------ | ----- | --- |

`Location` is `path/to/file:line`. `Why` names the principle and the user impact.

End with `Block` when any `High` remains, `Approve` otherwise, leaving the rest in the table as work to do. Never `Approve` coverage you did not inspect. With nothing to report, state "No actionable writing findings" and report verification.
