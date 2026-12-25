# The relay for closed iPhones

Apple wakes a closed app only for a message signed with the key of the account that published the app. Every company runs its own Novogent server, and that key cannot be given to them. This service holds it and passes on the notes those servers encrypted. [ADR-018](../../.agents/skills/novogent/decisions/018-push-through-expo-with-encrypted-payloads.md) owns the decision, what the relay sees and what was rejected.

## Who needs it

| Device                                                           | What carries a notification                              | Needs the relay |
| ---------------------------------------------------------------- | -------------------------------------------------------- | --------------- |
| A browser, or the web app on a home screen, an iPhone's included | The company's server, through the browser's push service | No              |
| The Android app                                                  | The company's server, through Google Play services       | No              |
| The desktop app                                                  | The app itself, while it is open                         | No              |
| The iPhone and iPad app while it is closed                       | The company's server, through this relay and Apple       | Yes             |

When the relay is away, only the last row stops. The publisher runs one relay for every installation of the published app. A company that builds the app under its own Apple account and app id runs its own relay with its own key.

## Run it

`pnpm --filter relay build` writes `dist/index.mjs`, one file that Node runs. It needs a public https address in front of it, keeps no data and reads its settings from the environment:

| Variable                      | Meaning                                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------- |
| `RELAY_ORIGIN`                | The public https origin, without a path. Servers sign for exactly this one.                             |
| `APNS_KEY_FILE`               | The path of Apple's `.p8` key. Keep it outside the repository, readable by the service's account alone. |
| `APNS_KEY_ID`, `APNS_TEAM_ID` | The key's id and the Apple team's id.                                                                   |
| `APNS_TOPIC`                  | The app's bundle id. Default `com.novogent.bot`.                                                        |
| `HOST`, `PORT`                | Where it listens. Default `127.0.0.1` and `5760`.                                                       |

`GET /health` answers `{"ok":true}`. Apple offers a key's file for download once, so keep a backup. A new key ends every address the relay gave out, and each phone signs up again when its app opens.

## Name it in the app

Set `NOVOGENT_RELAY` to the relay's origin when the iOS project is generated (`expo prebuild`). The address is part of the native app, so the updates a server hands out keep it, and another address needs a new build. An app built without it signs up nowhere and shows notes only while it is open.
