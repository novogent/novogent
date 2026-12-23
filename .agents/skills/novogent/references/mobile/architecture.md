# Native apps

`apps/native` is one Expo app for iPhone, iPad and Android, written in React Native with expo-router and styled with Uniwind. It talks to the Novogent server through the same oRPC router as the web app.

## Composition

- [package.json](../../../../../apps/native/package.json) pins Expo SDK 58, React Native 0.88 and React 19.3, with expo-router as the entry, `expo-secure-store`, `expo-dev-client`, Reanimated, Gesture Handler, the keyboard controller, `react-native-svg` and `heroui-native`.
- [app.json](../../../../../apps/native/app.json): name Novogent, scheme `novogent`, tablet support, automatic light and dark, typed routes and the React Compiler experiment. The iOS bundle identifier and Android package are the placeholder `com.anonymous.novogent`. Its icons in `assets/images` are written by [scripts/app-icon.mts](../../../../../apps/native/scripts/app-icon.mts) (`pnpm --filter native icon`) from the mark (`MARK_PATHS` in `packages/avatar`, its colours in `packages/tokens`): the iOS icon (lime square, and a dark variant of the lime mark alone that iOS lays over its own dark ground), the Android adaptive foreground and monochrome layers on the lime `backgroundColor`, the splash icon and the web favicon. Run it again after the mark or its colours change and commit what it writes.
- [app/_layout.tsx](../../../../../apps/native/app/_layout.tsx) wraps the app in the query client, gesture and keyboard providers, the theme context and the HeroUI provider, with a stack over a drawer group, tabs and a modal. These screens are the scaffold: a health check, a call to the scaffold `privateData` procedure, and sign-in and sign-up forms with literal English text.
- Styling: [global.css](../../../../../apps/native/global.css) imports Tailwind, Uniwind and HeroUI's styles; [metro.config.js](../../../../../apps/native/metro.config.js) wraps the config with Uniwind, Reanimated and varlock.

## Transport and session

- [utils/orpc.ts](../../../../../apps/native/utils/orpc.ts): an `RPCLink` to `EXPO_PUBLIC_SERVER_URL/rpc` through `expo/fetch`. On iOS and Android it omits browser credentials and sends the cookie that `authClient.getCookie()` returns.
- [lib/auth-client.ts](../../../../../apps/native/lib/auth-client.ts): better-auth's React client with the Expo plugin, storing the session in `expo-secure-store` under the app's scheme.
- [.env.schema](../../../../../apps/native/.env.schema) declares the public `EXPO_PUBLIC_SERVER_URL`; varlock's Babel plugin and Metro integration inject it.
- [babel-plugins/hermes-async-arrow-rest-params.js](../../../../../apps/native/babel-plugins/hermes-async-arrow-rest-params.js) works around a hermes-engine compile failure for async arrow functions with rest parameters in the oRPC client. The name refers to React Native's JavaScript engine, not Hermes Agent.

## Known limits

- The app does not use `@novogent/core`, `@novogent/i18n` or `@novogent/tokens` yet; no Novogent screen exists.
- `heroui-native` and `@expo/vector-icons` come from the scaffold and leave with it; `packages/ui-native` and Novogent's own icons replace them.
- The bundle identifiers are placeholders for `com.novogent.bot`; store and TestFlight builds need the maintainer's accounts.
- The only check is `check-types`; there is no test script and no device test harness.
- The server address is a build-time value; switching between the local and the outside address (plan 6.4) is not implemented.

## Planned

[The app plan](../../../../../docs/work/plans/2026-12-23-build-the-iphone-ipad-and-android-app-v18o39h1.md) orders this work, and [the store plan](../../../../../docs/work/plans/2026-12-23-publish-the-phone-app-in-the-stores-jqcv8idx.md) holds what needs an Apple or Google account:

- `packages/ui-native` with React Native components on the tokens, and Expo UI for SwiftUI and Compose where needed.
- The roster, Bot chat, Bot page, company sections and settings on native navigation.
- QR pairing that carries the local and outside addresses, and the app lock with Face ID or a fingerprint.
- Updates of the app's code from the company's server ([ADR-033](../../decisions/033-the-phone-app-takes-its-code-from-the-server.md)).
- Push with encrypted payloads, action buttons for decisions, and the default "tell me when done or waiting" per Bot with quiet hours ([ADR-018](../../decisions/018-push-through-expo-with-encrypted-payloads.md)).
- Live Activities, Dynamic Island and home-screen widgets through `expo-widgets`; a share extension (Swift) and an Android share target; App Intents for Siri, Shortcuts and the Action Button (Swift); an Apple Watch app (SwiftUI).
- Open questions: who sends to a closed iPhone app, how Swift targets join the Expo project (S16), the mobile end-to-end tool (S17), background upload of large files (S7).
- Distribution through the stores.
