# Novogent surfaces

How the criteria apply to the parts of Novogent that have no counterpart in an ordinary web app. The design system's accessibility section ([design system](../../ng-web-ui/references/design-system.md)) lists the promises; this file holds the checks.

## The chat thread

- The thread is `role="log"` with the label "Mesajlar / Messages" from `packages/i18n`. A log is polite and announces appended content, so a streaming reply must append to the same message node. Re-rendering the whole thread on every token makes a screen reader re-read it (4.1.3) and is also a performance defect.
- Announce a finished reply once, not each token: keep the streaming text out of the live announcement (`aria-live="off"` on the growing node) and let the log announce the completed message, or announce a short "{name} replied" through the polite region.
- The live work line ("Searching the web") is `aria-live="polite"`. It rolls each step, so throttle it: one announcement per step, never a countdown.
- Errors from a turn are `role="alert"`. The Stop button keeps its name while the Bot works; the Send/Stop swap is one control whose accessible name changes, never two overlapping controls.
- Every screen has an `sr-only` `<h1>`. Skeleton rows carry sr-only "Yükleniyor / Loading" text.

## The Bot face

- Next to a printed name the face is `aria-hidden`. When it is the only name on screen it is `role="img"` named "{name}, {state}" with both parts from translation keys.
- State is carried by the character's mark and eyes, its colour and the ring, and by the state word where one is printed, so reduced motion (which holds the character in a calm pose and stops the ring) never hides it (1.4.1, 2.3.3). The `waiting` ring is `warning`: pair it with the words, since amber alone fails 1.4.1.
- Screens are a grey ground with white cards, one lime `highlight` marks the current place and the counts, and the focus ring is one blue (`--ng-focus`). Measure the ring against the grey ground, a white card and the frame's black in both themes, `highlight-ink` on the lime, and the send button's `accent-ink` on the accent (1.4.11, 1.4.3); verify rather than trust them after a change to the tokens.

## Native (iOS and Android)

- Map the web rules: `accessibilityLabel` for the name, `accessibilityRole` for the role, `accessibilityState` for selected, disabled and busy, `accessibilityHint` only for what the label cannot say. A pressable without a role is a finding.
- Touch targets are 44 pt on iOS and 48 dp on Android; list rows are at least 52. Use `hitSlop` to extend a smaller glyph; never let two extended areas overlap.
- Dynamic Type and font scale: text sizes come from the type tokens and scale with the system setting. Test the largest accessibility size; truncation without a way back is a finding (1.4.4).
- Reduced motion: read the platform setting (`AccessibilityInfo.isReduceMotionEnabled` or the Reanimated equivalent) and replace movement with a fade of 150 ms or less.
- Announce asynchronous outcomes with `AccessibilityInfo.announceForAccessibility`; move focus to a new screen's title with `setAccessibilityFocus` after navigation.
- Evidence level: VoiceOver on a Mac-hosted iOS simulator or device, TalkBack on an emulator or device. Without them the native result is source review, and the report says so (AGENTS.md "Name the evidence level").

## Desktop (planned)

The desktop shell wraps the web client, so the web criteria apply unchanged. Add the platform's own checks when it exists: system menu and shortcut conflicts, window focus restoration and the platform high-contrast mode.
