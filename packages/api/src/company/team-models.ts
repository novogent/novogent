import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { modelChoice } from "@novogent/db/schema/team-settings";
import { eq } from "drizzle-orm";

import {
  modelPickSchema,
  type FollowedModel,
  type ModelPick,
  type SetModelResult,
  type SetTeamModelResult,
} from "../schemas/models";
import { companyMain } from "../schemas/bot-id";
import { pickOnHome } from "./bot-model";
import { companyDirectory, type CompanySource } from "./installations";
import { reportingLines, teamsOf } from "./organization";

// The model Bots work with when nobody chose one for them: the nearest team's that has one, else the
// workspace's, which is the main Bot's. Hermes keeps one model in each profile and knows no team, so
// the server writes a follower's profile whenever what it follows changes. A Bot whose profile holds
// another model than it was last given was changed by somebody, and nothing here changes it again.
//
// Only an owner decides for the other Bots. When somebody else who manages the main Bot changes its
// model, the workspace keeps the one it had, in a row of its own, until an owner chooses again.

/** The audit subject of a team's model; the record is the member who leads the team. */
export const TEAM_MODEL = "teamModel";

const teamRow = (team: string) => `team:${team}`;
const botRow = (botId: string) => `bot:${botId}`;
const WORKSPACE_ROW = "workspace";
const AT_ONCE = 4;

const same = (a: ModelPick, b: ModelPick) => a.service === b.service && a.model === b.model;

export const teamModelValues = (value: unknown): ModelPick | null =>
  modelPickSchema.nullable().catch(null).parse(value);

/** No Bot that would follow the team can use the model. */
export class ModelForNobody extends Error {
  override name = "ModelForNobody";
}

/** The main Bot's model is the workspace's own, so it follows nothing. */
export class MainFollowsNothing extends Error {
  override name = "MainFollowsNothing";
}

type Row = typeof modelChoice.$inferSelect;
type Reader = Pick<Database, "select">;

const rowsOf = async (db: Reader) =>
  new Map((await db.select().from(modelChoice)).map((row) => [row.id, row]));

const pickOf = (row: Row | undefined): ModelPick | null =>
  row ? { service: row.service, model: row.model } : null;

export const teamModel = async (db: Reader, team: string) =>
  pickOf((await rowsOf(db)).get(teamRow(team)));

/** Writes the model of a team, or takes it away, with its audit entry. */
export async function writeTeamModelIn(
  tx: Tx,
  actor: Actor,
  team: string,
  next: ModelPick | null,
  {
    undoes = null,
    partOf = null,
    now,
  }: { undoes?: string | null; partOf?: string | null; now?: number } = {},
): Promise<void> {
  const id = teamRow(team);
  const [row] = await tx.select().from(modelChoice).where(eq(modelChoice.id, id)).limit(1);
  const before = pickOf(row);
  if (before && next ? same(before, next) : before === next) return;
  const at = await entryMoment(tx, now);
  if (next)
    await tx
      .insert(modelChoice)
      .values({ id, ...next, updatedAt: at })
      .onConflictDoUpdate({ target: modelChoice.id, set: { ...next, updatedAt: at } });
  else await tx.delete(modelChoice).where(eq(modelChoice.id, id));
  await recordChange(tx, {
    actor,
    at,
    subject: TEAM_MODEL,
    subjectId: team,
    before,
    after: next,
    undoes,
    partOf,
  });
}

/** The Bots' own models in Hermes. */
export interface ModelHands {
  bots(): Promise<{ ids: string[]; main: string | null }>;
  /** The model the Bot's profile holds; null when it cannot be read. */
  current(botId: string): Promise<ModelPick | null>;
  /** Null when no service of the Bot offers the model or its computer does not answer. */
  give(botId: string, pick: ModelPick, confirmed: boolean): Promise<SetModelResult | null>;
}

interface Follower {
  id: string;
  current: ModelPick;
}

export class TeamModels {
  private tail: Promise<unknown> = Promise.resolve();
  /** The chart and the models as every follower last had them. */
  private settled: string | null = null;

  constructor(
    private readonly db: Database,
    private readonly hands: ModelHands,
    private readonly log?: (line: string) => void,
  ) {}

  private exclusive<T>(run: () => Promise<T>): Promise<T> {
    const work = this.tail.then(run);
    this.tail = work.catch(() => undefined);
    return work;
  }

  private keep(botId: string, pick: ModelPick, own: boolean) {
    const values = { ...pick, own, updatedAt: new Date() };
    return this.db
      .insert(modelChoice)
      .values({ id: botRow(botId), ...values })
      .onConflictDoUpdate({ target: modelChoice.id, set: values });
  }

