import { maintenanceInfo, requireIndependent } from "../company/maintenance";
import { selectedHome } from "../company/installations";
import { runWakeAction } from "../company/ability-dispatch";
import { companyZone, serverZone } from "../company/clock";
import { clockSchema } from "../schemas/company";
import { isZone } from "../schemas/time-zone";
import { arch, platform, release } from "node:os";

import type { Database } from "@novogent/db";
import { userAppearance } from "@novogent/db/schema/appearance";
import { user } from "@novogent/db/schema/auth";
import { whatsNewSeen } from "@novogent/db/schema/whats-new";
import { hermesStatus } from "@novogent/hermes";
import { languages } from "@novogent/i18n/languages";
import { serverLog } from "@novogent/installer/server-log";
import { eventIterator, ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import {
  botLog,
  fixProblem,
  leaveCodex,
  securityAudit,
  serverStatus,
  settingsProblems,
} from "../company/health";
import { diagnosticLines } from "../company/health-actions";
import { followRepair, hermesReach } from "../hermes-repair";
import { cancelUpdate, followUpdate, stopWorkForUpdate, updateInfo } from "../hermes-update";
import {
  personProcedure,
  protectedProcedure,
  signedInOwnerProcedure,
  signedInProcedure,
  superadminProcedure,
} from "../index";
import { keepAwakeDesk, keepAwakeState, writeKeepAwake } from "../keep-awake";
import { changeMenu, readMenu } from "../menu";
import { changeMenuSchema, menuSchema, undoMenuSchema } from "../schemas/menu";
import {
  appearancePatchSchema,
  appearanceSchema,
  DEFAULT_APPEARANCE,
  type Appearance,
} from "../schemas/appearance";
import { botIdSchema } from "../schemas/bots";
import {
  configIssuesSchema,
  fixProblemInputSchema,
  fixProblemResultSchema,
  healthInputSchema,
  keepAwakeModeSchema,
  keepAwakeSchema,
  securityAuditSchema,
  serverLogInputSchema,
  serverLogSchema,
} from "../schemas/health";
import { machineAction, machineSchema, pairingGrant, pairingRequest } from "../schemas/enrollment";
import { pictureSchema } from "../schemas/picture";
import {
  aboutSchema,
  hermesReachSchema,
  hermesRepairEventSchema,
  hermesUpdateEventSchema,
  hermesUpdateSchema,
  markWhatsNewInputSchema,
  serverStatusSchema,
  whatsNewSchema,
  type WhatsNew,
} from "../schemas/settings";
import { NOVOGENT_VERSION } from "../version";

async function whatsNew(db: Database, userId: string): Promise<WhatsNew> {
  const [row] = await db
    .select({ version: whatsNewSeen.version })
    .from(whatsNewSeen)
    .where(eq(whatsNewSeen.userId, userId));
  return { current: NOVOGENT_VERSION, seen: row?.version ?? null };
}

/** A stored value the schema still takes, else the default: a removed choice reads as none made. */
function kept<K extends keyof Appearance>(key: K, value: unknown): Appearance[K] {
  const parsed = appearanceSchema.shape[key].safeParse(value);
  return parsed.success ? (parsed.data as Appearance[K]) : DEFAULT_APPEARANCE[key];
}

async function appearance(db: Database, userId: string): Promise<Appearance> {
  const [row] = await db.select().from(userAppearance).where(eq(userAppearance.userId, userId));
  if (!row) return DEFAULT_APPEARANCE;
  return {
    theme: kept("theme", row.theme),
    textSize: kept("textSize", row.textSize),
    language: kept("language", row.language),
    speechLanguage: kept("speechLanguage", row.speechLanguage),
    timeZone: kept("timeZone", row.timeZone),
    deviceTimeZone: kept("deviceTimeZone", row.deviceTimeZone),
    listWidth: kept("listWidth", row.listWidth),
    listFolded: row.listFolded,
    railFolded: row.railFolded,
    columnsHidden: row.columnsHidden,
    chatWidth: kept("chatWidth", row.chatWidth),
    stepsOpen: row.stepsOpen,
    lookout: row.lookout,
    suggestNext: row.suggestNext,
    panelWidth: kept("panelWidth", row.panelWidth),
    sectionOrder: kept("sectionOrder", row.sectionOrder ?? []),
    foldedSections: kept("foldedSections", row.foldedSections ?? []),
    pinnedChats: kept("pinnedChats", row.pinnedChats ?? []),
  };
}

const machineOwner = signedInProcedure.use(async ({ context, next }) => {
  if (context.bot || context.session.user.superadmin !== true) throw new ORPCError("FORBIDDEN");
  if (!context.installations) throw new ORPCError("SERVICE_UNAVAILABLE");
  return next({ context: { enrollment: context.installations.enrollment } });
});

export const settingsRouter = {
  machines: machineOwner
    .output(z.array(machineSchema))
    .handler(({ context }) => context.enrollment.list(context.session)),

  pairMachine: machineOwner
    .input(pairingRequest)
    .output(pairingGrant)
    .handler(({ context, input }) => context.enrollment.issue(context.session, input)),

  manageMachine: machineOwner
    .input(machineAction)
    .output(z.strictObject({ ok: z.boolean() }))
    .handler(({ context, input }) => context.enrollment.manage(context.session, input)),

  /** How Hermes is doing on the selected machine. */
  server: protectedProcedure
    .input(healthInputSchema)
    .output(serverStatusSchema)
    .handler(({ context, input, signal }) => serverStatus(context, input?.home, signal)),

  /** Whether this server reaches its Hermes now, and Hermes's own words when it does not. */
  hermesReach: superadminProcedure
    .output(hermesReachSchema)
    .handler(({ context }) => maintenanceInfo(context, hermesReach(context))),

  /**
   * Repairs the server's connection to Hermes as `novogent repair` does, step by step; a repair
   * already running is followed instead. The owner asking for it is the answer to its questions.
   */
  repairHermes: superadminProcedure
    .input(z.object({ language: z.enum(languages) }))
    .output(eventIterator(hermesRepairEventSchema))
    .handler(async function* ({ context, input, signal }) {
      if (!(await hermesReach(context)).repairing) await requireIndependent(context);
      yield* followRepair(context.installation, input.language, signal);
    }),

  /** Whether a newer Hermes exists, who updates it and whether an update runs now. */
  hermesUpdate: superadminProcedure
    .output(hermesUpdateSchema)
    .handler(({ context }) => maintenanceInfo(context, updateInfo(context))),

  /**
   * Hermes's own update, step by step, ending with Novogent restarted on the new Hermes. With
   * `start` it starts one when none runs; without, it only follows the one running. A Hermes this
   * Novogent was not tested with is refused unless `untested` accepts it.
   */
  updateHermes: superadminProcedure
    .input(
      z.object({
        language: z.enum(languages),
        start: z.boolean(),
        untested: z
          .boolean()
          .optional()
          .describe(
            "Install a Hermes this Novogent was not tested with; only after an owner heard that and asked for it.",
          ),
      }),
    )
    .output(eventIterator(hermesUpdateEventSchema))
    .handler(async function* ({ context, input, signal }) {
      if (input.start) await requireIndependent(context);
      yield* followUpdate(context, input, signal);
    }),

  /** Stops the Bots' work the update waits for, so it goes ahead now. */
  stopWorkForHermesUpdate: superadminProcedure
    .output(z.object({ ok: z.boolean() }))
    .handler(async ({ context }) => ({ ok: await stopWorkForUpdate(context) })),

  /** Cancels the update while it has changed nothing yet. */
  cancelHermesUpdate: superadminProcedure
    .output(z.object({ ok: z.boolean() }))
    .handler(async ({ context }) => ({ ok: await cancelUpdate(context) })),

  /** Whether the server keeps its computer awake: off, while Bots work or always, and now. */
  keepAwake: superadminProcedure
    .input(healthInputSchema)
    .output(keepAwakeSchema)
    .handler(async ({ context, input, signal }) => {
      if (!input || input.home === "primary") return keepAwakeState(context.db, context.hermes);
      const target = await selectedHome(context, input.home);
      if (target.kind !== "remote") throw new ORPCError("SERVICE_UNAVAILABLE");
      return (await runWakeAction(context, target.bot.botId, { op: "get" }, signal)).value;
    }),

  /** Changes when the server keeps its computer awake, from now on and without a restart. */
  setKeepAwake: superadminProcedure
    .input(healthInputSchema.unwrap().partial().extend({ mode: keepAwakeModeSchema }))
    .output(keepAwakeSchema)
    .handler(async ({ context, input, signal }) => {
      if (input.home && input.home !== "primary") {
        const target = await selectedHome(context, input.home);
        if (target.kind !== "remote") throw new ORPCError("SERVICE_UNAVAILABLE");
        return (
          await runWakeAction(context, target.bot.botId, { op: "set", mode: input.mode }, signal)
        ).value;
      }
      await writeKeepAwake(context.db, input.mode, context.person.id);
      await keepAwakeDesk(context.db, context.hermes).refresh();
      return keepAwakeState(context.db, context.hermes);
    }),

  /** The owner can read a Bot's Hermes logs or the company server's service log. */
  serverLog: superadminProcedure
    .input(serverLogInputSchema)
    .output(serverLogSchema)
    .handler(async ({ context, input, signal }) => {
      if (input.source === "server") {
        const log =
          context.recentLog?.() ??
          (context.installation ? await serverLog(context.installation) : null);
        const lines = log && diagnosticLines(log);
        const needle = input.search.toLowerCase();
        return {
          lines:
            lines && needle ? lines.filter((line) => line.toLowerCase().includes(needle)) : lines,
        };
      }
      const { botId, ...log } = input;
      return botLog(context, botId, log, signal);
    }),

  /** What is wrong in each Bot's settings file, and the Bots that run in Codex instead of Hermes. */
  configIssues: superadminProcedure
    .input(healthInputSchema)
    .output(configIssuesSchema)
    .handler(({ context, input, signal }) => settingsProblems(context, input?.home, signal)),

  /**
   * Does the one certain repair of a problem `configIssues` lists as fixable, records the value it
   * took out for the change log's undo, and returns the problems that are left. Only the owner on
   * their own device: a repair also reaches settings a Bot does not change.
   */
  fixProblem: signedInOwnerProcedure
    .input(fixProblemInputSchema)
    .output(fixProblemResultSchema)
    .handler(({ context, input, signal }) => fixProblem(context, context.actor, input, signal)),

  /**
   * Has Hermes answer for the Bot on OpenAI models again instead of Codex, where it has none of
   * Novogent's tools; its next reply is the first. Returns the problems that are left.
   */
  leaveCodex: superadminProcedure
    .input(z.object({ botId: botIdSchema }))
    .output(configIssuesSchema)
    .handler(({ context, input, signal }) => leaveCodex(context, input.botId, signal)),

  /** Hermes's last audit of the packages it runs on. */
  securityAudit: superadminProcedure
    .input(healthInputSchema)
    .output(securityAuditSchema)
    .handler(({ context, input, signal }) =>
      securityAudit(context, "securityAudit", input?.home, signal),
    ),

  /** Starts Hermes's audit unless one runs; it asks OSV.dev about package names and versions. */
  runSecurityAudit: superadminProcedure
    .input(healthInputSchema)
    .output(securityAuditSchema)
    .handler(({ context, input, signal }) =>
      securityAudit(context, "runSecurityAudit", input?.home, signal),
    ),

  about: protectedProcedure
    .output(aboutSchema)
    .handler(() => ({ novogentVersion: NOVOGENT_VERSION })),

  /** Which release notes the signed-in person still has to read; the notes are each client's. */
  whatsNew: personProcedure
    .output(whatsNewSchema)
    .handler(({ context }) => whatsNew(context.db, context.person.id)),

  menu: personProcedure
    .output(menuSchema)
    .handler(({ context }) => readMenu(context.db, context.person.id)),
  setMenu: personProcedure
    .input(changeMenuSchema)
    .output(menuSchema)
    .handler(({ context, input }) =>
      changeMenu(context.db, context.person.id, context.actor, input),
    ),
  undoMenu: personProcedure
    .input(undoMenuSchema)
    .output(menuSchema)
    .handler(({ context, input }) =>
      changeMenu(context.db, context.person.id, context.actor, input),
    ),

  /** How Novogent looks to the signed-in person, on every device. */
  appearance: personProcedure
    .output(appearanceSchema)
    .handler(({ context }) => appearance(context.db, context.person.id)),

  /** Changes what the patch names and keeps the rest; answers with the whole result. */
  setAppearance: personProcedure
    .input(appearancePatchSchema)
    .output(appearanceSchema)
    .handler(async ({ context, input }) => {
      const userId = context.person.id;
      if (input.timeZone && !isZone(input.timeZone))
        throw new ORPCError("BAD_REQUEST", { message: "No such time zone." });
      if (Object.keys(input).length > 0) {
        await context.db
          .insert(userAppearance)
          .values({ userId, ...input })
          .onConflictDoUpdate({ target: userAppearance.userId, set: input });
      }
      return appearance(context.db, userId);
    }),

  /**
   * The server's clock, by which budget months and backups run, and the company's, by which its
   * weeks and new routines do; what is on either says so to a person who reads in another zone.
   */
  clock: personProcedure.output(clockSchema).handler(async ({ context }) => ({
    zone: serverZone(),
    company: await companyZone(context.db),
  })),

  /**
   * The signed-in person's picture, which every app shows for them, or null for their initial. It
   * is the account's `image`, which changes here only, where the picture is checked.
   */
  setPicture: personProcedure
    .input(z.object({ picture: pictureSchema.nullable() }))
    .output(z.object({ picture: pictureSchema.nullable() }))
    .handler(async ({ context, input }) => {
      await context.db
        .update(user)
        .set({ image: input.picture, updatedAt: new Date() })
        .where(eq(user.id, context.person.id));
      return { picture: input.picture };
    }),

  /** Records that the signed-in person has read the notes up to `version`, on every device. */
  markWhatsNew: personProcedure
    .input(markWhatsNewInputSchema)
    .output(whatsNewSchema)
    .handler(async ({ context, input }) => {
      const userId = context.person.id;
      await context.db
        .insert(whatsNewSeen)
        .values({ userId, version: input.version })
        .onConflictDoUpdate({ target: whatsNewSeen.userId, set: { version: input.version } });
      return whatsNew(context.db, userId);
    }),

  /**
   * A text file for support: Novogent's version and the server's system, then Hermes's own setup
   * summary. Keys appear only as set or not set; no message, memory or file is in it, and nothing
   * is sent anywhere. The superadmin's, because it describes the whole installation.
   */
  diagnostics: superadminProcedure
    .output(z.object({ file: z.file() }))
    .handler(async ({ context }) => {
      const dump = await hermesStatus.readDump(await context.hermes());
      const text = [
        "--- novogent ---",
        `version:          ${NOVOGENT_VERSION}`,
        `node:             ${process.version}`,
        `os:               ${platform()} ${release()} ${arch()}`,
        `created:          ${new Date().toISOString()}`,
        "",
        dump,
        "",
      ].join("\n");
      const day = new Date().toISOString().slice(0, 10);
      return {
        file: new File([text], `novogent-diagnostics-${day}.txt`, { type: "text/plain" }),
      };
    }),
};
