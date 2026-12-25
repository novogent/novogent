# Native apps

`apps/native` is one Expo app for iPhone, iPad and Android, written in React Native with expo-router and styled with Uniwind. It talks to the Novogent server through the same oRPC router as the web app.

## Composition

- [package.json](../../../../../apps/native/package.json) takes Expo SDK 58, React Native 0.88 and every native module the app plan needs from the workspace catalog. Modules no screen uses yet are there on purpose: they are part of the signed program, and adding one later needs a new build ([ADR-033](../../decisions/033-the-phone-app-takes-its-code-from-the-server.md)). `react-native-webrtc` carries the `gpt-live` calls, which have no other line, and `react-native-audio-api` gives the other engines their audio frames.
- [app.config.ts](../../../../../apps/native/app.config.ts): the identifier `com.novogent.bot`, the scheme `novogent`, tablet support, light and dark, permissions and plugins. The words the system shows for a permission come from `phonePermissions` in `packages/i18n`, in files that hold nothing else, because they count as a native change. iOS allows plain http only on the local network and under the names `isLocalHost` knows; Android has no such rule, so `parseServerAddress` is what refuses it there.
- Its icons in `assets/images` are written by [scripts/app-icon.mts](../../../../../apps/native/scripts/app-icon.mts) (`pnpm --filter native icon`) from the mark (`MARK_PATHS` in `packages/avatar`, its colours in `packages/tokens`): the iOS icon (lime square, and a dark variant of the lime mark alone that iOS lays over its own dark ground), the Android adaptive foreground and monochrome layers, and the splash icon. Run it again after the mark or its colours change and commit what it writes.
- [index.ts](../../../../../apps/native/index.ts) starts the app: under the splash screen it turns the layout to the side the language is read from, loads the first screen's code, the fonts and the words in the phone's language, and draws nothing before both are there. An update that crashes is left behind only while nothing was drawn, so keep that order. [app/_layout.tsx](../../../../../apps/native/app/_layout.tsx) holds a stack. Every page behind the sign-in lies in `app/(app)`, at the address it has on the web, so one link opens the same page in both. [start.tsx](../../../../../apps/native/components/start.tsx) stands before them until a person is signed in: it lists the workspaces this phone knows or asks for an address. A known person sees the app at once, and the server is asked behind it.
- [lib/session.tsx](../../../../../apps/native/lib/session.tsx) is the open workspace: the typed client, the queries, the person's storage and the signed address of a picture or file (`useSession`). [components/shell/](../../../../../apps/native/components/shell) holds the tabs, the menu and the shared live state (`useShell`). A page with the menu's button also opens the menu by a pull from its start edge (`MenuEdge`); every other page keeps the system's own Back there. Queries both clients use come from `@novogent/core/queries`.
- hermes-engine has no `Intl.Locale`, `Intl.PluralRules` or `Intl.ListFormat`, and shared code asks for all three: without `Locale` every phone reads English. [lib/intl.ts](../../../../../apps/native/lib/intl.ts) adds them, with the data of the phone's language, before the words load. [lib/engine.ts](../../../../../apps/native/lib/engine.ts), the first import of the app, adds what else it lacks and shared code uses: `toSorted`, `formatToParts` of a number, and the bytes and text of a `Blob`. A method or an `Intl` part no screen used before needs a check on a simulator, not only in Node.
- Styling: [global.css](../../../../../apps/native/global.css) imports Tailwind, Uniwind and [native.css](../../../../../packages/tokens/src/native.css), the tokens worked out for light and dark because React Native has no cascade and no `rem`. [metro.config.js](../../../../../apps/native/metro.config.js) wraps the config with Uniwind and Reanimated.

## Shared controls

[packages/ui-native](../../../../../packages/ui-native) holds the controls and page parts of the phone app, one file each under `src/components`. They take their words from the caller or from `@novogent/i18n`, and the validators of the web's design rules read them too.

- [app/controls.tsx](../../../../../apps/native/app/controls.tsx) shows every control on one page (`novogent://controls`). It exists in the development app and in a build with `EXPO_PUBLIC_NOVOGENT_CONTROLS=1`, which `pnpm smoke:native` makes.
- Text is Inter and headings are Roundo. React Native picks a weight by the font's name, so use `font-regular`, `font-strong` and `font-heading`, never `font-medium`.
- [bot-face.tsx](../../../../../packages/ui-native/src/components/bot-face.tsx) draws a face as [the Bot face](../web-ui/design-bot-face.md) says. Its engine is the web's, packed into one string that `metro.config.js` makes when it loads.
- [lib/direction.ts](../../../../../apps/native/lib/direction.ts) turns the layout. React Native reads the side once, as it starts, so the first start in a language of the other side runs the app's code twice.
- React's compiler keeps what a component read from a store that changes in place. Replace such a store's value instead, as [face-painter.tsx](../../../../../packages/ui-native/src/components/face-painter.tsx) does.

## Sign-in

