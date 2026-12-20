// Applies a development company template from scripts/dev/templates/<name> to the company whose
// Hermes home, lock directory, working folder and database the environment names, as
// `pnpm dev:company <name> --template <template>` runs it before the company's server starts.
// Everything goes through Novogent's own owners: the procedures a Bot calls (Bots, routines,
// cards, groups) and the settings import (policy, goals, organization, budgets), so a template
// company is set up exactly as one the apps set up. What already exists is kept, so a second run
// only adds what is missing.
// Usage: tsx scripts/company-template.ts <template directory>
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

import { importSettings } from "@novogent/api/company/transfer";
import type { Context } from "@novogent/api/context";
import { appRouter } from "@novogent/api/routers/index";
import {
  answerStyleSchema,
  botAvatarSchema,
  botIdSchema,
  newBotIdSchema,
} from "@novogent/api/schemas/bots";
import { newGroupSchema } from "@novogent/api/schemas/groups";
import {
  routineCheckSchema,
  routineResultSchema,
  whenSchema,
} from "@novogent/api/schemas/routines";
import { settingsFileSchema } from "@novogent/api/schemas/transfer";
import { NOVOGENT_VERSION } from "@novogent/api/version";
import { AS_INSTRUCTED, instructionsOpening, startingInstructions } from "@novogent/core";
import { createDb } from "@novogent/db";
import { groups, HermesHub } from "@novogent/hermes";
import { createRouterClient } from "@orpc/server";
import { z } from "zod";

const botSpec = z.object({
  name: z.string(),
  role: z.string(),
  hue: z.number(),
  answers: answerStyleSchema.partial(),
  habits: z.string(),
  avatar: botAvatarSchema,
});

const templateSchema = z.object({
  main: botSpec,
  bots: z.array(botSpec.extend({ id: newBotIdSchema })),
  routines: z.array(
    z.object({
      botId: botIdSchema,
      name: z.string(),
      when: whenSchema,
      result: routineResultSchema.optional(),
      instruction: z.string(),
      check: routineCheckSchema.optional(),
    }),
  ),
  cards: z.array(
    z.object({
      title: z.string(),
      body: z.string(),
      botId: botIdSchema.nullable(),
      state: z.enum(["todo", "ready", "scheduled", "blocked", "done"]),
      reason: z.string().optional(),
    }),
  ),
  groups: z.array(newGroupSchema),
  /** Folders in the working folder that start as git repositories of their own. */
  repos: z.array(z.string()),
  /** Commands run in the working folder once its files are in, such as one writing goal numbers. */
  setup: z.array(routineCheckSchema),
});

const env = z
  .object({
    HERMES_HOME: z.string().min(1),
    HERMES_GATEWAY_LOCK_DIR: z.string().min(1),
    HERMES_BIN: z.string().optional(),
    HERMES_AGENT_DIR: z.string().optional(),
    NOVOGENT_WORKSPACE: z.string().min(1),
    DATABASE_URL: z.string().min(1),
  })
  .parse(process.env);

const templateDir = resolve(process.argv[2] ?? "");
if (!existsSync(join(templateDir, "template.json"))) {
  console.error("Usage: tsx scripts/company-template.ts <template directory>");
  process.exit(2);
}
const label = `template ${relative(resolve(templateDir, ".."), templateDir)}`;
const log = (line: string) => console.log(`${label}: ${line}`);
const today = new Date();

const template = templateSchema.parse(JSON.parse(dated(read("template.json"))));
const settings = settingsFileSchema.parse(JSON.parse(read("settings.json")));
const workspace = env.NOVOGENT_WORKSPACE;

copyWorkspace(join(templateDir, "workspace"), workspace);
for (const command of template.setup)
  execFileSync(process.execPath, [command.file, ...command.args], {
    cwd: workspace,
    stdio: "inherit",
  });
for (const repo of template.repos) startRepository(join(workspace, repo));

const db = createDb({ DATABASE_URL: env.DATABASE_URL });
const hub = await HermesHub.fromEnv(env, {
  client: { name: "novogent-template", version: NOVOGENT_VERSION },
  cwd: workspace,
  log,
});
const hermes = () => Promise.resolve(hub);
// The main Bot sets the company up, as it would through Novogent's plugin; no person started it.
const context: Context = {
  db,
  hermes,
  trustedOrigins: [],
  session: null,
  bot: { profile: "default", person: null },
};
const api = createRouterClient(appRouter, { context });

