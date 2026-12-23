---
schemaVersion: 1
status: in_progress
priority: high
owner: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
dependsOn:
  - elm681le
plan: v18o39h1
reason: null
history:
  - at: 2026-12-23T19:19:53.660Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:19:55.116Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:37.049Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-23T22:37:53.990Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: ready
    to: in_progress
    reason: null
---

# Draw Novogent's controls natively

## Objective

Give native screens the same look, words and Bot faces as the web, with the movement each phone system expects.

## Scope

Create `packages/ui-native` with `pnpm gen`: text roles, buttons, icon buttons, fields, switches, the segmented track, select, cards, rows, sheets, menus, toasts, page frame, loading, empty and error states. Values come from `packages/tokens`, words from `packages/i18n` in the phone's language, faces from `packages/avatar`. Load the product fonts from the app bundle.

Navigation, sheets, back gestures, haptics and the keyboard follow iOS on iOS and Material 3 on Android. Extend the validators for raw colours, scales, literal text and physical directions to native code. Exclude product screens.

## Acceptance criteria

- [ ] A development-only page shows every control in light and dark on both systems.
- [ ] The Bot face draws and animates with the same look as on the web, and stands still under reduced motion.
- [ ] Each control has a role, a name and a state for VoiceOver and TalkBack, and a touch target of at least 44 px.
- [ ] Text grows with the system's text size without cutting off a label.
- [ ] The validators refuse a raw colour and a literal text in `apps/native` and `packages/ui-native`.

## Verification

Open the control page through a native spec on both systems, in light and dark, Turkish and English, and one right-to-left language. Inspect the accessibility tree of each control. Run the validator tests with one refused and one accepted native file.

## Evidence

<!-- Actual results go here. -->

## Notes

The web components are the reference for behavior, not code to port. Compose a missing drawing from the nearest drawn screen and name it in the report.
