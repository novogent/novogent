---
schemaVersion: 1
status: in_progress
priority: high
owner: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
dependsOn: []
reason: null
history:
  - at: 2026-12-23T19:19:50.246Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:34.579Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:42.960Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-23T19:26:58.836Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: ready
    to: draft
    reason: The app has to take most updates without a new native build, which adds a task and widens the decisions.
  - at: 2026-12-23T19:27:06.497Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:27:08.029Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-23T19:27:08.342Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-25T13:38:20.712Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: in_progress
    to: ready
    reason: The iPad, tablets, physical phones and VoiceOver leave the scope, and only specs a change reaches run again.
  - at: 2026-12-25T13:38:20.967Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: ready
    to: draft
    reason: The iPad, tablets, physical phones and VoiceOver leave the scope, and only specs a change reaches run again.
  - at: 2026-12-25T13:38:21.722Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-25T13:38:21.968Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-25T13:38:22.208Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: ready
    to: in_progress
    reason: null
---

# Build the iPhone, iPad and Android app

## Objective

A person can use all of Novogent from an iPhone, an iPad or an Android phone or tablet: talk with Bots, decide what waits, follow work and run the workspace. The app feels native on each system and shares its logic, words and look with the web.

## Scope

One Expo app in `apps/native` for iPhone, iPad and Android, with shared native controls in the new `packages/ui-native`. It covers every page and action of the web app that a phone can carry out. Client logic that both need moves to `packages/core`, and the web uses it from there.

The app keeps the web's product rules: rights, records and undo, Turkish and English, light and dark, the reader's clock and Novogent's own design. It is built locally under the identifier `com.novogent.bot`.

Exclude the stores, delivery to a closed iPhone app, widgets, Siri, the share extension and the watch, which the [publishing plan](2026-12-23-publish-the-phone-app-in-the-stores-jqcv8idx.md) holds. Exclude running a Bot on the phone, a full offline copy of conversations, and installing the server from a phone.

### Coverage

Counts at planning: 517 indexed procedures and 82 web route files. Names with a dot are the part of that router the task leads. A web feature finished while the plan is open is added here, and the last task repeats the review.

