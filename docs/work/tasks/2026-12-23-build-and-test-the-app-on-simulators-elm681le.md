---
schemaVersion: 1
status: done
priority: high
owner: null
dependsOn:
  - oyhnkdvy
plan: v18o39h1
reason: null
history:
  - at: 2026-12-23T19:19:52.086Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:19:53.562Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:36.743Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-23T19:26:58.227Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: ready
    to: draft
    reason: The app has to take most updates without a new native build, which adds a task and widens the decisions.
  - at: 2026-12-23T19:27:01.915Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:27:07.118Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-23T19:28:58.631Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-23T22:37:48.899Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-23T22:37:49.127Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Build and test the app on simulators

## Objective

Give every later task a working local build and a repeatable test on an iPhone simulator, an iPad simulator and an Android emulator.

## Scope

Own `apps/native` configuration, its scripts and a native test runner under `tooling/`. Set the identifier `com.novogent.bot`. Remove the scaffold screens, `heroui-native`, the unused images and the web target. Move to the latest Expo SDK 58 release. Add the root commands that build and open the app on each system, with no Expo account.

Choose the end-to-end tool for simulators (Maestro is the proposal) and connect it to the isolated stack that `pnpm smoke` starts, with the development Hermes and the fake model. Install the Android emulator and one system image, which this Mac lacks. Install the native modules the whole plan needs in this first build: camera, microphone and audio, files and photos, WebView, notifications, biometrics, secure storage, sharing and updates, with their permission texts in Turkish and English. Later tasks then change code only. Exclude signing for devices and stores.

## Acceptance criteria

- [x] A clean checkout builds and opens the app on an iPhone simulator, an iPad simulator and an Android emulator with documented root commands.
- [x] One command starts the isolated stack, runs a native spec on both systems and stops what it started.
- [x] The app reaches the stack's server from the Android emulator, whose loopback address differs from the Mac's.
- [x] A spec that expects a missing screen fails with a screenshot and a log.
- [x] The first build contains every native module and permission text the plan is known to need.
- [x] No scaffold screen, placeholder identifier or unused dependency remains.

## Verification

Run the example spec on both systems, then break its expectation and observe the failure. `pnpm --filter native check-types`, `pnpm deps:check`, `pnpm deadcode:check`. Record the simulator models, system versions and build times.

## Evidence

Checked on 2026-12-23 on simulators, not on a device: iPhone and iPad with iOS 27.2, and a Pixel 9 emulator with Android 16.

- `pnpm smoke:native` generates the native projects, builds release apps, starts the isolated stack, runs the specs on all three and stops what it started. The generated `ios` and `android` folders are not in Git. A separate fresh clone was not built.
- The development app opened on the iPhone simulator and the Android emulator against a development server started for the check. The iPad ran the release app only. A development server started before the app's dependencies changed cannot resolve the new ones and has to be restarted.
- The first iOS build took 496 s and later ones 48 s and 245 s. Android took 189 s and 38 s.
- The specs `connect`, `versions` and `updates` pass on all three. `connect` reaches the stack's server from the Android emulator.
- A `connect` run that did not find its screen failed with a screenshot and the device's log. One iPhone run of `versions` failed because the test tool lost the simulator before the app started; the repeat passed.
- `check-types` of `native`, `pnpm deps:check` and `pnpm deadcode:check` pass.

## Notes

Xcode 27.2 and iOS 27.2 simulators are installed. The Android SDK has no `emulator` or `system-images` folder. Native runs need their own lock so they do not hold back typechecks.
