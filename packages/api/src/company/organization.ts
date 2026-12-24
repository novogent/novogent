import type { Database } from "@novogent/db";
import { openAccount } from "@novogent/auth/people";
import { user } from "@novogent/db/schema/auth";
import { orgMember } from "@novogent/db/schema/organization";
import { BotConnection } from "@novogent/hermes";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

import { companyDirectory, type CompanySource } from "./installations";
import { activeBinding, BindingError } from "./bindings";
import { companyMain } from "../schemas/bot-id";
import { BOT_NAME_MAX, BOT_ROLE_MAX } from "../schemas/bots";
import { isPicture } from "../schemas/picture";
import {
  MEMBER_KEEPS_MAX,
  type MemberValues,
  type Organization,
  type OrgMember,
  type SetMemberInput,
} from "../schemas/organization";
import { CompanyDesk } from "./desk";
import { writePromptFile } from "./files";
import { quoted } from "./turn";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";

// The organization (ADR-024): every person and every Bot in one chart, with titles and reporting
// lines, and the directory of what each Bot keeps. A person's name stays in their account and a
// Bot's name and title in its Hermes profile; a member's row keeps only a person's title, whom the
// member reports to and what a Bot keeps.

/** The member a change names is not a person with an account or a Bot Hermes lists. */
export class MemberNotFound extends Error {
  override name = "MemberNotFound";
}

/** The reporting line would make a member report to itself, directly or through others. */
export class ReportingCycle extends Error {
  override name = "ReportingCycle";
}

/** A Bot's title is its profile description, edited on the Bot's own page. */
export class BotTitle extends Error {
  override name = "BotTitle";
}

/** Only a Bot has a directory entry; a person's place in the chart is their title. */
export class KeepsForBots extends Error {
  override name = "KeepsForBots";
}

/** `update_directory`: the calling Bot's own entry; an empty text clears it. */
export const directoryArgs = z.object({
  keeps: z.string().trim().max(MEMBER_KEEPS_MAX),
});
export type DirectoryArgs = z.infer<typeof directoryArgs>;

/** The directory section within the plugin's limit for it (`DIRECTORY_MAX_CHARS` in company.py). */
export const DIRECTORY_MAX_CHARS = 2000;

const DIRECTORY_HEAD = [
  "## Who keeps what",
  "What each Bot keeps for the company. Before you look for one of these or start it again, ask the Bot that keeps it: with ask_teammate and its company ID across machines or in a topic. Use message_agent for a teammate on your machine in Bot Chat. When what you keep changes, update your own entry with update_directory.",
  "",
].join("\n");

