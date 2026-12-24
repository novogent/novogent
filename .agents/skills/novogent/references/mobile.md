# Novogent native apps

## Scope

Use when designing, implementing or reviewing a Novogent native screen or flow on iPhone, iPad or Android: the Expo app, Uniwind styling, the shared controls of ui-native, native navigation, secure session storage, what the phone keeps, push notifications, updates of the app's code, or Swift system extensions (watch, share, Siri, notification service). Needs simulator or device evidence; iOS builds run on a Mac. Responsive web is [web-ui](web-ui.md), the Electron shell is [desktop](desktop.md), procedure contracts are [api](api.md), and the push threat model is [security](security.md).

Inputs are the native interaction, its actor, the devices and platforms required, connectivity expectations and the shared contract it uses. Output is a reachable native screen with simulator or device evidence, or a read-only plan. The app owns routing, providers and device integrations; `packages/core`, `packages/i18n`, `packages/tokens` and `packages/ui-native` own shared behavior ([ADR-017](../decisions/017-native-apps-with-expo-and-uniwind.md)).

## Procedure

1. Read the [native architecture](mobile/architecture.md), [apps/native/package.json](../../../../apps/native/package.json), `app.config.ts`, `app/_layout.tsx` and the target route under `app/` (expo-router). A page has the address it has on the web, and its parts lie in `components/<area>/<file>.tsx` beside the web's `apps/web/src/components/<area>/<file>.tsx`, so change both together. The screens are specified in the [design system](web-ui/design-system.md) and its [drawn screens](web-ui/design-screens-bots.md).
2. Reuse the shared owners: the queries and changes of a page from `@novogent/core/queries` (the web uses the same ones), `useBotChat` from `@novogent/core`, `createI18n` from `@novogent/i18n` with the device language, and `@novogent/tokens` for hues, faces, type, radius and motion. Styles read the tokens from `@novogent/tokens/native.css`, which `pnpm --filter @novogent/tokens native` writes from `tokens.css`. Import only types and client-safe schemas from `@novogent/api` (`client-bundle-purity`).
3. Style with Uniwind on the shared Tailwind theme and tokens. Take controls and page parts from `packages/ui-native`, put a component that more than one screen needs there, and show each one on the page of every control (`apps/native/app/controls.tsx`). Use Expo UI for real SwiftUI or Compose components when the platform needs them (tab bar, Liquid Glass). Navigation follows iOS on iOS and Material 3 on Android.
4. Write a change so that it needs no new native build ([ADR-033](../decisions/033-the-phone-app-takes-its-code-from-the-server.md)): TypeScript on what the installed app already holds first, a module already in the build second. A new module, a module's new version, a permission or a config plugin is a native change. Say so in the commit, and collect it with others.
5. Keep one session for each workspace in secure storage ([lib/workspaces.ts](../../../../apps/native/lib/workspaces.ts)); the oRPC link sends the stored cookie. The phone stores only the chat list and the session key; message content is read from the server on every open ([ADR-019](../decisions/019-phone-keeps-only-the-chat-list.md)).
6. For notifications ([ADR-018](../decisions/018-push-through-expo-with-encrypted-payloads.md)), register the phone only with the server it paired with, decrypt payloads on the device, show a generic text when decryption fails, and put decision options on action buttons. Android uses the server's Web Push sender. A closed iPhone app cannot be reached until an Apple Developer account exists. That account and its push key belong to the maintainer: an agent never creates them or enters their credentials, and sending a real notification needs authorization.
7. Swift extensions (watch app, share extension, App Intents for Siri and Shortcuts, notification service extension) and `expo-widgets` are planned; their folder layout is open (plan S16). Design a change to one as missing work until that question is settled.
8. Verify on the requested platforms (AGENTS.md "Done means every platform"): `pnpm --filter native check-types`, then the screen on an iOS simulator or device built on a Mac and on an Android emulator or device, with VoiceOver and TalkBack labels, Dynamic Type, 44 px targets, safe areas, keyboard avoidance, light and dark, Turkish and English, and backgrounding and returning with the stream reconnecting (plan S5). `pnpm smoke:native` runs the specs in `tooling/e2e/native/` on an iPhone, an iPad and an Android phone ([how to write one](../../../../tooling/e2e/README.md#specs-of-the-phone-app)).

## References

- Read the [native architecture](mobile/architecture.md) for the app's composition, transport, session storage, known limits and the planned native features.
- Read the [design system](web-ui/design-system.md), the drawn screens it lists, [the Bot face](web-ui/design-bot-face.md) and [motion](web-ui/motion.md); they cover native too.
- Accessibility conformance is [ADR-050](../decisions/050-accessibility-conformance-target.md).
- Use [api](api.md) for procedure changes, [security](security.md) for pairing keys, push addresses and the app lock, and [web-ui](web-ui.md) when the same change touches web screens.

## Failure handling

- If no Mac is available, iOS builds, signing and simulator evidence are a named gap; do not claim iOS from an Android or web run.
- If no simulator or device is available, keep native acceptance open and name the run that is needed.
- If push or signing needs the maintainer's accounts or keys, stop at that boundary and report the exact action needed.
- If a screen would need a web component, build the native equivalent or report the missing native owner; never show the web app in a web view as the native screen.
- If the stream drops when the app backgrounds, fix reconnection in the shared hook rather than in the screen.

## Completion

The screen is reachable through native navigation and proven on the requested platforms with simulator or device evidence, including its primary interaction, a negative case (signed out, server unreachable, a dropped stream) and the accessibility checks. It uses the shared core, translations and tokens. A platform without evidence is a named gap.

## Decisions

- [ADR-017: Native apps with Expo, React Native and Uniwind](../decisions/017-native-apps-with-expo-and-uniwind.md), Accepted.
- [ADR-018: Push with payloads the company's server encrypts](../decisions/018-push-through-expo-with-encrypted-payloads.md), Accepted.
- [ADR-019: The phone keeps only the chat list and the session key](../decisions/019-phone-keeps-only-the-chat-list.md), Accepted.
- [ADR-033: The phone app takes its code from the company's server](../decisions/033-the-phone-app-takes-its-code-from-the-server.md), Accepted.
