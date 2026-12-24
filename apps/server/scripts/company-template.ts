// Sets a development company up from a company template (`templates/companies/<id>`), as `pnpm
// dev:company <name> --template <id>` runs it before the company's server starts, against the Hermes
// home, lock directory, working folder and database the environment names. It takes the way a real
// company takes: the template becomes the draft plan in the working folder, the same check reads it
// and the same engine brings it in. `scripts/dev/demo/<id>` adds what a company has after some
// months of work, when that template has a demo. A second run only adds what is missing.
// Usage: tsx scripts/company-template.ts <template id>
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

import { accessFor } from "@novogent/api/access/access";
import { bindPrimary, botIdOf, discoverBots } from "@novogent/api/company/identity";
import type { Context } from "@novogent/api/context";
import { startNotifications } from "@novogent/api/push/notifier";
import { appRouter } from "@novogent/api/routers/index";
import { newProfileNameSchema } from "@novogent/api/schemas/bots";
import { companyManifestSchema, PLAN_MAIN } from "@novogent/api/schemas/template-format";
import { botFields, planBindings, type ApplyContext } from "@novogent/api/templates/apply";
import { RECORDS_COMMAND, templateCatalog } from "@novogent/api/templates/catalog";
import { isReady, PLAN_FOLDER, readDraft, startDraft } from "@novogent/api/templates/draft";
import { applyInstall, currentPlan, recordInstall } from "@novogent/api/templates/installs";
import { planOfRole, startingPlan, type Plan } from "@novogent/api/templates/plan";
import { NOVOGENT_VERSION } from "@novogent/api/version";
import { grantSoleOwner } from "@novogent/auth/bot-access";
import { createDb } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { HermesHub } from "@novogent/hermes";
import { createRouterClient } from "@orpc/server";
import { z } from "zod";