| Task                                                                                                                                       | API routers                                                                                                                                                        | Web routes                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Let the app and server agree on versions](../tasks/2026-12-23-let-the-app-and-server-agree-on-versions-1sf7cili.md)                       | `access`, `healthCheck`, `updates`                                                                                                                                 | none of its own                                                                                                                                                                                                                                                                                                                                                                                                                            |
| [Pair a phone and sign in](../tasks/2026-12-23-pair-a-phone-and-sign-in-7snbggj4.md)                                                       | `invitations`, `people`, `workspaces`, `privateData`                                                                                                               | `people`, `device`, `login`                                                                                                                                                                                                                                                                                                                                                                                                                |
| [Keep the app live through sleep and network changes](../tasks/2026-12-23-keep-the-app-live-through-sleep-and-network-changes-t8h17i58.md) | `live`                                                                                                                                                             | none of its own                                                                                                                                                                                                                                                                                                                                                                                                                            |
| [Open the Bots and move around the app](../tasks/2026-12-23-open-the-bots-and-move-around-the-app-nz1dg5zu.md)                             | `roster`, `shared`, `settings.menu`, `seen`                                                                                                                        | `__root`, `index`, `route`, `company/activity`                                                                                                                                                                                                                                                                                                                                                                                             |
| [Chat with a Bot](../tasks/2026-12-23-chat-with-a-bot-wyfb7mu2.md)                                                                         | `bots`, `pins`, `drafts`, `lookout`, `models`, `checkpoints`, `later`, `saved`, `carryOn`, `waits`, `reminders`                                                    | none of its own                                                                                                                                                                                                                                                                                                                                                                                                                            |
| [Show rich replies and answer cards](../tasks/2026-12-23-show-rich-replies-and-answer-cards-lw378v0a.md)                                   | `cards`, `offers`, `scans`, `secrets`, `pages`, `cardChoices`, `looks`, `putOff`                                                                                   | none of its own                                                                                                                                                                                                                                                                                                                                                                                                                            |
| [Send, receive and browse files](../tasks/2026-12-23-send-receive-and-browse-files-wtbdgqic.md)                                            | `files`, `fileVersions`, `documents`                                                                                                                               | `files/handed-over`, `files/index`, `files/view`, `files/handed.$fileId`                                                                                                                                                                                                                                                                                                                                                                   |
| [Talk with a Bot and watch its screen](../tasks/2026-12-23-talk-with-a-bot-and-watch-its-screen-qe8qmfyr.md)                               | `voice`, `computer`, `meetings`                                                                                                                                    | `bots/$botId/computer`, `bots/$botId/meetings/index`, `bots/$botId/meetings/$meetingId`                                                                                                                                                                                                                                                                                                                                                    |
| [Use topics and group conversations](../tasks/2026-12-23-use-topics-and-group-conversations-6gcjza15.md)                                   | `topics`, `groups`, `trash`                                                                                                                                        | `groups/$groupId`, `groups/new`, `settings/deleted`                                                                                                                                                                                                                                                                                                                                                                                        |
| [Notify a person on their phone](../tasks/2026-12-23-notify-a-person-on-their-phone-y5q9taud.md)                                           | `notifications`                                                                                                                                                    | `settings/notifications/bots`, `settings/notifications/devices/$device`, `settings/notifications/index`                                                                                                                                                                                                                                                                                                                                    |
| [Decide what waits for the person](../tasks/2026-12-23-decide-what-waits-for-the-person-uvzdcn55.md)                                       | `hub`, `company.decisions`, `actions`, `repairs`, `colleagues`                                                                                                     | `company/decisions/$decisionId`, `company/decisions/index`, `company/decisions/route`, `waiting`, `colleagues`                                                                                                                                                                                                                                                                                                                             |
| [Follow the board, goals and routines](../tasks/2026-12-23-follow-the-board-goals-and-routines-fby8mdkv.md)                                | `board`, `goals`, `routines`, `workPlans`, `workKinds`, `routineOffers`                                                                                            | `board/$cardId`, `board/index`, `bots/$botId/routines`, `bots/$botId/routines/$routineId`, `bots/$botId/routines/index`, `company/goals`, `routines`                                                                                                                                                                                                                                                                                       |
| [Create and manage Bots](../tasks/2026-12-23-create-and-manage-bots-ndkvyxz5.md)                                                           | `abilities`, `capabilities`, `connections`, `messaging`, `memory`, `passwords`, `botAdmin`, `botAccess`, `devices`, `mail`, `channelChats`, `following`, `lessons` | `bots/$botId/abilities`, `bots/$botId/about`, `bots/$botId/actions`, `bots/$botId/connections`, `bots/$botId/index`, `bots/$botId/memory`, `bots/$botId/messaging`, `bots/$botId/passwords`, `bots/$botId/rules`, `bots/$botId/settings`, `bots/from-link`, `bots/index`, `bots/new`, `connection-return.$connection`, `bots/$botId/mail`, `bots/$botId/conversations/index`, `bots/$botId/conversations/$chatId`, `bots/$botId/following` |
| [Run the company from the phone](../tasks/2026-12-23-run-the-company-from-the-phone-ksgbubo4.md)                                           | `company`, `organization`, `budget`, `reports`, `rules`, `data`, `templates`, `plans`, `setup.templates`, `neverRules`                                             | `company/budget`, `company/data`, `company/index`, `company/memory`, `company/memory_.team.$lead`, `company/organization`, `company/plan`, `company/policy`, `company/reports/$reportId`, `company/reports/index`, `company/reports/scorecard.$weekStart`, `company/rules`, `company/templates`, `company/usage`                                                                                                                           |
| [Open company apps and views](../tasks/2026-12-23-open-company-apps-and-views-hnj0vpa7.md)                                                 | `apps`, `views`                                                                                                                                                    | `apps.$app.$`, `apps.$app.index`, `apps.$app`, `company/apps`, `company/views`                                                                                                                                                                                                                                                                                                                                                             |
| [Set up a workspace and personal settings](../tasks/2026-12-23-set-up-a-workspace-and-personal-settings-47urwijw.md)                       | `setup`, `accounts`, `settings`, `style`, `bringOver`                                                                                                              | `settings/about`, `settings/company`, `settings/index`, `settings/models`, `settings/profile`, `settings/route`, `settings/security`, `settings/setup`, `welcome/arrived`, `welcome/connect`, `welcome/done`, `welcome/index`, `welcome/look`, `welcome/route`, `welcome/waiting`, `welcome/workspace`, `settings/writing`, `settings/mail`, `bring-over`                                                                                  |
| [Look after the server from the phone](../tasks/2026-12-23-look-after-the-server-from-the-phone-tcjq1qql.md)                               | `backups`, `localModels`, `hermesSettings`, `remoteAccess`, `transfer`                                                                                             | `settings/backups`, `settings/changes`, `settings/local-models`, `settings/logs`, `settings/memory`, `settings/remote-access`, `settings/server`, `settings/transfer`                                                                                                                                                                                                                                                                      |

## Delivery strategy

