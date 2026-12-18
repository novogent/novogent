# Runtime and contract review

## Choose the owner from current dependencies

Read the [root manifest](../../../../package.json), the [workspace catalog](../../../../pnpm-workspace.yaml) and the [task configuration](../../../../turbo.json) for membership, versions and task inputs. Use `pnpm ctx unit <package>` for a package's exports and dependents, then verify transitive imports rather than inferring runtime safety from a file name: a client may import `@novogent/api` types and `schemas/*`, never a router's runtime code.

| Behavior                                                  | Owner                                                                 |
| --------------------------------------------------------- | --------------------------------------------------------------------- |
| A capability Hermes or a Hermes plugin provides           | Hermes, through the ladder in [ng-hermes](../../ng-hermes/SKILL.md)   |
| A Hermes call, its zod result and its event normalization | `packages/hermes`                                                     |
| A procedure, its input and output schema                  | `packages/api`, hosted by `apps/server`                               |
| Identity, sessions and devices                            | `packages/auth`                                                       |
| A persisted Novogent record                               | `packages/db`                                                         |
| Client state and logic shared by web, native and desktop  | `packages/core`, which receives transports as parameters              |
| User-facing text                                          | `packages/i18n`                                                       |
| Colour, type, space, radius, motion and the Bot hue       | `packages/tokens`                                                     |
| Web primitives / native primitives                        | `packages/ui` / `packages/ui-native` (planned)                        |
| Routes, screens, providers and device integrations        | `apps/web`, `apps/native`, `apps/desktop` (planned)                   |
| Company-layer work Hermes lacks that Bots or Hermes call  | Novogent's Hermes plugin `hermes-plugin/`                             |
| Installation, user service and updates                    | the planned installer ([ng-operations](../../ng-operations/SKILL.md)) |

`packages/core` shows the dependency-inversion pattern: `useBotChat` takes the oRPC client as a parameter, so each platform brings its own transport and core imports no platform code. Prefer that shape over a platform import in a shared owner.

## Review a contract by consumer

For each changed field, procedure, event, default or permission, record the producer, every consumer, its storage lifetime and the change it needs. Before launch, AGENTS.md "No legacy before launch" settles each row: callers, generated consumers and persisted rows move to the new shape in one change, with no compatibility layer or data migration.

| Consumer                        | Required question                                                                                          |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| In-repository caller            | Do the caller and owner change together, with no unused compatibility layer?                               |
| Web, native and desktop clients | Does every client's screen and `packages/core` reducer handle the new shape, on each platform?             |
| Event-stream subscriber         | What does a client that reconnects mid-turn see, and does the history reload still agree with live events? |
| Hermes payload                  | Is the method served and the field present at the installed Hermes version, and is it validated with zod?  |
| Persisted SQLite row            | Which schema change and generated migration carry it, applied to the development database only?            |
| Generated output                | Which generator input changes, and which runtime loads the output?                                         |
| Bot-facing text                 | Is it English, and does a Bot still answer the person in the person's language?                            |

After the first release, installed phone apps and other companies' Hermes versions become independent consumers; the maintainer amends "No legacy before launch" then, and this table gains release-compatibility questions.

When a change needs a new decision, compare alternatives against the same required combinations and describe the chosen owner and its costs in the record. Do not turn an implementation default, a test fixture or the requester's own installation into a commitment for every company.
