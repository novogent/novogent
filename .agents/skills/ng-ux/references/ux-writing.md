# Interface writing

Read this when writing or reviewing any text a person sees in the product: labels, buttons, messages, empty states, notifications and the words a Bot's state carries. The copy lives in `packages/i18n/src/locales` (`en.ts` is the key source, `tr.ts` must have exactly the same keys); this file sets how it reads. Terms come from the [glossary](../../../../docs/glossary.md) and the Words section of the [design system](../../ng-web-ui/references/design-system.md), so a thing has one name across screens. Novogent ships Turkish and English together (AGENTS.md "No literal UI text"), so every string is written twice, and neither is a translation of an afterthought.

## Voice

- Write for a person who owns or works in a company and hands work to Bots, often on a phone and often not technical. Short, warm, plain, sentence case.
- Name things by the user's term, not the table or code name: Bot, Chat, Group, Routine, Task, Decision, Goal, Model, Server (Turkish: Bot, Sohbet, Grup, Rutin, Görev, Karar, Hedef, Model, Sunucu). Never on main screens: profile, session, toolset, skill, cron, MCP, token, provider, gateway, approval mode. They appear only on detail pages (AGENTS.md "Human words on main screens").
- Use active voice and the second person where a sentence addresses the person. Do not personify the system ("Oops", "We're sorry", "Hang tight"). A Bot may speak in the first person in its own empty chat ("Hi, I'm Ada"), because it is a character; the app chrome does not.
- No exclamation marks except real celebrations. No emoji ("No emoji in source or documentation" covers the UI strings too). Typographic quotes and apostrophes and the single-character ellipsis; no em dash.

## Patterns

| Element              | Rule                                                                                                                                                                                                                                | Example                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Button and action    | Verb plus object; the label says what happens, and the same action has the same label everywhere.                                                                                                                                   | "Create Bot", not "Submit" or "OK"                                                       |
| Field label          | A noun phrase above the field; the unit in the label when the value has one. A placeholder shows a format or an example, never the label.                                                                                           | "Daily budget (USD)"; chat placeholder "Message Ada"                                     |
| Error                | What happened and what to do next. Keep the input. Never show a raw code or stack; an API error code maps to a translation key.                                                                                                     | "Can’t reach Hermes. Make sure it’s running, then try again."                            |
| Empty state          | Why it is empty and the next action. Distinguish "nothing yet" from "nothing matches" from "you cannot see these".                                                                                                                  | "No Bots yet." with "Create Bot"                                                         |
| Destructive action   | Prefer undo to a confirmation dialog (AGENTS.md "Minimum verification is the product default"): act, say what happened, offer Undo. Where it is irreversible, name the object and the consequence, and the button repeats the verb. | "Bot archived. Undo" / "Delete Ada and her memory? This can’t be undone." / "Delete Ada" |
| Asynchronous outcome | Say which state the work is in: sent, working, waiting for you, done. "Done" means done.                                                                                                                                            | "Working: searching the web", then "Searched the web"                                    |
| Tool activity        | Present tense while running, past tense when done.                                                                                                                                                                                  | "Web’de arıyor" then "Web’de aradı"                                                      |
| Bot state            | The state word is part of the interface and has a key (`botState.*`): Idle, Listening, Thinking, Working, Waiting for you, Done, Something’s wrong, Offline.                                                                        | "Waiting for you"                                                                        |
| Time                 | Read like a messaging app: "now", "4 min", "Yesterday", "Tuesday", "12 Oct". Absolute time on hover or in the detail. An unavailable value says so, not "0".                                                                        | "4 min", "Usage: unavailable"                                                            |
| Notification         | The title names the Bot and the change; the body starts with what the person must do, if anything. It reaches a lock screen, so it carries no secrets.                                                                              | "Ada is waiting for you" / "Approve the supplier email draft"                            |

## Write for translation

- One key holds a whole sentence. Never build a sentence from fragments or concatenate translated pieces; word order changes across languages, and Turkish puts the verb last.
- Use interpolation (`{{name}}`) for values and i18next plural suffixes for counts. Turkish uses `one` and `other` and does not inflect a noun after a number, so the same `_other` text often serves both; write both keys and let the catalog typing prove parity. Never pluralize in code with a trailing "s".
- Leave room for expansion of about 40 percent over English, which is routinely exceeded by Turkish suffixes, and test the Turkish string at 390 px.
- Avoid idioms, abbreviations and culture-specific references. Use gender-neutral wording for people (Turkish has no grammatical gender, English must avoid it).
- Format numbers, dates and lists through `Intl` with the active locale, not by hand in the string.

## Review a string

A string passes when a person can act on it without knowing the implementation, it uses the glossary term, it exists as one key in both `en.ts` and `tr.ts`, and its state (error, empty, pending, done) matches what the system actually did.