- [lib/workspaces.ts](../../../../../apps/native/lib/workspaces.ts) keeps the list of workspaces and one session cookie for each in `expo-secure-store`, under keys of their own. On iOS the keychain outlives the app, so an app installed again is still signed in.
- [lib/sign-in.ts](../../../../../apps/native/lib/sign-in.ts) signs in with the phone's browser (the device-code flow), a password or a pairing code, and reads who is signed in. It asks better-auth over `expo/fetch` instead of through its Expo client, which keeps one session for the whole app. `cookieAfter` in `packages/core` lays an answer's cookies over the kept ones, and `cookieHeader` sends them under both names the server reads, because it names a cookie differently at an https address and on the local network.
- [lib/address.ts](../../../../../apps/native/lib/address.ts) picks the workspace's address: the one at home when it proves itself, else one with a certificate. A home address belongs to another machine on another network, so the server there signs a nonce with the sign-in's token (`/phone/prove` in [phone.ts](../../../../../packages/auth/src/phone.ts)) before it gets the cookie. The server refuses when the question came through a proxy, the tunnel or an open port. For a sign-in that was closed elsewhere it signs with the end key it gave the phone in `/phone/addresses`, and only then does the phone forget the sign-in: a machine that merely says so would be shown the password next. Requests wait while the address is asked for, and a change of network asks again.
- A right password on an account with an authenticator app opens a half sign-in, whose cookie stays in memory until the code or a backup code finishes it (`finishSignIn`). Every screen before a workspace opens is a [StartPage](../../../../../apps/native/components/start-page.tsx) with Back at the top; from the address of another workspace it returns to the one that was open.
- An invitation link typed as the address opens the browser, where the person makes their account and then approves the phone. The token is never stored.
- [app/pair.tsx](../../../../../apps/native/app/pair.tsx) is where a `novogent://pair` link lands, from [the scanner](../../../../../apps/native/components/scanner.tsx) or the phone's own camera. Any page can open such a link, so it names the workspace and waits for a press; otherwise a link could sign a person in to a stranger's workspace.
- [lib/app-lock.ts](../../../../../apps/native/lib/app-lock.ts) is the app lock. `expo-screen-capture` hides the app in the app switcher, on Android together with screenshots. A cover drawn by our own code cannot do that on Android: the system takes its picture before the app hears of it, and a lost focus also means an open sheet of our own.

## Builds

[scripts/native.mts](../../../../../apps/native/scripts/native.mts) builds on this computer with no Expo account. It writes `ios/` and `android/` with `expo prebuild`, which git ignores, and writes them again when the fingerprint of the native part changes or when `ios/build` was deleted, because `pod install` puts headers there that a build alone does not bring back. `pnpm native:ios` and `pnpm native:android` open the development app with Metro on port 5733. `build` makes a release build for a simulator, which `pnpm smoke:native` installs. For Android it packs the code again every time, because Gradle looks for changes in the app's folder alone and misses those of other packages.

## Updates without a build

An installed app takes newer code from the server it follows ([ADR-033](../../decisions/033-the-phone-app-takes-its-code-from-the-server.md)).

- [scripts/phone-code.mts](../../../../../apps/native/scripts/phone-code.mts) compiles the code for both systems and signs a manifest for each. `pnpm release:package` runs it, and [phone-code.ts](../../../../../apps/server/src/phone-code.ts) in the server answers `/phone/code` and `/phone/assets/`. The files lie gzipped and are served with `no-store`, because iOS otherwise reads a damaged download from its cache for ever. They take 21 MB for both systems, because the words of every language are in the code.
- [modules/update-address](../../../../../apps/native/modules/update-address) is a native module of our own. It gives `expo-updates` the server's address before React Native starts, so a new address counts from the next start. The first start after it changed waits up to eight seconds for the server.
- [lib/updates.ts](../../../../../apps/native/lib/updates.ts) decides which server to follow (`takesCodeFrom` in `packages/core`) and what a person with an app that is too old has to do.
- [native-version.json](../../../../../apps/native/native-version.json) holds the version of the native part and its fingerprint for each system. `pnpm native:check`, part of `pnpm run ci`, refuses a changed fingerprint. Take the change back when TypeScript can do the job; otherwise run `pnpm native:raise` and commit the file, knowing that every installed app then needs a new build.
- An app built without `apps/native/certificate.pem` takes no code from anyone. `NOVOGENT_PHONE_CERTIFICATE` names a test's own certificate for one build, and `phone-code.mts` refuses a key that does not belong to the certificate.

## Transport

- [lib/server.ts](../../../../../apps/native/lib/server.ts): an `RPCLink` through `expo/fetch` to the open workspace's address. The rules of an address are [server-address.ts](../../../../../packages/core/src/server-address.ts) in core, the desktop app's too.
- The server answers a file as a multipart form, which `expo/fetch` cannot read. [answer-file.ts](../../../../../apps/native/lib/answer-file.ts) (`withForm`) reads it for the link.
- [babel-plugins/hermes-async-arrow-rest-params.js](../../../../../apps/native/babel-plugins/hermes-async-arrow-rest-params.js) works around a hermes-engine compile failure for async arrow functions with rest parameters in the oRPC client. The name refers to React Native's JavaScript engine, not Hermes Agent.

