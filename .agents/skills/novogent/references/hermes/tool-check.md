# Whether a Bot's tool can run where the Bot lives

`dashboard/tool_check_routes.py` in Novogent's Hermes plugin answers it; [tool-check.ts](../../../../../packages/hermes/src/tool-check.ts) calls the routes, and `toolsetStanding` in [toolsets.ts](../../../../../packages/hermes/src/toolsets.ts) turns the answer into `ready`, `settingUp` and `why`.

## Why it is rung 3

Hermes's toolset list (rung 1) calls a toolset `configured` when its service needs nothing more, also on a machine without the program or the screen it runs with. Hermes builds a Bot's tool list from a check of each tool, and serves those checks on no route.

## Routes

- `POST /tools/check` (`profile`, `explain` one toolset or none) gives `runs`, by toolset, and `why` for the explained one. Toolsets whose check reads the running session (`cronjob`, `kanban`) are left out, and a toolset that is left out is judged by `configured` alone. The screen's own test starts a program, so only `explain` runs it.
- `POST /tools/routines` (`profile`, `name`, `enabled`) makes `platform_toolsets.cron` follow Hermes's switch, which writes the list of the chats only. A routines list with `no_mcp` stays as it is, because saving it would drop that mark.

## Traps

- The browser's check passes while its Chromium is missing. `toolsetStanding` also reads the chosen service's install state.
- On a Linux machine without a desktop, the screen driver fails its own test until the Bot's screen runs. The route then looks at the screen's programs instead.
- Hermes keeps one record for every install of a tool's program, so "the last install failed" may speak of another tool.