1. [Settle the decisions behind the phone app](../tasks/2026-12-23-settle-the-decisions-behind-the-phone-app-oyhnkdvy.md) first, then [build and test the app on simulators](../tasks/2026-12-23-build-and-test-the-app-on-simulators-elm681le.md). [Let the app and server agree on versions](../tasks/2026-12-23-let-the-app-and-server-agree-on-versions-1sf7cili.md) and [draw Novogent's controls natively](../tasks/2026-12-23-draw-novogent-s-controls-natively-yvl84ory.md) can run side by side. The server half of the version answer should reach a server release early. [Update the app without a new build](../tasks/2026-12-23-update-the-app-without-a-new-build-wu2qkezk.md) follows it, so later tasks ship as code and the first native build already holds the modules they need.
2. [Pair a phone and sign in](../tasks/2026-12-23-pair-a-phone-and-sign-in-7snbggj4.md), [keep the app live through sleep and network changes](../tasks/2026-12-23-keep-the-app-live-through-sleep-and-network-changes-t8h17i58.md), [open the Bots and move around the app](../tasks/2026-12-23-open-the-bots-and-move-around-the-app-nz1dg5zu.md) and [chat with a Bot](../tasks/2026-12-23-chat-with-a-bot-wyfb7mu2.md) follow in that order. At the end of this step the app is useful every day on a simulator.
3. [Show rich replies and answer cards](../tasks/2026-12-23-show-rich-replies-and-answer-cards-lw378v0a.md), [send, receive and browse files](../tasks/2026-12-23-send-receive-and-browse-files-wtbdgqic.md), [use topics and group conversations](../tasks/2026-12-23-use-topics-and-group-conversations-6gcjza15.md), [notify a person on their phone](../tasks/2026-12-23-notify-a-person-on-their-phone-y5q9taud.md) and [create and manage Bots](../tasks/2026-12-23-create-and-manage-bots-ndkvyxz5.md) depend only on the chat. [Talk with a Bot and watch its screen](../tasks/2026-12-23-talk-with-a-bot-and-watch-its-screen-qe8qmfyr.md), [decide what waits for the person](../tasks/2026-12-23-decide-what-waits-for-the-person-uvzdcn55.md), [follow the board, goals and routines](../tasks/2026-12-23-follow-the-board-goals-and-routines-fby8mdkv.md) and [open company apps and views](../tasks/2026-12-23-open-company-apps-and-views-hnj0vpa7.md) build on them.
4. [Run the company from the phone](../tasks/2026-12-23-run-the-company-from-the-phone-ksgbubo4.md), [set up a workspace and personal settings](../tasks/2026-12-23-set-up-a-workspace-and-personal-settings-47urwijw.md) and [look after the server from the phone](../tasks/2026-12-23-look-after-the-server-from-the-phone-tcjq1qql.md) complete the owner's work. [Prove the phone app against the whole product](../tasks/2026-12-23-prove-the-phone-app-against-the-whole-product-f9ab30aj.md) closes the plan.

Each task delivers its screens on both systems with the server and shared code they need. The simulators, the emulator and the isolated stack are shared, so one session runs native specs at a time. Several sessions work in this checkout, and the plan on Bot access changes the same API. Read its state before a task that touches chat, groups or files.

If a task changes the web's code, its web smoke specs join that task's run. If a native dependency blocks a feature, revert its commit and keep the task open with the evidence. The app is not distributed during this plan, so no released app has to be recovered.

## Acceptance criteria

- [ ] A change made only in TypeScript, words, pictures or styles reaches an installed app without a new build.
- [ ] A new phone pairs, signs in and completes a conversation with a Bot on both systems.
- [ ] Every row of the coverage table has evidence from a native spec, or a stated reason for its absence.
- [ ] The phone, web and desktop apps agree on the same conversation, decision and task after each of them changes it.
- [ ] The app recovers from sleep, a lost network and a server restart without repeating or losing a message.
- [ ] The phone stores only the chat list and the session key after use.
- [ ] Development, builds and tests need no Expo, Firebase, Apple Developer or Google Play account.

## Verification

Run the native specs a change reaches on an iPhone simulator and an Android phone emulator, against the isolated stack with the development Hermes and the fake model. Use the web app as a second client in the same workspace. Cover a member account, a second workspace, a closed session, an unreachable server and an app that is too old.

Each task runs its package's `check-types` and tests, and its native specs once when finished, under AGENTS.md "Ship fast, verify once". The last task adds the TalkBack pass, the largest text and the measurements that single tasks cannot establish. Report simulator and emulator results separately. An iPad, a tablet, a physical phone and VoiceOver are out of scope and are reported as not run.

## Evidence

<!-- Actual results go here. -->

## Notes

- Planning baseline: `apps/native` holds scaffold screens only and uses none of `packages/core`, `packages/i18n` or `packages/tokens`. This is a source review. No native build ran.
- Expo SDK 58 is the current stable release and 59 is a preview.
- Camera, microphone, Bluetooth, battery use and a locked phone need physical devices. They stay named gaps here.