try {
  await api.botAdmin.update({
    botId: "default",
    ...look(template.main),
    template: null,
  });
  await api.company.joinBot({ botId: "default" });
  const present = new Set((await hub.listBots()).map((profile) => profile.name));
  // A run stopped while it made a Bot leaves the profile half set up; both calls are safe to repeat.
  for (const bot of template.bots.filter((each) => present.has(each.id))) {
    await api.botAdmin.update({ botId: bot.id, ...look(bot), template: null });
    await api.company.joinBot({ botId: bot.id });
  }
  // One at a time: Hermes provisions each new profile for about a minute, and three at once pushed
  // `profiles.create` past the gateway's 120-second limit.
  for (const bot of template.bots.filter((each) => !present.has(each.id))) {
    const making = await api.botAdmin.create({ id: bot.id, ...look(bot), template: null });
    for await (const event of making)
      if (event.type === "step") log(`Bot ${bot.id}: ${event.step}`);
    log(`Bot ${bot.id} (${bot.name}) made`);
  }

  const imported = await importSettings(db, hermes, { kind: "system", id: null }, settings, log);
  log(
    `settings: policy ${imported.policy ? "set" : "unchanged"}, ${imported.goals} goals, ${imported.projects} projects, ${imported.bots} Bot lines, ${imported.budgets} budgets`,
  );

  const routineNames = new Map<string, Set<string>>();
  for (const routine of template.routines) {
    let names = routineNames.get(routine.botId);
    if (!names) {
      const listed = await api.routines.list({ botId: routine.botId });
      names = new Set(listed.routines.map((each) => each.name));
      routineNames.set(routine.botId, names);
    }
    if (names.has(routine.name)) continue;
    const { instruction, ...rest } = routine;
    await api.routines.create({ ...rest, from: { kind: "own", instruction } });
    names.add(routine.name);
    log(`routine "${routine.name}" for ${routine.botId} made`);
  }

  const board = await api.board.list();
  const titles = new Set(board.columns.flatMap((column) => column.cards.map((card) => card.title)));
  for (const card of template.cards) {
    if (titles.has(card.title)) continue;
    // A card starts on nobody in `todo`, takes its Bot there and only then moves, so a card meant
    // to wait never reaches Hermes's dispatcher as ready.
    const { id } = await api.board.create({
      title: card.title,
      body: card.body,
      botId: null,
      goalMode: false,
    });
    if (card.botId) await api.board.assign({ id, botId: card.botId });
    if (card.state !== "todo") await api.board.move({ id, to: card.state, reason: card.reason });
    log(`card "${card.title}" made, ${card.state}`);
  }

  const rooms = new Set(
    (await groups.listRooms(hub))
      .filter((room) => room.disbanded_at == null)
      .map((room) => room.name),
  );
  for (const group of template.groups) {
    if (rooms.has(group.name)) continue;
    await api.groups.create(group);
    log(`group "${group.name}" made`);
  }
} finally {
  await hub.close();
}
log("applied");

function read(file: string): string {
  return readFileSync(join(templateDir, file), "utf8");
}

/** The editor's fields for a Bot of the template, its instructions written as Hermes reads them. */
function look(bot: z.infer<typeof botSpec>) {
  return {
    name: bot.name,
    role: bot.role,
    hue: bot.hue,
    avatar: bot.avatar,
    soul: `${startingInstructions(instructionsOpening(bot.name, bot.role), bot.habits)}\n`,
    answerStyle: { ...AS_INSTRUCTED, ...bot.answers },
  };
}

/**
 * The text with each date token as a date around today, so the records always read as recent:
 * `{{day}}`, `{{day-3}}`, `{{day+2}}` (YYYY-MM-DD) and `{{month}}`, `{{month-1}}` (YYYY-MM).
 */
function dated(text: string): string {
  return text.replace(
    /\{\{(day|month)(?:([+-])(\d+))?\}\}/g,
    (_, unit: string, sign?: string, amount?: string) => {
      const offset = (sign === "-" ? -1 : 1) * Number(amount ?? 0);
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      if (unit === "day") date.setDate(date.getDate() + offset);
      else date.setMonth(date.getMonth() + offset, 1);
      const pad = (n: number) => String(n).padStart(2, "0");
      const month = `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
      return unit === "day" ? `${month}-${pad(date.getDate())}` : month;
    },
  );
}

/** Copies the template's working folder in, dated; a file the company already has is kept. */
function copyWorkspace(from: string, to: string): void {
  for (const entry of readdirSync(from, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile()) continue;
    const source = join(entry.parentPath, entry.name);
    const target = join(to, dated(relative(from, source)));
    if (existsSync(target)) continue;
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, dated(readFileSync(source, "utf8")));
  }
}

/** Makes a folder a git repository with its files as the first commit, unless it is one. */
function startRepository(dir: string): void {
  if (existsSync(join(dir, ".git"))) return;
  const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, stdio: "ignore" });
  git("init", "-q", "-b", "main");
  git("add", ".");
  git(
    "-c",
    "user.name=Novogent template",
    "-c",
    "user.email=template@novogent.invalid",
    "commit",
    "-q",
    "-m",
    "Start the project",
  );
}