/** What `scripts/dev/demo/<id>/demo.json` says beside its `workspace/` folder. */
const demoSchema = z.strictObject({
  /** The main Bot's name. */
  main: z.string(),
  /** The company in one line, as a plan carries it. */
  company: z.string(),
  /** Bots the template leaves for later that are on this team already. */
  start: z.array(newProfileNameSchema),
  /** Why each part of the plan is as it is, as the owner reads it. */
  reasons: z.record(z.string(), z.string()),
  /** The projects of each goal, by the goal's id in the template. */
  projects: z.record(z.string(), z.array(z.string())),
  /** Folders in the working folder that start as git repositories of their own. */
  repos: z.array(z.string()),
  cards: z.array(
    z.object({
      title: z.string(),
      body: z.string(),
      role: newProfileNameSchema.nullable(),
      state: z.enum(["todo", "ready", "scheduled", "blocked", "done"]),
      reason: z.string().optional(),
    }),
  ),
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

const MAIN_PROFILE = "default";
const LANGUAGE = "en";
const STAND_IN = "company-template";
const id = process.argv[2] ?? "";
const catalog = templateCatalog();
const template = catalog.company(id, LANGUAGE)?.plan;
if (!template) {
  console.error("Usage: tsx scripts/company-template.ts <a folder of templates/companies>");
  process.exit(2);
}
const log = (line: string) => console.log(`template ${id}: ${line}`);
const today = new Date();
const workspace = env.NOVOGENT_WORKSPACE;
const demoDir = resolve(import.meta.dirname, "../../../scripts/dev/demo", id);
const demo = existsSync(demoDir)
  ? demoSchema.parse(JSON.parse(dated(readFileSync(join(demoDir, "demo.json"), "utf8"))))
  : null;
if (demo) copyWorkspace(join(demoDir, "workspace"), workspace);

const db = createDb({ DATABASE_URL: env.DATABASE_URL });
const hub = await HermesHub.fromEnv(env, {
  client: { name: "novogent-template", version: NOVOGENT_VERSION },
  cwd: workspace,
  log,
});
await bindPrimary(db, hub);
const mainId = botIdOf(hub, MAIN_PROFILE);
await removeStandIn();
// A Bot nobody asked changes nothing, so the main Bot sets the company up for its owner. Before the
// first sign-up a stand-in without a sign-in is that owner; it goes at the end, because an account
// closes the first sign-up.
const owner =
  (await db.query.user.findFirst({ where: { superadmin: true } })) ?? (await addStandIn());
await grantSoleOwner(db);
const context: Context = {
  db,
  hermes: () => Promise.resolve(hub),
  trustedOrigins: [],
  session: null,
  bot: { profile: mainId, person: owner },
};
const actor: ApplyContext["actor"] = { kind: "person", id: owner.id };
const api = createRouterClient(appRouter, { context });
// A routine stores its notification setting through these. Nobody has a device yet, so they tell
// no one and watch nothing.
const notifications = startNotifications({
  db,
  hermes: context.hermes,
  compose: () => null,
  subject: "https://novogent.invalid",
  watch: async () => ({ stop() {} }),
  log,
});

try {
  const install = (await currentPlan(db)) ?? (await startPlan(template));
  const draft = await readDraft(workspace, catalog, { applied: install.appliedAt !== null });
  if (!draft?.plan || !isReady(draft))
    throw new Error(
      [
        "The plan is not ready.",
        ...(draft?.issues ?? []).map((i) => `${i.part} ${i.message}`),
      ].join("\n"),
    );
  const whole = draft.plan;
  const plan = startingPlan(whole);
  const { problems } = await applyInstall(
    { context: { ...context, actor, access: await accessFor(context, owner.id) }, catalog },
    install,
    {
      whole,
      // A company with months of records is past its Bots' first tasks.
      plan: demo ? { ...plan, bots: plan.bots.map((bot) => ({ ...bot, firstTask: null })) } : plan,
      log,
    },
    {
      stage: (stage, bot) => log(bot ? `Bot ${bot}` : stage),
      making: (bot, step) => log(`Bot ${bot}: ${step}`),
      problem: ({ part, message }) => log(`${part} did not arrive: ${message}`),
    },
  );
  if (problems.length > 0) throw new Error(`${problems.length} parts did not arrive.`);
  if (demo) await liveIn(demo);
  log("applied");
} finally {
  notifications.stop();
  await removeStandIn();
  await hub.close();
}

async function addStandIn() {
  const [added] = await db
    .insert(user)
    .values({
      id: STAND_IN,
      name: "Template",
      email: `${STAND_IN}@novogent.invalid`,
      superadmin: true,
    })
    .returning();
  if (!added) throw new Error("The stand-in for the owner was not added.");
  return added;
}

/**
 * Takes the stand-in away, also one a stopped run left: its Bots report to nobody, its cards act for
 * nobody and each Bot Chat is free for the first owner. The entries of its access go too, because
 * whoever is named there counts as a person who worked with the Bot.
 */
async function removeStandIn(): Promise<void> {
  const granted = "select id from audit_entry where subject = 'botAccess' and subject_id like ?";
  const access = `%:${STAND_IN}`;
  await db.$client.batch(
    [
      { sql: "delete from bot_conversation where user_id = ?", args: [STAND_IN] },
      { sql: `delete from audit_entry where part_of in (${granted})`, args: [access] },
      { sql: `delete from audit_entry where id in (${granted})`, args: [access] },
      { sql: "update work_authority set user_id = null where user_id = ?", args: [STAND_IN] },
      {
        sql: "update org_member set reports_to = null where reports_to = ?",
        args: [`person:${STAND_IN}`],
      },
      { sql: "delete from org_member where id = ?", args: [`person:${STAND_IN}`] },
      { sql: "delete from user where id = ?", args: [STAND_IN] },
    ],
    "write",
  );
}

/** Writes the template as the company's draft, adapted as the demo says, and names its main Bot. */
async function startPlan(from: Plan) {
  await startDraft(workspace, catalog, { template: id, language: LANGUAGE });
  const file = join(workspace, PLAN_FOLDER, "template.json");
  const manifest = companyManifestSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  // Nobody adapts a development company, so each example it keeps needs its reason from here.
  const kept = (await readDraft(workspace, catalog))?.changes.map(({ part }) => [
    part,
    "A development company keeps the template's example.",
  ]);
  const adapted = {
    ...manifest,
    company: demo?.company ?? `${from.title}, a development company`,
    bots: manifest.bots.map((bot) =>
      demo?.start.includes(bot.id) ? { ...bot, start: "now" } : bot,
    ),
    goals: manifest.goals.map((goal) => ({
      ...goal,
      projects: demo?.projects[goal.id] ?? goal.projects,
    })),
    reasons: { ...Object.fromEntries(kept ?? []), ...demo?.reasons },
  };
  writeFileSync(file, `${JSON.stringify(adapted, null, 2)}\n`);

  const role = catalog.role(PLAN_MAIN, LANGUAGE);
  const name = demo?.main ?? role?.manifest.names[0];
  const main =
    role && name ? planOfRole(catalog, role, { id: MAIN_PROFILE, name }, LANGUAGE) : null;
  const [bot] = main?.bots ?? [];
  if (!main || !bot) throw new Error("There is no ready-made main Bot.");
  const { id: botId } = (await api.setup.state()).main;
  await api.botAdmin.update({ ...botFields(main, bot), botId });
  await api.company.joinBot({ botId });
  return recordInstall(db, actor, { kind: "company", template: id, version: from.version });
}

/** What some months of work left behind: the numbers of the goals, the repositories and the board. */
async function liveIn({ repos, cards }: z.infer<typeof demoSchema>): Promise<void> {
  execFileSync(process.execPath, [RECORDS_COMMAND, "goals"], { cwd: workspace, stdio: "inherit" });
  for (const repo of repos) startRepository(join(workspace, repo));
  const applied = await currentPlan(db);
  if (!applied?.appliedAt) throw new Error("The demo needs an applied company plan.");
  const { here } = planBindings(await discoverBots(hub), applied.done);
  const board = await api.board.list();
  const titles = new Set(board.columns.flatMap((column) => column.cards.map((card) => card.title)));
  for (const card of cards) {
    if (titles.has(card.title)) continue;
    // A card starts on nobody in `todo`, takes its Bot there and only then moves, so a card meant
    // to wait never reaches Hermes's dispatcher as ready.
    const { title, body, role, state, reason } = card;
    const botId = role && here.get(role);
    if (role && !botId) throw new Error(`No active Bot for demo role ${role}.`);
    const made = await api.board.create({ title, body, botId: null, goalMode: false });
    if (botId) await api.board.assign({ id: made.id, botId });
    if (state !== "todo") await api.board.move({ id: made.id, to: state, reason });
    log(`card "${title}" made, ${state}`);
  }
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

/** Copies the demo's working folder in, dated; a file the company already has is kept. */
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
