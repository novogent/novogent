# ADR-016: Turkish and English from the first release

> Status: Accepted
> Date: 2026-11-26
> Basis: Novogent ships in Turkish and English from its first release, with one translation library shared by web and React Native.
> Evidence: Source review

## Context

Novogent's first companies work in Turkish and English, and the same strings appear on web, iOS, Android and desktop, including the system texts iOS and Android show (permission prompts, notification buttons, Siri phrases). Agents write every screen and tend to leave literal text behind.

## Decision

- Novogent ships Turkish and English from its first release. A new language arrives only by adding a catalog.
- `packages/i18n` is the one catalog for every client: i18next with react-i18next, one instance per client created with `createI18n`, the language picked from the device or browser preference with English as the fallback.
- The English catalog defines the keys; the Turkish catalog is typed against it, so a missing or extra key fails the typecheck, and `t()` keys are typed from the English catalog.
- A template brings its own texts ([ADR-027](027-templates-as-files-adapted-by-the-main-bot.md)): each folder under `templates/` has a file per language, and `packages/api`'s catalog test refuses a text one language lacks or nothing uses.
- No literal user-facing text in code. The `hardcoded-user-text`, `translation-key-resolution` and `locale-parity` validators enforce it.
- Dates, numbers, money and plurals are formatted per language.
- Text sent to Bots (system prompts, tool descriptions) stays English; a Bot answers the person in the person's language.
- iOS and Android system texts are generated from the same catalog (planned).

## Alternatives and consequences

| Option                               | Benefit                                                           | Cost or reason not selected                                                 |
| ------------------------------------ | ----------------------------------------------------------------- | --------------------------------------------------------------------------- |
| One typed i18next catalog (selected) | Works on web and React Native; missing keys fail at compile time. | Every string needs two entries in the same change.                          |
| English first, Turkish later         | Faster first screens.                                             | Retrofitting strings across four clients; the first companies need Turkish. |
| Per-platform string files            | Native tooling.                                                   | Strings drift between platforms.                                            |

## Implementation and evidence

[packages/i18n](../../../../packages/i18n/src/index.ts) exports the languages, `pickLanguage`, `createI18n` and the catalogs; the group files under [en/](../../../../packages/i18n/src/locales/en/index.ts) and [tr/](../../../../packages/i18n/src/locales/tr/index.ts) and [i18next.d.ts](../../../../packages/i18n/src/i18next.d.ts) implement the typed keys. The web roster and chat use it. Not yet: the native app, a language setting, per-language formatting of dates and numbers, generated system texts, and the scaffold sign-in forms, which still hold literal English. S2 is not marked as answered in the plan; i18next is the library the code uses for both web and React Native.

## Verification

`pnpm --filter @novogent/i18n check-types` fails on a Turkish catalog missing an English key. `pnpm validate` refuses literal text in client markup and a key used but absent from English. Smoke evidence shows each screen in Turkish and in English.

## Revisit conditions

Revisit if React Native or a platform extension cannot share the catalog at runtime, which would add a generation step from the same catalog rather than a second source.
