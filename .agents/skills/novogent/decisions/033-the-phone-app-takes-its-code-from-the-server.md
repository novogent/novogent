# ADR-033: The phone app takes its code from the company's server

> Status: Accepted
> Date: 2026-12-23
> Basis: A native build and a store review are slow, and people update apps late, so a change should need them only when the native part changes. The code must still come from the publisher alone.
> Evidence: Source review of `expo-updates` 58.0.25; tests of the server's answers, the signature and the fingerprint check; `pnpm smoke:native updates` on a simulated iPhone, iPad and Android phone with release builds

## Context

The phone app has two parts. The native part is the signed program with its modules, permissions and icons, and only a build changes it. The rest is TypeScript, words, styles and pictures, which `expo-updates` can replace on an installed app. Apple and Google allow this for code that the app interprets and that keeps the app's purpose.

Each company updates its own server when it chooses ([ADR-022](022-distribution-through-the-installer.md)), so an app that updates elsewhere runs ahead of or behind the server it talks to. No Expo account takes part ([ADR-017](017-native-apps-with-expo-and-uniwind.md)).

## Decision

- **Source.** A Novogent release carries the phone app's code for iOS and Android. The company's server serves it in the Expo Updates protocol without a session, as it serves the web app. No other service takes part.
- **Trust.** The publisher signs each manifest, which names every file by its hash. The certificate is built into the app. A server can withhold an update and cannot change one. The private key is the maintainer's, stays outside the repository and GitHub, and is separate from the release key because the protocol needs RSA.
- **Address.** A small native module gives `expo-updates` the paired server's address before the library starts, through `overrideConfiguration`. The app changes the address only for a server with a newer release, because the library accepts an update of any age after its address changed. With several workspaces the newest release serves them all, within the versions both sides accept.
- **Way back.** The code built into the app stays available, and a version that crashes before the first screen is drawn is left behind on the next start. The library takes the first thing drawn for a start that worked, so the app draws nothing until the first screen's code has run. A version that crashes later stays, and the library looks for a newer one before it lets the app close. `disableAntiBrickingMeasures` stays off, because it removes the way back.
- **When.** An update downloads in the background and applies at the next opening. The app restarts at once only when the server no longer accepts its version, and never while a person is writing or on a call.
- **Native version.** A committed file holds the native part's version and its fingerprint for each system. An update reaches only apps with the same native version. A check refuses a changed fingerprint until the version is raised, so nobody ships a native change by accident.
- **Fewer native changes.** The first build carries every module and permission the app is known to need. A new capability uses, in this order, TypeScript on what the build holds, then a module already in it, then a native change, which waits for others and ships with them.

## Alternatives and consequences

| Option                                                   | Benefit                                                                                      | Cost or reason not selected                                                              |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| The company's server, signed by the publisher (selected) | The app and its server come from one release; works without the internet on a local network. | A small native module; the release package grows.                                        |
| Expo's hosted update service                             | Nothing to build.                                                                            | Needs an Expo project; every phone reports to an outside service.                        |
| One fixed update address for all                         | No native module.                                                                            | The publisher runs a host for every company, and the app runs ahead of servers that lag. |
| The library's own address override                       | No native module.                                                                            | Needs `disableAntiBrickingMeasures`, so a bad update leaves an app that cannot open.     |
| Showing the web app in the phone app                     | Every change arrives at once.                                                                | Not a native app ([ADR-017](017-native-apps-with-expo-and-uniwind.md)).                  |

A hostile server could offer an older genuine version that the publisher signed. The app does not follow a server that names an older release, and the native version limits how far back such code can be.

These still need a build: a new native module or a new version of one, an Expo SDK or React Native upgrade, a permission, an icon, a widget or watch app, and anything else in the signed program.

## Implementation and evidence

Implemented: the signed export (`apps/native/scripts/phone-code.mts`), the server's routes (`apps/server/src/phone-code.ts`), the native module (`apps/native/modules/update-address`), the native version with its check, and the packaging. On all three simulated devices a release build refused unsigned, altered and replaced code, took the genuine code without a build, kept it beside an older server and left a crashing version behind. On Android the start that crashes can stay on the splash screen, because the library's own restart does not finish; the next start runs the earlier code. Not shown yet: a real phone, and a release with the publisher's certificate, which does not exist. In `expo-updates` 58.0.25 a manifest may name its files by relative addresses, which the library resolves against the update address, so one signed manifest serves every company. `AppController.overrideConfiguration` on iOS and `UpdatesController.overrideConfiguration` on Android set the address before start and keep the built-in code as a way back.

## Verification

With release builds on both systems: a changed screen arrives without a build, an altered or wrongly signed update is refused, a crashing one is left behind, an older server changes nothing, and an app with another native version receives none. The fingerprint check refuses an unmarked native change.

## Revisit conditions

Revisit if a store refuses this use, if `expo-updates` removes the configuration call, or if it gains a safe way to change the address itself.
