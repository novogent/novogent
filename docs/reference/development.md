# Development

How to run Novogent from this repository, and where each part lives.

## Run it

Requirements: Node 24.15 or newer, pnpm 11.

```bash
pnpm install
cd packages/db && pnpm exec drizzle-kit push && cd ../..   # create the local database
pnpm run dev                                                # web, server and native together
```

- Web: http://localhost:5732
- Server: http://localhost:5731
- Mobile: `pnpm native:ios` or `pnpm native:android` builds the app and opens it in a simulator. iOS needs a Mac with Xcode and
  CocoaPods, Android needs the Android SDK and Java 21. No Expo account takes part.

Each app keeps its environment schema in `.env.schema` (varlock). Secrets live in ignored `.env` files.
Run `pnpm run env:generate` after changing a schema.

| Script                                                   | What                                                  |
| -------------------------------------------------------- | ----------------------------------------------------- |
| `pnpm run dev` / `dev:web` / `dev:server` / `dev:native` | Development servers                                   |
| `pnpm run dev:multi`                                     | Development servers and the `agency` company together |
| `pnpm run dev:setup-hermes` / `dev:fake-model`           | Development Hermes home and its stand-in model        |
| `pnpm run ci`                                            | Every repository gate; run it before each push        |
| `pnpm run check`                                         | Lint and format in place (oxlint, oxfmt)              |
| `pnpm smoke` / `pnpm smoke:native`                       | Browser specs, and phone app specs on simulators      |
| `pnpm work` / `pnpm ctx`                                 | Work records and the knowledge index                  |
| `pnpm run db:generate` / `db:migrate` / `db:studio`      | Database tools                                        |
| `pnpm run auth:generate`                                 | Regenerate the auth schema                            |

The full command list is in [AGENTS.md](../../AGENTS.md#important-cli-commands).

`pnpm run db:push` is an interactive Turborepo task; in a non-interactive shell run
`pnpm exec drizzle-kit push` inside `packages/db`.

## Repository

| Path                                  | What                                                                                                              |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `apps/web`                            | Web app and PWA (React 19, TanStack Router, Vite, Tailwind v4), port 5732                                         |
| `apps/native`                         | iOS and Android app (Expo, React Native, Uniwind)                                                                 |
| `apps/server`                         | Novogent server (Hono on Node), port 5731 (5831 installed); API reference at `/api-reference` in development only |
| `apps/desktop`                        | Desktop app (Electron)                                                                                            |
| `apps/cli`                            | The `novogent` command: installs, updates and runs Novogent                                                       |
| `packages/*`                          | API, auth, database, Hermes connection, installer, memory, shared client logic, translations, tokens, avatars, UI |
| `hermes-plugin/`                      | Novogent's plugin for Hermes Agent (Python)                                                                       |
| `templates/`                          | Ready-made companies, Bots and views                                                                              |
| `tooling/*`                           | Repository hooks and checks, work records, validators, knowledge index, smoke harness                             |
| `deploy/`                             | The Docker image, its Compose file and the Coolify setup                                                          |
| [`AGENTS.md`](../../AGENTS.md)        | The operating contract for the AI agents that write Novogent                                                      |
| [`docs/`](../README.md)               | Product, reference, standards, work records and shared memory                                                     |
| [`.agents/`](../../.agents/README.md) | The Novogent skill, architecture decisions and their catalog                                                      |

The [workspace reference](workspace.md) describes every package.

This public repository starts from a single initial commit. Commit hashes in older work records and notes name commits from the earlier private development history.