const clip = (text: string, max: number) =>
  text.length <= max ? text : `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;

// Another machine names its own Bots and people name themselves, while a Bot reads these texts as the
// company's facts: a name with a line break would write headings and rules of its own there.
const oneLine = (text: string) => text.replace(/[\s\p{Cc}]+/gu, " ").trim();
const PERSON_NAME_SHOWN = 80;
const TITLE_SHOWN = 80;

/**
 * The name of a person, a Bot or a field in a text Bots read: in quotes, on one line and held short,
 * so a name somebody chose reads as a name and never as the server's own words.
 */
export const shownName = (name: string, max = PERSON_NAME_SHOWN): string =>
  quoted(clip(BotConnection.words.name(name), max));

/** How a member stands in a text Bots read: name, address and title on one line, each held short. */
function label({ kind, id, name }: { kind: OrgMember["kind"]; id: string; name: string }): string {
  return kind === "bot" ? `${shownName(name, BOT_NAME_MAX)} (@${id})` : shownName(name);
}
const titled = (title: string | null) => clip(oneLine(title ?? ""), TITLE_SHOWN);

/**
 * The directory every Bot's sessions read: each Bot with an entry, one line each, by name. Long
 * entries are clipped evenly to fit `DIRECTORY_MAX_CHARS`; when even names alone do not fit, the
 * last ones give way to a count. Empty while no Bot keeps anything.
 */
export function renderDirectory(
  bots: readonly { id: string; name: string; title: string | null; keeps: string }[],
): string {
  if (bots.length === 0) return "";
  const sorted = [...bots].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const line = (bot: (typeof sorted)[number], room: number) => {
    const title = titled(bot.title);
    const who = `- ${label({ kind: "bot", ...bot })}${title ? `, ${title}` : ""}`;
    const kept = bot.keeps
      .split("\n")
      .map((part) => oneLine(part).replace(/^[-*]\s*/, ""))
      .filter(Boolean)
      .join("; ");
    return room <= 0 ? who : `${who}. Keeps: ${clip(kept, room)}`;
  };
  for (const room of [MEMBER_KEEPS_MAX, 300, 160, 80, 40, 0]) {
    const text = DIRECTORY_HEAD + sorted.map((bot) => line(bot, room)).join("\n");
    if (text.length <= DIRECTORY_MAX_CHARS) return text;
  }
  const kept: string[] = [];
  for (const [index, bot] of sorted.entries()) {
    const rest = `\n(${sorted.length - index} more Bots keep things too.)`;
    const next = [...kept, line(bot, 0)];
    if ((DIRECTORY_HEAD + next.join("\n") + rest).length > DIRECTORY_MAX_CHARS)
      return DIRECTORY_HEAD + kept.join("\n") + rest;
    kept.push(line(bot, 0));
  }
  return DIRECTORY_HEAD + kept.join("\n");
}

/** Hermes's limit for a Bot's place section (`novogent.role` in the plugin). */
export const ROLE_MAX_CHARS = 1000;
const ROLE_REPORTS_SHOWN = 12;

const someone = ({ kind, ref, name, title }: OrgMember) => {
  const role = titled(title);
  return `${label({ kind, id: ref, name })}, a ${kind === "bot" ? "Bot" : "person"}${role ? `: ${role}` : ""}`;
};

const MAIN_BOT_TEXT =
  "You are the company's main Bot: people bring you the work nobody keeps yet. Hand each part to the Bot or team lead that keeps it (Who keeps what) with assign_work, do yourself what nobody keeps, and tell the person who does what.";

/**
 * The Bot's current role and reporting lines. Its personal instructions can omit the role
 * or still describe an earlier job.
 */
export function renderRoles(
  members: readonly OrgMember[],
  main: string | null,
): Record<string, string> {
  const byKey = new Map(members.map((member) => [member.key, member]));
  const sections: Record<string, string> = {};
  for (const bot of members) {
    if (bot.kind !== "bot") continue;
    const isMain = bot.ref === main;
    const lead = bot.reportsTo ? byKey.get(bot.reportsTo) : undefined;
    const reports = members
      .filter((member) => member.reportsTo === bot.key)
      .sort((a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key));
    if (!bot.title && !isMain && !lead && reports.length === 0) continue;
    const shown = reports.slice(0, ROLE_REPORTS_SHOWN).map(someone);
    if (reports.length > shown.length) shown.push(`${reports.length - shown.length} more`);
    const text = [
      "## Your place in the company",
      ...(bot.title
        ? [`Your assigned role is ${JSON.stringify(clip(bot.title, BOT_ROLE_MAX))}.`]
        : []),
      ...(isMain ? [MAIN_BOT_TEXT] : []),
      lead ? `You report to ${someone(lead)}.` : "You report to nobody in the organization chart.",
      ...(shown.length > 0 ? [`Reporting to you: ${shown.join("; ")}.`] : []),
      ...(reports.some((member) => member.kind === "bot")
        ? [
            "You lead their team: people bring the team's work to you, and you hand it to the Bots who report to you with assign_work.",
          ]
        : []),
    ].join("\n");
    sections[bot.ref] = clip(text, ROLE_MAX_CHARS);
  }
  return sections;
}

/** Whom each member reports to, as the chart stands; a member without a row reports to nobody. */
export async function reportingLines(
  db: Pick<Database, "select">,
): Promise<Map<string, string | null>> {
  const rows = await db
    .select({ id: orgMember.id, reportsTo: orgMember.reportsTo })
    .from(orgMember);
  return new Map(rows.map((row) => [row.id, row.reportsTo]));
}

/**
 * The members above `key` in the chart, nearest first. Writes refuse a loop, so the guard against
 * one only keeps a damaged row from walking forever.
 */
export function leadsOf(lines: ReadonlyMap<string, string | null>, key: string): string[] {
  const leads: string[] = [];
  for (let above = lines.get(key) ?? null; above; above = lines.get(above) ?? null) {
    if (above === key || leads.includes(above)) break;
    leads.push(above);
  }
  return leads;
}

type Lines = ReadonlyMap<string, string | null>;

/**
 * Whether a line to `to` still stands: a line to someone who left reads as no line, but while the
 * Bots could not be read (`bots` null) a line to a Bot stays.
 */
export const lineStands = (
  to: string,
  people: ReadonlySet<string>,
  bots: ReadonlySet<string> | null,
): boolean => (to.startsWith("bot:") ? bots === null || bots.has(to) : people.has(to));

/** The lines with every line to someone who left read as no line, as the chart shows them. */
export function standingLines(
  lines: Lines,
  people: ReadonlySet<string>,
  bots: ReadonlySet<string> | null,
): Map<string, string | null> {
  return new Map(
    [...lines].map(([key, to]) => [key, to && lineStands(to, people, bots) ? to : null]),
  );
}

/**
 * Every member who leads a team (ADR-024): someone at least one Bot reports to, directly or
 * through others. A team is its lead and every Bot under the lead at any depth.
 */
export function teamLeads(lines: Lines): Set<string> {
  const leads = new Set<string>();
  for (const key of lines.keys())
    if (key.startsWith("bot:")) for (const lead of leadsOf(lines, key)) leads.add(lead);
  return leads;
}

/** The teams `key` belongs to, nearest first: the one it leads, then each team above it. */
export function teamsOf(lines: Lines, key: string, leads = teamLeads(lines)): string[] {
  const above = leadsOf(lines, key).filter((lead) => leads.has(lead));
  return leads.has(key) ? [key, ...above] : above;
}

/** The teams under `key`, nearest first: every lead below it whose team is not its own. */
export function teamsUnder(lines: Lines, key: string, leads = teamLeads(lines)): string[] {
  const depth = new Map<string, number>();
  for (const lead of leads) {
    const at = leadsOf(lines, lead).indexOf(key);
    if (lead !== key && at >= 0) depth.set(lead, at);
  }
  return [...depth].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map(([lead]) => lead);
}

/** The parts of a member key: a person's user id or a Bot's company ID. */
export function parseMember(key: string): { kind: "person" | "bot"; ref: string } {
  const colon = key.indexOf(":");
  const kind = key.slice(0, colon);
  if (kind !== "person" && kind !== "bot") throw new MemberNotFound(key);
  return { kind, ref: key.slice(colon + 1) };
}

const valuesOf = (row: typeof orgMember.$inferSelect | undefined): MemberValues => ({
  title: row?.title ?? null,
  reportsTo: row?.reportsTo ?? null,
  keeps: row?.keeps ?? null,
});

/**
 * Writes a member's place and its audit entry inside the caller's transaction. A line that would
 * close a loop is refused, here too, since an undo can bring back a line that loops now.
 */
export async function writeMemberIn(
  tx: Tx,
  actor: Actor,
  key: string,
  next: MemberValues,
  {
    undoes = null,
    now = Date.now(),
    partOf = null,
  }: { undoes?: string | null; now?: number; partOf?: string | null } = {},
): Promise<string | null> {
  for (const member of [key, next.reportsTo]) {
    if (!member?.startsWith("bot:")) continue;
    try {
      await activeBinding(tx, parseMember(member).ref);
    } catch (error) {
      if (error instanceof BindingError) throw new MemberNotFound(member);
      throw error;
    }
  }
  const rows = await tx.select().from(orgMember);
  const lines = new Map(rows.map((row) => [row.id, row.reportsTo]));
  const before = rows.some((row) => row.id === key)
    ? valuesOf(rows.find((row) => row.id === key))
    : null;
  if (JSON.stringify(before ?? valuesOf(undefined)) === JSON.stringify(next)) return null;
  for (let above = next.reportsTo, steps = 0; above; above = lines.get(above) ?? null, steps++) {
    if (above === key || steps > rows.length) throw new ReportingCycle(key);
  }
  const at = await entryMoment(tx, now);
  await tx
    .insert(orgMember)
    .values({ id: key, ...next, updatedAt: at })
    .onConflictDoUpdate({ target: orgMember.id, set: { ...next, updatedAt: at } });
  return recordChange(tx, {
    actor,
    at,
    subject: "member",
    subjectId: key,
    before,
    after: next,
    undoes,
    partOf,
  });
}

/**
 * The organization chart while the server runs; open screens hear of every change, and every
 * Bot's next turn reads the directory as it stands.
 */
/** The prompt files the organization writes: the directory and each Bot's place. */
export type OrganizationFile = "directory.md" | "roles.json";

export class OrganizationDesk extends CompanyDesk {
  private readonly installations: CompanySource["installations"];
  private readonly publish: (files: Partial<Record<OrganizationFile, string>>) => Promise<void>;
  private readonly log: (line: string) => void;
  private publishing: Promise<void> = Promise.resolve();
  private readonly published = new Map<OrganizationFile, string>();

  constructor(
    private readonly db: Database,
    private readonly hermes: CompanySource["hermes"],
    options: {
      installations?: CompanySource["installations"];
      now?: () => number;
      publish?: (files: Partial<Record<OrganizationFile, string>>) => Promise<void>;
      log?: (line: string) => void;
    } = {},
  ) {
    super(options.now);
    this.installations = options.installations;
    this.log = options.log ?? (() => undefined);
    this.publish =
      options.publish ??
      (async (files) => {
        const hub = await this.hermes();
        for (const [name, content] of Object.entries(files))
          await writePromptFile(hub, name as OrganizationFile, content);
      });
  }

  private bots(candidate?: CompanySource["candidate"]) {
    return companyDirectory({
      candidate,
      db: this.db,
      hermes: this.hermes,
      installations: this.installations,
    });
  }

  /** Every person and Bot with their place; `canEdit` is the viewer's. */
  async chart(canEdit: boolean): Promise<Organization> {
    return (await this.read(canEdit)).chart;
  }

  /** Only publish instructions when every home is represented. */
  private async read(
    canEdit: boolean,
    candidate?: CompanySource["candidate"],
  ): Promise<{ chart: Organization; main: string | null; complete: boolean }> {
    const people = await this.db
      .select({ id: user.id, name: user.name, superadmin: user.superadmin, image: user.image })
      .from(user)
      .where(openAccount)
      .orderBy(asc(user.createdAt));
    const rows = new Map((await this.db.select().from(orgMember)).map((row) => [row.id, row]));
    const { bots, current, complete } = await this.bots(candidate);
    const members: OrgMember[] = [
      ...people.map((person) => {
        const key = `person:${person.id}`;
        return {
          key,
          kind: "person" as const,
          ref: person.id,
          name: person.name,
          title: rows.get(key)?.title ?? null,
          reportsTo: rows.get(key)?.reportsTo ?? null,
          keeps: null,
          superadmin: person.superadmin === true,
          // Only settings.setPicture writes it, checked; a value that is no picture reads as none.
          picture: person.image !== null && isPicture(person.image) ? person.image : null,
        };
      }),
      ...bots.map((bot) => {
        const key = `bot:${bot.id}`;
        return {
          key,
          kind: "bot" as const,
          ref: bot.id,
          name: bot.name,
          title: bot.description || null,
          reportsTo: rows.get(key)?.reportsTo ?? null,
          keeps: rows.get(key)?.keeps ?? null,
          superadmin: false,
          picture: null,
        };
      }),
    ];
    const personKeys = new Set(members.flatMap((m) => (m.kind === "person" ? [m.key] : [])));
    const botKeys = complete ? new Set(bots.map((bot) => `bot:${bot.id}`)) : null;
    for (const member of members) {
      const to = member.reportsTo;
      if (to && !lineStands(to, personKeys, botKeys)) member.reportsTo = null;
    }
    const lines = new Map(members.map((member) => [member.key, member.reportsTo]));
    return {
      chart: { members, teams: [...teamLeads(lines)].sort(), botsRead: current, canEdit },
      main: companyMain(bots)?.id ?? null,
      complete,
    };
  }

  /** Whether `key` is a person with an account or a Bot Hermes lists now. */
  async exists(key: string): Promise<boolean> {
    const { kind, ref } = parseMember(key);
    if (kind === "person") {
      const [person] = await this.db
        .select({ id: user.id })
        .from(user)
        .where(and(eq(user.id, ref), openAccount))
        .limit(1);
      return person !== undefined;
    }
    const { bots } = await this.bots();
    return bots.some((bot) => bot.id === ref);
  }

  /** Sets whom a member reports to and, for a person, their title, for a Bot what it keeps. */
  async set(actor: Actor, input: SetMemberInput): Promise<void> {
    const { kind } = parseMember(input.key);
    if (kind === "bot" && input.title !== undefined && input.title !== null)
      throw new BotTitle(input.key);
    if (kind === "person" && input.keeps !== undefined && input.keeps !== null)
      throw new KeepsForBots(input.key);
    if (!(await this.exists(input.key))) throw new MemberNotFound(input.key);
    if (input.reportsTo !== null) {
      if (input.reportsTo === input.key) throw new ReportingCycle(input.key);
      if (!(await this.exists(input.reportsTo))) throw new MemberNotFound(input.reportsTo);
    }
    await this.db.transaction(
      async (tx) => {
        const [row] = await tx.select().from(orgMember).where(eq(orgMember.id, input.key)).limit(1);
        const title =
          kind === "bot" ? null : input.title === undefined ? (row?.title ?? null) : input.title;
        const keeps =
          kind === "person" ? null : input.keeps === undefined ? (row?.keeps ?? null) : input.keeps;
        await writeMemberIn(
          tx,
          actor,
          input.key,
          { title, reportsTo: input.reportsTo, keeps },
          { now: this.now() },
        );
      },
      { behavior: "immediate" },
    );
    this.changed();
    // A line or a person's title reads in a Bot's place; an unchanged file writes nothing.
    this.republish();
  }

  /** `update_directory`: what the calling Bot keeps, in its own words; the Bot is the actor. */
  async keep(botId: string, args: DirectoryArgs): Promise<Record<string, unknown>> {
    const key = `bot:${botId}`;
    const keeps = args.keeps === "" ? null : args.keeps;
    const written = await this.db.transaction(
      async (tx) => {
        const [row] = await tx.select().from(orgMember).where(eq(orgMember.id, key)).limit(1);
        return writeMemberIn(
          tx,
          { kind: "bot", id: botId },
          key,
          { ...valuesOf(row), title: null, keeps },
          { now: this.now() },
        );
      },
      { behavior: "immediate" },
    );
    if (written) {
      this.changed();
      this.republish();
    }
    return {
      saved: true,
      keeps,
      message: keeps
        ? "Saved. Every Bot sees what you keep from its next turn on, so they ask you about it."
        : "Cleared. Your teammates no longer see an entry for you.",
    };
  }

  /**
   * The directory every Bot reads and each Bot's place, from a single complete chart.
   */
  async sections(candidate?: CompanySource["candidate"]) {
    const { chart, main, complete } = await this.read(false, candidate);
    if (!complete) return null;
    const kept = chart.members.flatMap((member) =>
      member.kind === "bot" && member.keeps
        ? [{ id: member.ref, name: member.name, title: member.title, keeps: member.keeps }]
        : [],
    );
    return { directory: renderDirectory(kept), roles: renderRoles(chart.members, main) };
  }

  async promptFiles(): Promise<Record<OrganizationFile, string | null>> {
    const sections = await this.sections();
    return {
      "directory.md": sections?.directory ?? null,
      "roles.json": sections ? JSON.stringify(sections.roles, null, 2) : null,
    };
  }

  /**
   * Writes the directory and the places again and asks running Bot Chats to rebuild, after the
   * writes before it; an unchanged file writes nothing, and a failure is logged, not thrown.
   */
  private republish(): void {
    this.publishing = this.publishing
      .then(async () => {
        const next = await this.promptFiles();
        const changed: Partial<Record<OrganizationFile, string>> = {};
        for (const [name, content] of Object.entries(next) as [OrganizationFile, string | null][])
          if (content !== null && content !== this.published.get(name)) changed[name] = content;
        if (Object.keys(changed).length === 0) return;
        await this.publish(changed);
        for (const [name, content] of Object.entries(changed) as [OrganizationFile, string][])
          this.published.set(name, content);
      })
      .catch((error: unknown) => {
        this.log(`company: the organization's prompt files were not written (${String(error)})`);
      });
  }

  /** Resolves once the prompt file writes started so far are done. */
  settled(): Promise<void> {
    return this.publishing;
  }

  /**
   * Roster edits, handovers and undos change the chart outside this desk. Notify subscribers
   * so companion homes receive the same changes as the local prompt files.
   */
  changedElsewhere(): void {
    this.changed();
    this.republish();
  }
}

const desks = new WeakMap<Database, OrganizationDesk>();

/** The organization desk of the installation that owns `db`, made on first use. */
export function organizationDesk(
  { db, hermes, installations }: CompanySource,
  options: { log?: (line: string) => void } = {},
): OrganizationDesk {
  let desk = desks.get(db);
  if (!desk) {
    desk = new OrganizationDesk(db, hermes, { ...options, installations });
    desks.set(db, desk);
  }
  return desk;
}
