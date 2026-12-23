# Translate the interface

Read this when translating the interface into a language other than Turkish and English, adding a language, or reviewing a translation ([ADR-016](../../decisions/016-turkish-and-english-from-the-first-release.md)).

## How the languages are kept

- English and Turkish are the source languages. Every change writes both, and `locale-parity` refuses a key only one of them has.
- Every other language is translated from them in one batch before each release, when its texts no longer change. Until then a text it lacks shows in English, so a change never waits for a translation. `pnpm i18n check` fails while any language has a text to translate, and `pnpm desktop:release` refuses to publish then.
- [languages.ts](../../../../../packages/i18n/src/languages.ts) is the one list of languages, with those a native speaker has read through (`proofread`). The interface marks the others as a beta; add a language there only after a native speaker approved it.
- A unit is one catalog group (`chat`), one template (`templates/roles/sales`) or the name and search words of one category of icons (`icons/finance`). Each unit is a file of its own in each language, so translators of different units work at the same time.
- `packages/i18n/sources/<language>/` keeps a hash of the English each text was translated from. `pnpm i18n` writes it, and nobody edits it.

## Procedure

1. **Set the language up.** `pnpm i18n add <language>...` takes every new language in one call, because it edits the shared list. Codes are BCP 47, with a script or region only where it tells two written forms apart: `es`, `pt-BR`, `zh-Hans`.
2. **Write the glossary first.** `packages/i18n/glossary/<language>.md` settles, before any unit: the word for each term below, the form of address, how buttons are phrased, the quotation marks, how `Bot` is inflected, and what the language does about grammatical gender. `pnpm i18n write` refuses a language without one.
3. **Take a unit.** `pnpm i18n status <language>` lists what is pending with its size. `pnpm i18n pending <language> <unit>...` prints each text with its English, its Turkish and, where the English changed, the translation it `was`. Read the comments of the English group file and, where a short text is ambiguous, the component that calls the key.
4. **Translate.** Write a JSON file `{ "<unit>": { "<key>": "text" } }` and store it with `pnpm i18n write <language> <file>`. An entry with `forms` takes an object with exactly those plural forms. One with `formsIfNeeded` takes one text, or an object with exactly those forms where the words around the number change with it. A refused text stops the whole file: correct it and write again.
5. **Review the language as a whole.** A second reader checks each unit against the glossary, for meaning, for one word per term, and for labels much longer than the English. Corrections go through `pnpm i18n write` too.
6. **Check once.** `pnpm i18n check` passes, then `pnpm validate` and `pnpm --filter @novogent/i18n check-types`.

## Terms every glossary settles

Bot, Chat, Group, Topic, Routine, Task, Board, Card, Goal, Decision, Rule, Budget, Report, Workspace, Company, Section, Skill, Memory, Model, Account, Server, Computer, Template, View, App, Backup. `Novogent`, `Hermes`, product and service names, commands, paths and anything in backticks stay as they are. The [glossary](../../../../../docs/glossary.md) defines the terms.

## Rules

- Translate the meaning for a person who hands work to Bots, in the voice of [interface writing](../ux/ux-writing.md). Where the English is ambiguous, the Turkish usually settles it.
- Keep every `{{variable}}` with its format (`{{count, number}}`). Its place in the sentence is free. A plural form may leave `count` out where the language says it in words.
- Text in a variable cannot be inflected: phrase the sentence so a name or a number stands in its base form.
- Prefer the short word on buttons, tabs and menu items. They are drawn at 390 px.
- Use the punctuation of the language: its quotation marks, its question mark, its spacing. No emoji and no em dash.
- Write a language read from the right as plain text, with no direction marks. The page sets the direction, and isolates code. Its layout is mirrored, so where the English says a thing is on the left, that language says on the right (`roster.pane`, `desktop`, `settings`).

## When English changes

A changed English text is pending again in every translated language, and its old translation stays on screen meanwhile. When its variables changed, `locale-parity` refuses the old translation: `pnpm i18n prune` drops it, with the texts English no longer has.
