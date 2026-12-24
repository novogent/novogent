---
schemaVersion: 1
status: done
priority: high
owner: null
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
  - at: 2026-12-24T00:18:42.230Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-24T00:18:42.472Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Draw Novogent's controls natively

## Objective

Give native screens the same look, words and Bot faces as the web, with the movement each phone system expects.

## Scope

Create `packages/ui-native` with `pnpm gen`: text roles, buttons, icon buttons, fields, switches, the segmented track, select, cards, rows, sheets, menus, toasts, page frame, loading, empty and error states. Values come from `packages/tokens`, words from `packages/i18n` in the phone's language, faces from `packages/avatar`. Load the product fonts from the app bundle.

Navigation, sheets, back gestures, haptics and the keyboard follow iOS on iOS and Material 3 on Android. Extend the validators for raw colours, scales, literal text and physical directions to native code. Exclude product screens.

## Acceptance criteria

- [x] A development-only page shows every control in light and dark on both systems.
- [x] The Bot face draws and animates with the same look as on the web, and stands still under reduced motion.
- [x] Each control has a role, a name and a state for VoiceOver and TalkBack, and a touch target of at least 44 px.
- [x] Text grows with the system's text size without cutting off a label.
- [x] The validators refuse a raw colour and a literal text in `apps/native` and `packages/ui-native`.

## Verification

Open the control page through a native spec on both systems, in light and dark, Turkish and English, and one right-to-left language. Inspect the accessibility tree of each control. Run the validator tests with one refused and one accepted native file.

## Evidence

- Page of every control (`apps/native/app/controls.tsx`), opened by `tooling/e2e/native/controls.yaml` on a simulated iPhone and iPad (iOS 27.2) and an emulated Pixel 9 (Android 16). Seen in light on all three and in dark on the iPhone and the Pixel, in Turkish, English and Arabic with the layout turned.
- Bot face: the web's engine runs in a web view from 64 px, small faces are the still drawing, and skins are painted once. On the iPhone, with reduced motion on, three pictures over about three seconds were identical in the face; with it off they differed.
- Accessibility tree on Android: every button and choice on the first screen of the page had its role, name and state and was at least 44 px high. Found and fixed there: a busy button without its name, and the web view inside a face as a stop of its own. The iPhone's tree was read for the switch, the select and a row. Nobody listened with VoiceOver or TalkBack.
- Largest text on the iPhone and double text on Android: no label is cut off; rows and choices stack.
- Validators read `apps/native` and `packages/ui-native`; `pnpm --filter @novogent/validate test` passed, 96 tests, with a refused and an accepted native case for raw colours and literal text.
- A swipe that started on a field with a placeholder did not scroll the page on Android at double text; reproduced, fixed and repeated at both sizes.
- `pnpm smoke:native controls connect` on the committed code: 6 passed, 0 failed.

## Notes

The web components are the reference for behavior, not code to port. Compose a missing drawing from the nearest drawn screen and name it in the report.
