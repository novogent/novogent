import { hermesProfileSchema, installIdSchema, profiles, type HermesHub } from "@novogent/hermes";
import { eventIterator, ORPCError, os, type RouterClient } from "@orpc/server";
import { z } from "zod";

import { BOT_MODE_KEY, NOVOGENT_KEY } from "../bot-record";
import {
  botAvatarSchema,
  busyInputSchema,
  profileNameSchema,
  type BusyInput,
} from "../schemas/bots";
import { NOVOGENT_VERSION } from "../version";

// Both ends receive these values from the authenticated connection. No request chooses a home.
export const peerSessionSchema = z.strictObject({
  company: z.uuid(),
  connection: z.uuid(),
  installation: installIdSchema,
  version: z.literal(NOVOGENT_VERSION),
  hermes: z.string().min(1).max(64),
});
export type PeerSession = z.infer<typeof peerSessionSchema>;
export const PEER_CONCURRENCY = 16;
export const PEER_TIMEOUT_MS = 120_000;
const stamp = peerSessionSchema.extend({ operation: z.uuid() });
const proof = z.string().regex(/^[0-9]+:[0-9]+:[0-9]+$/);
const target = z.strictObject({ name: profileNameSchema, proof });

// The gateway also has paths, session references and third-party metadata. None may cross homes.
const presentation = z.object({
  [BOT_MODE_KEY]: z
    .object({
      title: z.string().nullish(),
      color: z.string().nullish(),
      sectionName: z.string().nullish(),
    })
    .nullish(),
  [NOVOGENT_KEY]: z
    .object({
      hue: z.number().nullish(),
      template: z.string().nullish(),
      setup: z.literal("chat").optional().catch(undefined),
      avatar: botAvatarSchema.nullish().catch(undefined),
      image: z.number().nullish(),
    })
    .nullish(),
});
const profile = hermesProfileSchema
  .pick({
    display_name: true,
    description: true,
    model: true,
    has_avatar: true,
  })
  .extend({ name: profileNameSchema, is_default: z.boolean(), ui_meta: presentation.nullish() });
const roster = z
  .object({
    identity: installIdSchema,
    profiles: z
      .array(z.object({ profile, proof, previousNames: z.array(profileNameSchema) }))
      .min(1),
  })
  .refine(
    ({ profiles: rows }) =>
      rows.some((row) => row.profile.name === "default") &&
      rows.every((row) => row.profile.is_default === (row.profile.name === "default")) &&
      new Set(rows.map((row) => row.profile.name)).size === rows.length &&
      new Set(rows.map((row) => row.proof)).size === rows.length,
  );
const request = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("probe") }),
  z.strictObject({ kind: z.literal("confirm") }),
  z.strictObject({ kind: z.literal("roster"), expected: z.array(profileNameSchema) }),
  z.strictObject({ kind: z.literal("read"), target }),
  z.strictObject({ kind: z.literal("set"), target, mode: busyInputSchema }),
  z.strictObject({ kind: z.literal("receipt"), target, write: z.uuid() }),
]);
export type PeerRequest = z.infer<typeof request>;
const outcome = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("confirm") }),
  z.strictObject({
    kind: z.literal("probe"),
    identity: installIdSchema,
    capabilities: z.array(z.enum(["roster", "busyInput"])),
  }),
  z.strictObject({
    kind: z.literal("roster"),
    roster,
    capabilities: z.array(z.enum(["busyInput"])),
  }),
  z.strictObject({ kind: z.literal("before"), target, mode: busyInputSchema }),
  z.strictObject({ kind: z.literal("read"), target, mode: busyInputSchema }),
  z.strictObject({ kind: z.literal("set"), target, mode: busyInputSchema }),
  z.strictObject({
    kind: z.literal("receipt"),
    target,
    write: z.uuid(),
    mode: busyInputSchema.nullable(),
  }),
]);
export const peerEvent = z.strictObject({ stamp, result: outcome });
export type PeerResult = z.infer<typeof outcome>;
type Target = z.infer<typeof target>;

export function sameSession(a: PeerSession, b: PeerSession): boolean {
  return (
    a.company === b.company &&
    a.connection === b.connection &&
    a.installation === b.installation &&
    a.version === b.version &&
    a.hermes === b.hermes
  );
}
export function sameTarget(a: Target, b: Target): boolean {
  return a.name === b.name && a.proof === b.proof;
}

interface Receipt {
  target: Target;
  requested: BusyInput;
  confirmed: BusyInput | null;
}

/** One host per paired company and home. Receipts outlive an individual socket. */
export class PeerHost {
  private readonly receipts = new Map<string, Receipt>();
  private readonly writing = new Set<string>();
  private active = 0;