  /** The nearest team with a model, and that model; the workspace's with no team. */
  private follows(
    rows: ReadonlyMap<string, Pick<Row, "service" | "model">>,
    lines: ReadonlyMap<string, string | null>,
    member: string,
    workspace: ModelPick,
    except?: string,
  ): { team: string | null; pick: ModelPick } {
    for (const team of teamsOf(lines, member)) {
      const row = team === except ? undefined : rows.get(teamRow(team));
      if (row) return { team, pick: { service: row.service, model: row.model } };
    }
    return { team: null, pick: workspace };
  }

  private async workspaceModel(main: string | null): Promise<ModelPick> {
    const pick =
      pickOf((await rowsOf(this.db)).get(WORKSPACE_ROW)) ??
      (main && (await this.hands.current(main)));
    if (!pick) throw new Error("The main Bot's model was not read");
    return pick;
  }

  /**
   * The Bots without a model of their own. One nobody recorded follows when it has the workspace's
   * model, which every new Bot starts with; what is found is recorded, so that a later change of
   * the workspace's model still tells them apart.
   */
  private async followers(workspace: ModelPick): Promise<Follower[]> {
    const { ids, main } = await this.hands.bots();
    const rows = await rowsOf(this.db);
    const found: Follower[] = [];
    const open = ids.filter((id) => id !== main && !rows.get(botRow(id))?.own);
    for (let at = 0; at < open.length; at += AT_ONCE)
      await Promise.all(
        open.slice(at, at + AT_ONCE).map(async (id) => {
          const current = await this.hands.current(id);
          if (!current) return;
          const follows = same(current, pickOf(rows.get(botRow(id))) ?? workspace);
          await this.keep(id, current, !follows);
          if (follows) found.push({ id, current });
        }),
      );
    return found;
  }

  /** Gives each follower what it follows; the Bots that could not take it keep theirs. */
  private async give(followers: Follower[], workspace: ModelPick): Promise<string[]> {
    const [rows, lines] = [await rowsOf(this.db), await reportingLines(this.db)];
    const kept: string[] = [];
    for (const { id, current } of followers) {
      const { pick } = this.follows(rows, lines, botRow(id), workspace);
      if (same(pick, current)) continue;
      // Whoever chose the team's or the workspace's model agreed to what Hermes warns of.
      const given = await this.hands.give(id, pick, true).catch(() => null);
      if (given?.outcome === "saved") await this.keep(id, pick, false);
      else kept.push(id);
    }
    return kept;
  }

  /**
   * Sets a team's model, or takes it away with null. What Hermes warns of the model comes back
   * before anything changed, unless `confirmed`. `kept` are the Bots that could not take it.
   */
  setTeam(
    actor: Actor,
    team: string,
    next: ModelPick | null,
    confirmed: boolean,
  ): Promise<SetTeamModelResult> {
    return this.exclusive(async () => {
      const workspace = await this.workspaceModel((await this.hands.bots()).main);
      const followers = await this.followers(workspace);
      const [rows, lines] = [await rowsOf(this.db), await reportingLines(this.db)];
      const planned = new Map<string, Pick<Row, "service" | "model">>(rows);
      if (next) planned.set(teamRow(team), next);
      else planned.delete(teamRow(team));
      const kept: string[] = [];
      // The Bots leave what they last settled on, so an undo back to it still has work to do.
      this.settled = null;
      let moved = 0;
      for (const { id, current } of followers) {
        const { pick } = this.follows(planned, lines, botRow(id), workspace);
        if (same(pick, current)) continue;
        const given = await this.hands.give(id, pick, confirmed || !next).catch(() => null);
        if (given?.outcome === "confirm" && moved === 0)
          return { outcome: "confirm", warnings: given.warnings, kept: [] };
        if (given?.outcome === "saved") {
          await this.keep(id, pick, false);
          moved++;
        } else kept.push(id);
      }
      if (next && moved === 0 && kept.length > 0) throw new ModelForNobody(team);
      await this.db.transaction((tx) => writeTeamModelIn(tx, actor, team, next), {
        behavior: "immediate",
      });
      return { outcome: "saved", warnings: [], kept };
    });
  }

  /** Brings every follower to what it follows after the chart or a team's model changed. */
  settle(): Promise<void> {
    return this.exclusive(async () => {
      const rows = await rowsOf(this.db);
      if (rows.size === 0) return;
      const teams = [...rows.values()].filter(({ id }) => id.startsWith("team:"));
      const lines = await reportingLines(this.db);
      const seen = JSON.stringify([
        teams.map(({ id, service, model }) => [id, service, model]).sort(),
        [...lines].sort(([a], [b]) => a.localeCompare(b)),
      ]);
      if (seen === this.settled) return;
      const workspace = await this.workspaceModel((await this.hands.bots()).main);
      const kept = await this.give(await this.followers(workspace), workspace);
      this.settled = kept.length === 0 ? seen : null;
    }).catch((error: unknown) => this.log?.(`models: teams were not settled (${String(error)})`));
  }

