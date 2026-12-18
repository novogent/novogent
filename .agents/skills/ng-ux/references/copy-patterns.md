# Copy patterns

Templates for destructive flows and status copy, and recipes for plurals and locale formatting.

## Destructive flows

| Situation                        | Copy                                                                                                                            |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Reversible, frequent action      | Toast: "Project archived" with an `Undo` action                                                                                 |
| Irreversible, one item           | Title: "Delete 'Q3 report'?" Body: "This permanently deletes the report and its 4 comments." Buttons: `Delete report`, `Cancel` |
| Irreversible, many items         | Title: "Delete 12 files?" Body: "You can't undo this." Buttons: `Delete 12 files`, `Cancel`                                     |
| Affects other people             | Body names who: "The 8 members of Design lose access."                                                                          |
| Account, workspace or repository | Field label: "Type 'acme-web' to confirm". The button stays disabled until it matches                                           |

Novogent prefers a record plus undo to a confirmation dialog wherever the action can be undone (AGENTS.md "Minimum verification is the product default"), so the first two rows are the default and a confirm dialog is reserved for what cannot be undone. An undo toast carries an action, so how long it stays on screen is `ng-accessibility`'s.

## Status copy

| State       | Pattern                                        | Example                                                   |
| ----------- | ---------------------------------------------- | --------------------------------------------------------- |
| In progress | Verb in `-ing` plus the object                 | "Saving changes…", "Loading invoices…"                    |
| Done        | Object plus past-tense verb, no "successfully" | "Changes saved", "Invite sent to sam@example.com"         |
| Failed      | What didn't happen, then the next step         | "Changes not saved. Check your connection and try again." |
| Unavailable | Why, and what unlocks it, beside the control   | "Add a payment method to publish"                         |
| Partial     | Counts for both outcomes                       | "9 of 12 files uploaded. Retry 3 failed files"            |

Keep the in-progress and done strings parallel, so "Saving changes…" resolves to "Changes saved".

## Plurals and placeholders

Write one key per sentence in the group file under `packages/i18n/src/locales/en/` (`chat.ts` holds `chat.*`), then the same key in the same file under `tr/`. The variable sits inside the sentence and the translator moves it. Novogent uses i18next plural suffixes, so a count takes one key per plural category:

```json
{
  "inboxCount_one": "{{count}} new message",
  "inboxCount_other": "{{count}} new messages",
  "inviteSent": "{{name}} invited you to {{project}}"
}
```

`one` and `other` are the English categories, and Turkish uses the same two; a language added later may need `few` or `many`. A zero count is usually an empty state with its own key rather than a plural form. Never pluralize in code with a trailing "s".

## Locale formatting

Never hand-build a number, date or list. Novogent formats in the interface language (`tr` or `en`, from `packages/i18n`) through `Intl`, and relative times read like a messaging app ("now", "4 min", "Yesterday", "Tuesday", "12 Oct" in the design system). Pass the active locale:

| Value         | Call                                                                         | `en-US` output     |
| ------------- | ---------------------------------------------------------------------------- | ------------------ |
| Unit          | `new Intl.NumberFormat(locale, { style: "unit", unit: "megabyte" })`         | `12 MB`            |
| Relative time | `new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-1, "day")` | `yesterday`        |
| List          | `new Intl.ListFormat(locale, { type: "conjunction" })`                       | `Ana, Ben, and Cy` |

`Intl.ListFormat` follows each locale's own comma and conjunction rules, so never join names with `", "` and `" and "` by hand.
