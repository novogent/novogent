# Native apps

`apps/native` is one Expo app for iPhone, iPad and Android, written in React Native with expo-router and styled with Uniwind. It talks to the Novogent server through the same oRPC router as the web app.

## Composition

- [package.json](../../../../../apps/native/package.json) takes Expo SDK 58, React Native 0.88 and every native module the app plan needs from the workspace catalog. Modules no screen uses yet are there on purpose: they are part of the signed program, and adding one later needs a new build ([ADR-033](../../decisions/033-the-phone-app-takes-its-code-from-the-server.md)). `react-native-webrtc` carries the `gpt-live` calls, which have no other line, and `react-native-audio-api` gives the other engines their audio frames.
- [app.config.ts](../../../../../apps/native/app.config.ts): the identifier `com.novogent.bot`, the scheme `novogent`, tablet support, light and dark, permissions and plugins. The words the system shows for a permission come from `phonePermissions` in `packages/i18n`, in files that hold nothing else, because they count as a native change. iOS allows plain http only on the local network and under the names `isLocalHost` knows; Android has no such rule, so `parseServerAddress` is what refuses it there.
- Its icons in `assets/images` are written by [scripts/app-icon.mts](../../../../../apps/native/scripts/app-icon.mts) (`pnpm --filter native icon`) from the mark (`MARK_PATHS` in `packages/avatar`, its colours in `packages/tokens`): the iOS icon (lime square, and a dark variant of the lime mark alone that iOS lays over its own dark ground), the Android adaptive foreground and monochrome layers, and the splash icon. Run it again after the mark or its colours change and commit what it writes.
- [app/_layout.tsx](../../../../../apps/native/app/_layout.tsx) loads the words in the phone's language under the splash screen and holds a stack. [app/index.tsx](../../../../../apps/native/app/index.tsx) asks for the workspace's address and remembers it.
- hermes-engine has no `Intl.Locale`, `Intl.PluralRules` or `Intl.ListFormat`, and shared code asks for all three: without `Locale` every phone reads English. [lib/intl.ts](../../../../../apps/native/lib/intl.ts) adds them, with the data of the phone's language, before the words load. An `Intl` part no screen used before needs a check on a simulator, not only in Node.
- Styling: [global.css](../../../../../apps/native/global.css) imports Tailwind, Uniwind and [native.css](../../../../../packages/tokens/src/native.css), the tokens worked out for light and dark because React Native has no cascade and no `rem`. [metro.config.js](../../../../../apps/native/metro.config.js) wraps the config with Uniwind and Reanimated.

## Builds

[scripts/native.mts](../../../../../apps/native/scripts/native.mts) builds on this computer with no Expo account. It writes `ios/` and `android/` with `expo prebuild`, which git ignores, and writes them again when the fingerprint of the native part changes. `pnpm native:ios` and `pnpm native:android` open the development app with Metro on port 5733. `build` makes a release build for a simulator, which `pnpm smoke:native` installs.

## Transport

- [lib/server.ts](../../../../../apps/native/lib/server.ts): an `RPCLink` through `expo/fetch` to the address the person typed, which it keeps in `expo-secure-store`. The rules of an address are [server-address.ts](../../../../../packages/core/src/server-address.ts) in core, the desktop app's too.
- [babel-plugins/hermes-async-arrow-rest-params.js](../../../../../apps/native/babel-plugins/hermes-async-arrow-rest-params.js) works around a hermes-engine compile failure for async arrow functions with rest parameters in the oRPC client. The name refers to React Native's JavaScript engine, not Hermes Agent.

## Known limits

- There is no sign-in, so the app shows nothing of a workspace.
- Builds are for simulators and development. Store and TestFlight builds need the maintainer's accounts.
- Only one address is kept; switching between the local and the outside address (plan 6.4) is not implemented.

## Planned

[The app plan](../../../../../docs/work/plans/2026-12-23-build-the-iphone-ipad-and-android-app-v18o39h1.md) orders this work, and [the store plan](../../../../../docs/work/plans/2026-12-23-publish-the-phone-app-in-the-stores-jqcv8idx.md) holds what needs an Apple or Google account:

- `packages/ui-native` with React Native components on the tokens, and Expo UI for SwiftUI and Compose where needed.
- The roster, Bot chat, Bot page, company sections and settings on native navigation.
- QR pairing that carries the local and outside addresses, and the app lock with Face ID or a fingerprint.
- Updates of the app's code from the company's server ([ADR-033](../../decisions/033-the-phone-app-takes-its-code-from-the-server.md)).
- Push with encrypted payloads, action buttons for decisions, and the default "tell me when done or waiting" per Bot with quiet hours ([ADR-018](../../decisions/018-push-through-expo-with-encrypted-payloads.md)).
- Live Activities, Dynamic Island and home-screen widgets through `expo-widgets`; a share extension (Swift) and an Android share target; App Intents for Siri, Shortcuts and the Action Button (Swift); an Apple Watch app (SwiftUI).
- Open questions: who sends to a closed iPhone app, how Swift targets join the Expo project (S16), background upload of large files (S7).
- Distribution through the stores.
