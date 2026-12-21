import { arch, platform, release } from "node:os";

import type { Database } from "@novogent/db";
import { userAppearance } from "@novogent/db/schema/appearance";
import { user } from "@novogent/db/schema/auth";
import { whatsNewSeen } from "@novogent/db/schema/whats-new";
import { hermesHealth, hermesStatus, type HermesHub } from "@novogent/hermes";
import { serverLog } from "@novogent/installer/server-log";
import { eventIterator, ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { discoverBots, profileName } from "../company/identity";
import { followRepair, hermesReach } from "../hermes-repair";
import { cancelUpdate, followUpdate, stopWorkForUpdate, updateInfo } from "../hermes-update";
import {
  personProcedure,
  protectedProcedure,
  signedInProcedure,
  superadminProcedure,
} from "../index";
import { keepAwakeDesk, keepAwakeState, writeKeepAwake } from "../keep-awake";
import {
  appearancePatchSchema,
  appearanceSchema,
  DEFAULT_APPEARANCE,
  type Appearance,
} from "../schemas/appearance";
import { botIdSchema } from "../schemas/bots";
import {
  configIssuesSchema,
  type ConfigIssues,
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
  type ServerStatus,
  type WhatsNew,
} from "../schemas/settings";
import { NOVOGENT_VERSION } from "../version";

/** Every Bot's settings problems, as they stand now. */
async function settingsProblems(hub: HermesHub): Promise<ConfigIssues> {
  const bots = await discoverBots(hub);
  const [issues, codex] = await Promise.all([
    Promise.all(
      bots.map(async ({ botId, profile }) =>
        (await hermesHealth.readConfigIssues(hub, profile.name)).map((issue) => ({
          botId,
          ...issue,
        })),
      ),
    ),
    Promise.all(bots.map(({ profile }) => hermesHealth.runsInCodex(hub, profile.name))),
  ]);
  return {
    inCodex: bots.flatMap(({ botId }, index) => (codex[index] ? [botId] : [])),
    issues: issues.flat(),
  };
}

const health = (status: string | null | undefined): ServerStatus["storage"] =>
  status === "ok" ? "ok" : status ? "degraded" : "unknown";

export function toServerStatus(found: hermesStatus.HermesStatus): ServerStatus {
  const platforms = found.components?.platforms;
  return {
    hermesVersion: found.version,
    healthy: found.overall === "ok",
    background: { running: found.gateway_running },
    storage: health(found.components?.storage?.status),
    apps:
      platforms && (platforms.configured ?? 0) > 0
        ? { configured: platforms.configured ?? 0, connected: platforms.connected ?? 0 }
        : null,
    memory: {
      pressure: found.memory?.pressure ?? "unknown",
      freeMb: found.memory?.system_available_mb ?? null,
      totalMb: found.memory?.system_total_mb ?? null,
    },
    disk: {
      pressure: found.disk?.pressure ?? "unknown",
      freeMb: found.disk?.free_mb ?? null,
      totalMb: found.disk?.total_mb ?? null,
    },
    dataFolder: found.hermes_home ?? null,
  };
}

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
    listWidth: kept("listWidth", row.listWidth),
    listFolded: row.listFolded,
    railFolded: row.railFolded,
    stepsOpen: row.stepsOpen,
    lookout: row.lookout,
    panelWidth: kept("panelWidth", row.panelWidth),
    sectionOrder: kept("sectionOrder", row.sectionOrder ?? []),
    foldedSections: kept("foldedSections", row.foldedSections ?? []),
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

  /** How the company's Hermes is doing on this server. */
  server: protectedProcedure.output(serverStatusSchema).handler(async ({ context }) => {
    return toServerStatus(await hermesStatus.readStatus(await context.hermes()));
  }),

  /** Whether this server reaches its Hermes now, and Hermes's own words when it does not. */
  hermesReach: superadminProcedure
    .output(hermesReachSchema)
    .handler(({ context }) => hermesReach(context)),

  /**
   * Repairs the server's connection to Hermes as `novogent repair` does, step by step; a repair
   * already running is followed instead. The owner asking for it is the answer to its questions.
   */
  repairHermes: superadminProcedure
    .input(z.object({ language: z.enum(["tr", "en"]) }))
    .output(eventIterator(hermesRepairEventSchema))
    .handler(async function* ({ context, input, signal }) {
      yield* followRepair(context.installation, input.language, signal);
    }),

  /** Whether a newer Hermes exists, who updates it and whether an update runs now. */
  hermesUpdate: superadminProcedure
    .output(hermesUpdateSchema)
    .handler(({ context }) => updateInfo(context)),

  /**
   * Hermes's own update, step by step, ending with Novogent restarted on the new Hermes. With
   * `start` it starts one when none runs; without, it only follows the one running.
   */
  updateHermes: superadminProcedure
    .input(z.object({ language: z.enum(["tr", "en"]), start: z.boolean() }))
    .output(eventIterator(hermesUpdateEventSchema))
    .handler(async function* ({ context, input, signal }) {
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
    .output(keepAwakeSchema)
    .handler(({ context }) => keepAwakeState(context.db, context.hermes)),

  /** Changes when the server keeps its computer awake, from now on and without a restart. */
  setKeepAwake: superadminProcedure
    .input(z.object({ mode: keepAwakeModeSchema }))
    .output(keepAwakeSchema)
    .handler(async ({ context, input }) => {
      await writeKeepAwake(context.db, input.mode, context.person.id);
      await keepAwakeDesk(context.db, context.hermes).refresh();
      return keepAwakeState(context.db, context.hermes);
    }),

  /**
   * The newest lines of one of a Bot's Hermes logs, or of Novogent's own server where its
   * installation keeps one; log lines can hold what Hermes did not redact, so the owner's only.
   */
  serverLog: superadminProcedure
    .input(serverLogInputSchema)
    .output(serverLogSchema)
    .handler(async ({ context, input }) => {
      if (input.source === "server") {
        const lines = context.installation ? await serverLog(context.installation) : null;
        const needle = input.search.toLowerCase();
        return {
          lines:
            lines && needle ? lines.filter((line) => line.toLowerCase().includes(needle)) : lines,
        };
      }
      const hub = await context.hermes(input.botId);
      const lines = await hermesHealth.readLog(hub, {
        log: input.source,
        profile: profileName(hub, input.botId),
        ...(input.level === "all" ? {} : { level: input.level }),
        ...(input.search ? { search: input.search } : {}),
      });
      return { lines };
    }),

  /** What is wrong in each Bot's settings file, and the Bots that run in Codex instead of Hermes. */
  configIssues: superadminProcedure
    .output(configIssuesSchema)
    .handler(async ({ context }) => settingsProblems(await context.hermes())),

  /**
   * Has Hermes answer for the Bot on OpenAI models again instead of Codex, where it has none of
   * Novogent's tools; its next reply is the first. Returns the problems that are left.
   */
  leaveCodex: superadminProcedure
    .input(z.object({ botId: botIdSchema }))
    .output(configIssuesSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      await hermesHealth.leaveCodex(hub, profileName(hub, input.botId));
      return settingsProblems(hub);
    }),

  /** Hermes's last audit of the packages it runs on. */
  securityAudit: superadminProcedure
    .output(securityAuditSchema)
    .handler(async ({ context }) => hermesHealth.readSecurityAudit(await context.hermes())),

  /** Starts Hermes's audit unless one runs; it asks OSV.dev about package names and versions. */
  runSecurityAudit: superadminProcedure.output(securityAuditSchema).handler(async ({ context }) => {
    const hub = await context.hermes();
    const last = await hermesHealth.readSecurityAudit(hub);
    if (last.state === "running") return last;
    await hermesHealth.startSecurityAudit(hub);
    return hermesHealth.readSecurityAudit(hub);
  }),

  about: protectedProcedure
    .output(aboutSchema)
    .handler(() => ({ novogentVersion: NOVOGENT_VERSION })),

  /** Which release notes the signed-in person still has to read; the notes are each client's. */
  whatsNew: personProcedure
    .output(whatsNewSchema)
    .handler(({ context }) => whatsNew(context.db, context.person.id)),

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
      if (Object.keys(input).length > 0) {
        await context.db
          .insert(userAppearance)
          .values({ userId, ...input })
          .onConflictDoUpdate({ target: userAppearance.userId, set: input });
      }
      return appearance(context.db, userId);
    }),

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