  constructor(
    private readonly hub: HermesHub,
    private readonly owner: Pick<PeerSession, "company" | "installation">,
    private readonly enrollment?: { confirm: () => void },
  ) {}

  async *execute(
    session: PeerSession,
    operation: string,
    command: PeerRequest,
    signal: AbortSignal,
  ): AsyncGenerator<PeerResult> {
    if (
      session.company !== this.owner.company ||
      session.installation !== this.owner.installation ||
      session.hermes !== this.hub.install.version
    )
      throw new ORPCError("FORBIDDEN");
    if (this.active >= PEER_CONCURRENCY) throw new ORPCError("TOO_MANY_REQUESTS");
    this.active++;
    try {
      signal.throwIfAborted();
      if (this.enrollment && command.kind !== "probe" && command.kind !== "confirm")
        throw new ORPCError("FORBIDDEN");
      if (command.kind === "confirm") {
        this.enrollment?.confirm();
        yield { kind: "confirm" };
        return;
      }
      const home = await this.hub.discover(
        command.kind === "probe"
          ? []
          : command.kind === "roster"
            ? command.expected
            : [command.target.name],
      );
      signal.throwIfAborted();
      if (home.identity !== session.installation) throw new ORPCError("FORBIDDEN");
      if (command.kind === "probe") {
        yield { kind: "probe", identity: home.identity, capabilities: ["roster", "busyInput"] };
        return;
      }
      if (command.kind === "roster") {
        yield { kind: "roster", roster: roster.parse(home), capabilities: ["busyInput"] };
        return;
      }
      const { target: bot } = command;
      if (!home.profiles.some((row) => row.profile.name === bot.name && row.proof === bot.proof))
        throw new ORPCError("CONFLICT");
      if (command.kind === "receipt") {
        const saved = this.receipts.get(command.write);
        if (saved && !sameTarget(saved.target, bot)) throw new ORPCError("CONFLICT");
        yield {
          kind: "receipt",
          target: bot,
          write: command.write,
          mode: saved?.confirmed ?? null,
        };
        return;
      }
      const connection = this.hub.bot(bot.name);
      const read = () => connection.readProfile(() => profiles.readBusyInput(this.hub, bot.name));
      if (command.kind === "read") {
        yield { kind: "read", target: bot, mode: await read() };
        return;
      }
      const prior = this.receipts.get(operation);
      if (prior) {
        if (!prior.confirmed || prior.requested !== command.mode || !sameTarget(prior.target, bot))
          throw new ORPCError("CONFLICT");
        yield { kind: "set", target: bot, mode: prior.confirmed };
        return;
      }
      if (this.writing.has(bot.proof)) throw new ORPCError("CONFLICT");
      this.writing.add(bot.proof);
      try {
        const before = await read();
        yield { kind: "before", target: bot, mode: before };
        signal.throwIfAborted();
        const receipt: Receipt = { target: bot, requested: command.mode, confirmed: null };
        this.receipts.set(operation, receipt);
        if (this.receipts.size > 512) {
          const oldest = this.receipts.keys().next();
          if (!oldest.done) this.receipts.delete(oldest.value);
        }
        if (before !== command.mode)
          await connection.readProfile(() =>
            profiles.setBusyInput(this.hub, bot.name, command.mode),
          );
        const actual = await read();
        if (actual !== command.mode) throw new ORPCError("CONFLICT");
        receipt.confirmed = actual;
        yield { kind: "set", target: bot, mode: actual };
      } finally {
        this.writing.delete(bot.proof);
      }
    } finally {
      this.active--;
    }
  }
}

interface PeerContext {
  session: PeerSession;
  host: PeerHost;
  lifetime: AbortSignal;
}

// Mounted on the authenticated server-to-server socket only, outside the app and Bot routers.
export const peerRouter = {
  run: os
    .$context<PeerContext>()
    .input(z.strictObject({ stamp, command: request }))
    .output(eventIterator(peerEvent))
    .handler(async function* ({ context, input, signal }) {
      if (!sameSession(input.stamp, context.session)) throw new ORPCError("FORBIDDEN");
      const live = AbortSignal.any([
        context.lifetime,
        AbortSignal.timeout(PEER_TIMEOUT_MS),
        ...(signal ? [signal] : []),
      ]);
      try {
        for await (const result of context.host.execute(
          context.session,
          input.stamp.operation,
          input.command,
          live,
        )) {
          live.throwIfAborted();
          yield { stamp: input.stamp, result };
        }
      } catch (error) {
        if (error instanceof ORPCError) throw error;
        throw new ORPCError("SERVICE_UNAVAILABLE");
      }
    }),
};
export type PeerClient = RouterClient<typeof peerRouter>;