  /**
   * Changes the workspace's model with `change`, then gives it to the Bots that follow it. They
   * take it after the answer, since each is a write to Hermes of its own.
   */
  async changeWorkspace(change: () => Promise<SetModelResult>): Promise<SetModelResult> {
    const { main } = await this.hands.bots();
    const before = await this.workspaceModel(main).catch(() => null);
    const result = await change();
    if (result.outcome === "saved")
      await this.db.delete(modelChoice).where(eq(modelChoice.id, WORKSPACE_ROW));
    if (result.outcome === "saved" && before)
      void this.exclusive(async () => {
        const followers = await this.followers(before);
        await this.give(followers, await this.workspaceModel(main));
      }).catch((error: unknown) =>
        this.log?.(`models: followers were not changed (${String(error)})`),
      );
    return result;
  }

  /**
   * Gives a Bot a model of its own, which its team no longer changes. The main Bot's becomes the
   * workspace's when an owner chooses it.
   */
  async choose(
    botId: string,
    pick: ModelPick,
    owner: boolean,
    change: () => Promise<SetModelResult>,
  ): Promise<SetModelResult> {
    const { main } = await this.hands.bots();
    if (botId === main && owner) return this.changeWorkspace(change);
    return this.exclusive(async () => {
      const workspace = botId === main ? await this.workspaceModel(main).catch(() => null) : null;
      const result = await change();
      if (result.outcome !== "saved") return result;
      if (botId !== main) await this.keep(botId, pick, true);
      else if (workspace)
        await this.db
          .insert(modelChoice)
          .values({ id: WORKSPACE_ROW, ...workspace, updatedAt: new Date() })
          .onConflictDoNothing();
      return result;
    });
  }

  /** Has a Bot follow its team, or the workspace, again. */
  follow(botId: string, confirmed: boolean): Promise<SetModelResult> {
    return this.exclusive(async () => {
      const { main } = await this.hands.bots();
      if (botId === main) throw new MainFollowsNothing(botId);
      const [workspace, rows, lines, current] = await Promise.all([
        this.workspaceModel(main),
        rowsOf(this.db),
        reportingLines(this.db),
        this.hands.current(botId),
      ]);
      const { pick } = this.follows(rows, lines, botRow(botId), workspace);
      if (!current || !same(current, pick)) {
        const given = await this.hands.give(botId, pick, confirmed);
        if (!given) throw new ModelForNobody(botId);
        if (given.outcome === "confirm") return given;
      }
      await this.keep(botId, pick, false);
      return { outcome: "saved", warnings: [] };
    });
  }

  /** What a team would use without a model of its own, or what a Bot follows and whether it does. */
  async read(member: { team: string } | { botId: string }): Promise<FollowedModel> {
    const { main } = await this.hands.bots();
    const [workspace, rows, lines] = await Promise.all([
      this.workspaceModel(main),
      rowsOf(this.db),
      reportingLines(this.db),
    ]);
    if ("team" in member) {
      const { team, pick } = this.follows(rows, lines, member.team, workspace, member.team);
      return { own: pickOf(rows.get(teamRow(member.team))), team, pick };
    }
    const { botId } = member;
    const current = await this.hands.current(botId);
    if (botId === main) return { own: current, team: null, pick: null };
    const { team, pick } = this.follows(rows, lines, botRow(botId), workspace);
    const row = rows.get(botRow(botId));
    const follows = !row?.own && (!current || same(current, pickOf(row) ?? workspace));
    return { own: follows ? null : current, team, pick };
  }
}

function modelHands(context: CompanySource): ModelHands {
  return {
    bots: async () => {
      const { bots } = await companyDirectory(context);
      return { ids: bots.map(({ id }) => id), main: companyMain(bots)?.id ?? null };
    },
    current: async (botId) => {
      const result = await pickOnHome(context, botId, { op: "options", refresh: false }).catch(
        () => null,
      );
      return result?.op === "options" ? result.options.current : null;
    },
    give: async (botId, pick, confirmed) => {
      const result = await pickOnHome(context, botId, { op: "set", ...pick, confirmed });
      return result.op === "set" ? { outcome: result.outcome, warnings: result.warnings } : null;
    },
  };
}

const desks = new WeakMap<Database, TeamModels>();

/** The company's one keeper of who follows which model, made on first use. */
export function teamModels(source: CompanySource, log?: (line: string) => void): TeamModels {
  let desk = desks.get(source.db);
  if (!desk) {
    const { db, hermes, installations } = source;
    desk = new TeamModels(db, modelHands({ db, hermes, installations }), log);
    desks.set(db, desk);
  }
  return desk;
}