## Pages

- What a page reads and changes comes from `@novogent/core/queries`; the phone's files hold layout alone. `pnpm dupes:check` lets the two apps share a layout and refuses a copied query.
- [lib/session.tsx](../../../../../apps/native/lib/session.tsx) closes the live stream while the app is in the background and opens it on return. During a call it stays open.
- A file goes to storage before it is shown, shared or sent ([temporary-files.ts](../../../../../apps/native/lib/temporary-files.ts)). Opened files go when the app locks, starts or loses its session.
- [live-frame.tsx](../../../../../apps/native/components/chat/live-frame.tsx) shows a Bot's page and a company app in a web view without cookies. Novogent's own page lies between the two and holds the app in a sandboxed frame. Its messages carry a token the app cannot read ([ADR-028](../../decisions/028-company-apps-in-isolated-frames.md)).
- A sign-in to a connected service opens the phone's browser and returns on `novogent://connection-return`. The server accepts the answer only from the person who started it.
- Calls run on [lib/audio-session.ts](../../../../../apps/native/lib/audio-session.ts) and its neighbours. The engines are the web's, in `packages/core/src/voice/live`.
- [modules/calendar](../../../../../apps/native/modules/calendar/index.ts) opens the system's own calendar form with a Bot's event filled in, and asks for no calendar permission. Before iOS 17, without a calendar app or in an older build, [add-event.ts](../../../../../apps/native/lib/add-event.ts) shares the event as a calendar file. The app never reads a calendar.
- An open sheet covers a page opened under it. Call `closeSheets` from `@novogent/ui-native/open-sheets` before a page opens by itself, as an answered call does.

## Notifications

- [modules/push](../../../../../apps/native/modules/push/index.ts) receives, decrypts and shows a note in Kotlin on Android, also while the app is closed. On an iPhone or iPad a notification service extension in the same module does it in Swift, for a native build made with the relay's address (`NOVOGENT_RELAY`). Until the phone is signed up there, the open app writes its own notes from the live stream ([push-news.ts](../../../../../apps/native/lib/push-news.ts)).
- [modules/progress](../../../../../apps/native/modules/progress/index.ts) keeps one quiet line on an Android phone for each reply that runs longer than a minute, from pushes `modules/push` passes over because they name no device beside `progress`. It draws only a newer `seq` and keeps ids and times, never the step's name. An `ended` update takes the line away and says nothing of the result; a line no update renews for 15 minutes leaves by itself. Its Stop runs [stop-work.ts](../../../../../apps/native/lib/stop-work.ts) without a screen. The server sends progress only to a phone whose app said that it shows it ([work-progress.ts](../../../../../apps/native/lib/work-progress.ts)), so an iPhone and an older build get none.
- [push-start.ts](../../../../../apps/native/lib/push-start.ts) answers a button without a screen, with the person's own session. A pressed note opens its page through [push-opening.ts](../../../../../apps/native/lib/push-opening.ts) once the workspace it belongs to is open.
- [ADR-018](../../decisions/018-push-through-expo-with-encrypted-payloads.md) holds the rules and what is not proven yet.

## Known limits

- On Android an update that crashes at start can leave the app on its splash screen until the person closes it; the next start runs the earlier code. The library's own restart does not finish there.
- No simulator has a camera, so scanning a code is untested. Specs open the same link.
- Builds are for simulators and development. Store and TestFlight builds need the maintainer's accounts.
- A server reached at home only through a reverse proxy cannot prove its home address, so the phone uses its https address there too.
- What a company app stores on the phone goes when Novogent closes ([ADR-019](../../decisions/019-phone-keeps-only-the-chat-list.md)).
- A Bot's page does not load a map, video or form of another site.
- The page of a Bot's computer sends text, taps and scrolling, but no arrow keys, Escape or shortcuts.
- A voice note longer than 30 minutes does not play.
- A sign-in to a connected service is lost when the system closes the app meanwhile, and Android leaves the browser's tab open behind the app.
- An https link opens the browser. Opening it in the app needs a domain that names the app.

## Planned

[The store plan](../../../../../docs/work/plans/2026-12-23-publish-the-phone-app-in-the-stores-jqcv8idx.md) holds this work, most of which needs an Apple or Google account:

- Expo UI for SwiftUI and Compose where a shared control is not enough.
- Live Activities, Dynamic Island and home-screen widgets through `expo-widgets`; a share extension (Swift) and an Android share target; App Intents for Siri, Shortcuts and the Action Button (Swift); an Apple Watch app (SwiftUI).
- Open questions: who sends to a closed iPhone app, how Swift targets join the Expo project (S16), background upload of large files (S7).
- Distribution through the stores.
