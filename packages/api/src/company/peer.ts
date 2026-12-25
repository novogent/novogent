import { watchRoomCopy } from "./room-copy-actions";
import {
  captureAck,
  captureChunk,
  captureEnd,
  CaptureStream,
  matchesCapture,
} from "./recovery-stream";
import { groupIdSchema } from "../schemas/groups";
import { mediaView, mediaInput, mediaOutput } from "./media";
import { MediaHost } from "./media-host";
import { companionCard } from "./connection-actions";
import { transfer, transferCommand } from "../files/attachments";
import { abilityRequest, abilityReply, executeAbility } from "./ability-actions";
import { chatAction, chatResult, executeChat, turnOf } from "./chat-actions";
import { findsResult } from "./chat-finds";
import { connectionLive } from "../live/bot-live";
import { streamFrom } from "../live/stream";
import { chatEventSchema, type ChatEvent } from "../schemas/chat";
import { topicIdSchema } from "../schemas/topics";
import { digest } from "../files/attachments";
import {
  atProfile,
  profileAction,
  profileResult,
  archiveCommand,
  archiveHeader,
  archiveReceipt,
  beginProfile,
} from "./profile-actions";
import { applySetting, settingAction, settingResult } from "./setting-actions";
import { executeModel, modelAction, modelAnswer } from "./model-host";
import { pickModel, pickerAction, pickerResult } from "./model-picker";
import { rosterAction, rosterResult, rosterOperation } from "./filing";
import { followPresence, presenceFrame, presenceMembers } from "./presence";
import { inspectSnapshot, snapshotAction, snapshotResult } from "../files/snapshots";
import { OfferedFiles, chunks, dataChunk, fileQuery, fileSummary } from "../files/downloads";
import { Attachments, Transfers, attachmentCommand, attachmentReceipt } from "../files/attachments";
import { usageWindowSchema, usageLineSchema } from "../schemas/budget";
import { budgetAction, budgetResult, controlBudget } from "./budget-actions";
import { botUsageSchema } from "./spend";
import { publication, published, publishAt } from "./publication";
import { CARD_PAGE_ROWS, cardPage, cardResult, cardRows } from "./card-rows";
import { submissionAt, turnMoment } from "./turn";
import { replyFiles } from "./replies";
import {
  callbackEvent,
  callbackReceipt,
  hostTarget as target,
  type PluginRelay,
} from "./callbacks";
import {
  budget,
  botModels,
  installIdSchema,
  profiles,
  setup,
  workUsage,
  type HermesHub,
} from "@novogent/hermes";
import { captureCompanion, captureRequestSchema, companionMark } from "@novogent/installer/backup";
import { eventIterator, ORPCError, os, type RouterClient } from "@orpc/server";
import { z } from "zod";

import { publicProfile } from "./presentation";
import { busyInputSchema, profileNameSchema, type BusyInput } from "../schemas/bots";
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
const mediaWrite = z.strictObject({
  kind: z.literal("mediaWrite"),
  target,
  channel: z.uuid(),
  index: z.int().nonnegative(),
});
const proof = target.shape.proof;

const profile = publicProfile.extend({ is_default: z.boolean() });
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
const sessionId = z.string().min(1).max(200);
const cardQuery = cardPage.extend({ kind: z.literal("cardRows"), target });
const spend = z.strictObject({ kind: z.literal("spend"), target });
const usage = z.strictObject({ kind: z.literal("usage"), target, days: usageWindowSchema });
const work = z.strictObject({
  kind: z.literal("work"),
  target,
  since: z.int().nonnegative(),
  offset: z.int().nonnegative(),
});
const payload = fileSummary.pick({ size: true, hash: true });
const header = payload.extend({ op: z.literal("open") });
const abilityPart = transferCommand(header);
export const peerRequest = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("capture"), request: captureRequestSchema }),
  captureAck,
  z.strictObject({ kind: z.literal("recoveryMark") }),
  z.strictObject({ kind: z.literal("media"), target, view: mediaView }),
  mediaWrite.extend({ frame: mediaInput }),
  z.strictObject({
    kind: z.literal("modelService"),
    target,
    principal: z.uuid(),
    action: modelAction,
  }),
  z.strictObject({ kind: z.literal("ability"), target, part: abilityPart }),
  z.strictObject({ kind: z.literal("chat"), target, request: chatAction }),
  z.strictObject({
    kind: z.literal("watch"),
    target,
    topic: topicIdSchema.nullable(),
    room: groupIdSchema.optional(),
  }),
  z.strictObject({ kind: z.literal("profile"), target, action: profileAction }),
  z.strictObject({ kind: z.literal("archive"), target, part: archiveCommand }),
  z.strictObject({ kind: z.literal("settings"), target, action: settingAction }),
  z.strictObject({ kind: z.literal("picker"), target, action: pickerAction }),
  z.strictObject({ kind: z.literal("filing"), target, action: rosterAction }),
  z.strictObject({ kind: z.literal("snapshot"), target, action: snapshotAction }),
  z.strictObject({ kind: z.literal("download"), target, query: fileQuery }),
  z.strictObject({ kind: z.literal("attach"), target, part: attachmentCommand }),
  spend,
  usage,
  work,
  z.strictObject({ kind: z.literal("budget"), target, action: budgetAction }),
  publication,
  cardQuery,
  z.strictObject({
    kind: z.literal("turn"),
    target,
    session: sessionId,
    at: turnMoment,
  }),
  z.strictObject({
    kind: z.literal("submit"),
    target,
    topic: sessionId.nullable(),
    answer: z.boolean(),
    text: z.string().min(1).max(200_000),
    author: z.strictObject({
      id: z.string().regex(/^person:[^/\s]{1,200}$/),
      name: z.string().max(200),
    }),
  }),
  z.strictObject({ kind: z.literal("shown"), target, text: z.string().max(200_000) }),
  z.strictObject({ kind: z.literal("shows"), target, file: z.string().max(4096) }),
  z.strictObject({ kind: z.literal("page"), target, file: z.string().max(4096) }),
  z.strictObject({ kind: z.literal("pause"), desired: z.boolean().nullable() }),
  z.strictObject({ kind: z.literal("counts") }),
  z.strictObject({ kind: z.literal("probe") }),
  z.strictObject({ kind: z.literal("confirm"), admitted: z.boolean() }),
  z.strictObject({ kind: z.literal("roster"), expected: z.array(profileNameSchema) }),
  z.strictObject({ kind: z.literal("read"), target }),
  z.strictObject({ kind: z.literal("set"), target, mode: busyInputSchema }),
  z.strictObject({ kind: z.literal("receipt"), target, write: z.uuid() }),
]);
export type PeerRequest = z.infer<typeof peerRequest>;
// Speech engines can spend two minutes on a recording after its final byte arrives.
export function peerDeadline(command: PeerRequest) {
  if (command.kind === "capture") return 60 * 60_000;
  return (
    PEER_TIMEOUT_MS + (command.kind === "ability" && command.part.op === "commit" ? 15_000 : 0)
  );
}
const outcome = z.discriminatedUnion("kind", [
  captureChunk,
  captureEnd,
  captureAck,
  z.strictObject({ kind: z.literal("recoveryMark"), mark: fileSummary.shape.hash }),
  z.strictObject({
    kind: z.literal("media"),
    target,
    index: z.int().nonnegative(),
    frame: mediaOutput,
  }),
  mediaWrite,
  z.strictObject({
    kind: z.literal("ability"),
    target,
    receipt: transfer.extend({ offset: z.int().nonnegative(), upload: payload.nullable() }),
  }),
  z.strictObject({ kind: z.literal("modelService"), target, result: modelAnswer }),
  z.strictObject({
    kind: z.literal("chat"),
    target,
    summary: payload,
    sessions: z.array(sessionId).max(2),
  }),
  z.strictObject({
    kind: z.literal("watch"),
    target,
    topic: topicIdSchema.nullable(),
    room: groupIdSchema.optional(),
    summary: payload,
  }),
  z.strictObject({ kind: z.literal("profile"), target, result: profileResult }),
  z.strictObject({ kind: z.literal("archive"), target, receipt: archiveReceipt }),
  z.strictObject({ kind: z.literal("settings"), target, result: settingResult }),
  z.strictObject({ kind: z.literal("picker"), target, result: pickerResult }),
  z.strictObject({ kind: z.literal("filing"), target, result: rosterResult }),
  z.strictObject({ kind: z.literal("snapshot"), target, result: snapshotResult }),
  z.strictObject({ kind: z.literal("chunk"), target, part: dataChunk }),
  z.strictObject({ kind: z.literal("download"), target, summary: fileSummary }),
  z.strictObject({ kind: z.literal("attach"), target, receipt: attachmentReceipt }),
  published,
  z.strictObject({
    kind: z.literal("pause"),
    desired: z.boolean().nullable(),
    observed: z.enum(["paused", "running", "independent"]),
  }),
  spend.extend({ value: botUsageSchema }),
  z.strictObject({ kind: z.literal("budget"), target, result: budgetResult }),
  usage.extend({
    value: z.strictObject({
      days: z.array(usageLineSchema.extend({ day: z.iso.date() })),
      routes: z.array(usageLineSchema.extend({ model: z.string(), service: z.string() })),
    }),
  }),
  work.extend({ page: workUsage.workPageSchema }),
  z.strictObject({
    kind: z.literal("counts"),
    total: z.int().nonnegative(),
    byBot: z.record(profileNameSchema, z.int().nonnegative()),
  }),
  cardQuery.extend({ page: cardResult }),
  z.strictObject({
    kind: z.literal("turn"),
    target,
    session: sessionId,
    submission: z.string().max(512).nullable(),
  }),
  z.strictObject({
    kind: z.literal("submit"),
    target,
    session: sessionId,
    stored: sessionId.nullable(),
    admission: z.string().nullable(),
    queued: z.boolean(),
  }),
  z.strictObject({
    kind: z.literal("shown"),
    target,
    text: z.string().max(200_000),
    unserved: z.array(z.string()),
  }),
  z.strictObject({ kind: z.literal("shows"), target, visible: z.boolean() }),
  z.strictObject({ kind: z.literal("page"), target, text: z.string().nullable() }),
  z.strictObject({ kind: z.literal("confirm"), admitted: z.boolean() }),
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
const fileSource = (session: PeerSession, target: Target) =>
  JSON.stringify([session.connection, target.name, target.proof]);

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
  // Reconnecting can replace the socket while Hermes is still finishing the previous backup.
  private static readonly captures = new WeakMap<HermesHub, CaptureStream>();
  private readonly capture: CaptureStream;
  private readonly media = new MediaHost();
  private readonly files = new OfferedFiles();
  private readonly abilities = new Transfers<z.infer<typeof header>>();
  private readonly attachments = new Attachments();
  private readonly archives = new Transfers<z.infer<typeof archiveHeader>>();
  private readonly receipts = new Map<string, Receipt>();
  private readonly writing = new Set<string>();
  private active = 0;
  private watching = 0;
  private confirmed = false;
  private admitted = false;

  constructor(
    private readonly hub: HermesHub,
    private readonly owner: Pick<PeerSession, "company" | "installation">,
    private readonly enrollment?: { pairing?: boolean; confirm: (admitted: boolean) => void },
  ) {
    this.capture = PeerHost.captures.get(hub) ?? new CaptureStream();
    PeerHost.captures.set(hub, this.capture);
  }

  async *presence(
    session: PeerSession,
    members: z.infer<typeof presenceMembers>,
    signal: AbortSignal,
  ) {
    if (
      (this.enrollment && !this.confirmed) ||
      session.company !== this.owner.company ||
      session.installation !== this.owner.installation ||
      session.hermes !== this.hub.install.version
    )
      throw new ORPCError("FORBIDDEN");
    yield* followPresence(this.hub, session.installation, members, signal);
  }

  private async receiveAttachment(
    session: PeerSession,
    command: Extract<PeerRequest, { kind: "attach" }>,
  ) {
    const { target, part } = command;
    const source = fileSource(session, target);
    const receipt = await this.attachments.receive(source, part, () => this.hub.bot(target.name));
    if (receipt.upload) await this.files.staged(source, receipt.upload, this.hub.bot(target.name));
    return { kind: command.kind, target, receipt };
  }

  async *execute(
    session: PeerSession,
    operation: string,
    command: PeerRequest,
    signal: AbortSignal,
    lifetime?: AbortSignal,
  ): AsyncGenerator<PeerResult> {
    if (
      session.company !== this.owner.company ||
      session.installation !== this.owner.installation ||
      session.hermes !== this.hub.install.version
    )
      throw new ORPCError("FORBIDDEN");
    const streaming = command.kind === "watch" || command.kind === "media";
    if (streaming) {
      if (this.watching >= 256) throw new ORPCError("TOO_MANY_REQUESTS");
      this.watching++;
    } else if (command.kind !== "captureAck") {
      if (this.active >= PEER_CONCURRENCY) throw new ORPCError("TOO_MANY_REQUESTS");
      this.active++;
    }
    try {
      signal.throwIfAborted();
      if (
        this.enrollment &&
        !this.confirmed &&
        command.kind !== "probe" &&
        command.kind !== "confirm"
      )
        throw new ORPCError("FORBIDDEN");
      if (command.kind === "confirm") {
        if (command.admitted !== this.confirmed || (command.admitted && this.enrollment?.pairing))
          throw new ORPCError("FORBIDDEN");
        this.confirmed = true;
        this.admitted = command.admitted;
        this.enrollment?.confirm(command.admitted);
        yield { kind: "confirm", admitted: command.admitted };
        return;
      }
      // A pairing socket has passed the initial probe, but cannot export a home.
      if (
        !this.admitted &&
        (command.kind === "capture" ||
          command.kind === "captureAck" ||
          command.kind === "recoveryMark")
      )
        throw new ORPCError("FORBIDDEN");
      if (command.kind === "captureAck") {
        this.capture.acknowledge(session.connection, command);
        yield command;
        return;
      }
      if (command.kind === "capture") {
        if (!matchesCapture(session, command.request)) throw new ORPCError("FORBIDDEN");
        yield* this.capture.send(
          session.connection,
          operation,
          captureCompanion(this.hub, command.request, signal),
          signal,
        );
        return;
      }
      if (command.kind === "publish") {
        const applied = await publishAt(this.hub, session.installation, command, signal, false);
        yield { kind: "publish", revision: command.revision, applied };
        return;
      }
      if (
        command.kind === "attach" &&
        (command.part.op === "append" || command.part.op === "discard")
      ) {
        yield await this.receiveAttachment(session, command);
        return;
      }
      if (command.kind === "mediaWrite") {
        const { target, channel, index, frame } = command;
        this.media.write(fileSource(session, target), channel, index, frame);
        yield { kind: "mediaWrite", target, channel, index };
        return;
      }
      // The company learns the new name of a Bot being renamed from this answer, so it waits for it.
      if (command.kind === "roster")
        for (const name of command.expected) await this.hub.settled(name);
      const home = await this.hub.discover(
        command.kind === "probe" ||
          command.kind === "counts" ||
          command.kind === "pause" ||
          command.kind === "recoveryMark"
          ? []
          : command.kind === "roster"
            ? command.expected
            : [command.target.name],
      );
      signal.throwIfAborted();
      if (home.identity !== session.installation) throw new ORPCError("FORBIDDEN");
      if (command.kind === "recoveryMark") {
        const mark = await companionMark(this.hub);
        signal.throwIfAborted();
        yield { kind: "recoveryMark", mark };
        return;
      }
      if (command.kind === "pause") {
        const observed = await budget.reconcilePause(this.hub, session.company, command.desired);
        signal.throwIfAborted();
        yield { ...command, observed };
        return;
      }
      if (command.kind === "counts") {
        const counts = await setup.conversationCounts(this.hub);
        signal.throwIfAborted();
        yield { kind: "counts", ...counts };
        return;
      }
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
      const verify = async () => {
        const after = await this.hub.discover([bot.name]);
        signal.throwIfAborted();
        if (
          after.identity !== session.installation ||
          !after.profiles.some((row) => row.profile.name === bot.name && row.proof === bot.proof)
        )
          throw new ORPCError("CONFLICT");
      };
      if (command.kind === "media") {
        let index = 0;
        for await (const frame of this.media.open(
          this.hub,
          bot.name,
          fileSource(session, bot),
          operation,
          command.view,
          signal,
        )) {
          signal.throwIfAborted();
          yield { kind: "media", target: bot, index: index++, frame };
        }
        return;
      }
      if (command.kind === "ability") {
        const receipt = await this.abilities.receive(
          fileSource(session, bot),
          command.part,
          async (bytes) => {
            const input = abilityRequest.safeParse(JSON.parse(bytes.toString()));
            if (!input.success) throw new ORPCError("BAD_REQUEST");
            const reply = await executeAbility(this.hub, bot.name, input.data, signal, lifetime);
            const result = abilityReply.safeParse(reply);
            if (!result.success) throw new ORPCError("BAD_GATEWAY");
            const value = result.data;
            if (value.kind === "connection" && value.result.op === "operation" && value.result.card)
              value.result.card = companionCard(value.result.card);
            return Buffer.from(JSON.stringify(value));
          },
        );
        const { id, offset, upload } = receipt;
        if (upload) {
          await verify();
          for (const part of chunks(upload)) {
            signal.throwIfAborted();
            yield { kind: "chunk", target: bot, part };
          }
        }
        yield {
          kind: "ability",
          target: bot,
          receipt: {
            id,
            offset,
            upload: upload ? { size: upload.length, hash: digest(upload) } : null,
          },
        };
        return;
      }
      if (command.kind === "watch" || command.kind === "chat") {
        const connection = this.hub.bot(bot.name);
        const source = fileSource(session, bot);
        const stampPayload = function* (
          bytes: Buffer,
        ): Generator<PeerResult, { size: number; hash: string }> {
          for (const part of chunks(bytes)) {
            signal.throwIfAborted();
            yield { kind: "chunk", target: bot, part };
          }
          return { size: bytes.length, hash: digest(bytes) };
        };
        if (command.kind === "watch") {
          this.hub.prefer(bot.name);
          const { topic } = command;
          if (command.room) {
            if (topic !== null) throw new ORPCError("BAD_REQUEST");
            for await (const event of watchRoomCopy(this.hub, bot.name, command.room, signal)) {
              if (!this.hub.isCurrent(connection)) throw new ORPCError("CONFLICT");
              const summary = yield* stampPayload(
                Buffer.from(JSON.stringify(chatEventSchema.parse(event))),
              );
              yield { kind: "watch", target: bot, topic, room: command.room, summary };
            }
            return;
          }
          const live = connectionLive(this.hub, connection, topic);
          await live.start();
          await verify();
          void live.refreshInfo();
          for await (const event of streamFrom<ChatEvent>(
            (listener) => live.subscribe(listener),
            AbortSignal.any([signal, connection.retired]),
            live.snapshot(),
          )) {
            if (event.type === "lookout" || event.type === "carry") continue;
            const offered =
              event.type === "connection"
                ? { ...event, operation: companionCard(event.operation) }
                : await this.files.event(source, connection, event);
            if (!this.hub.isCurrent(connection)) throw new ORPCError("CONFLICT");
            const summary = yield* stampPayload(
              Buffer.from(JSON.stringify(chatEventSchema.parse(offered))),
            );
            yield { kind: "watch", target: bot, topic, summary };
          }
          return;
        }
        const turn = turnOf(command.request);
        const chat = turn ? await connection.open(turn.topic ?? null) : null;
        signal.throwIfAborted();
        const reply = await executeChat(this.hub, bot.name, command.request, operation, source);
        if (reply.kind === "history" && reply.result.op === "history") {
          reply.result.items = await this.files.history(source, connection, reply.result.items);
        } else if (
          reply.kind === "history" &&
          reply.result.op === "finds" &&
          reply.result.outcome !== "NO_SUCH_TOPIC"
        ) {
          const { outcome } = reply.result;
          outcome.files = findsResult.shape.files.parse(
            await this.files.history(source, connection, outcome.files),
          );
        }
        await verify();
        const sessions = chat
          ? [chat.sessionId, ...(chat.storedSessionId ? [chat.storedSessionId] : [])]
          : [];
        const summary = yield* stampPayload(Buffer.from(JSON.stringify(chatResult.parse(reply))));
        yield { kind: "chat", target: bot, summary, sessions };
        return;
      }
      if (command.kind === "modelService") {
        if (bot.name !== "default") throw new ORPCError("FORBIDDEN");
        const result = await executeModel(this.hub, command.action, {
          principal: command.principal,
          signal,
        });
        await verify();
        yield { kind: command.kind, target: bot, result };
        return;
      }
      if (command.kind === "archive") {
        if (bot.name !== "default") throw new ORPCError("FORBIDDEN");
        const receipt = await this.archives.receive(
          fileSource(session, bot),
          command.part,
          (bytes, header) => beginProfile(this.hub, { ...header, bytes }),
        );
        await verify();
        yield { kind: command.kind, target: bot, receipt };
        return;
      }
      if (command.kind === "profile") {
        const result = await atProfile(this.hub, bot.name, command.action);
        if (result.op === "delete") {
          const after = await this.hub.discover([]);
          signal.throwIfAborted();
          if (
            after.identity !== session.installation ||
            after.profiles.some((row) => row.proof === bot.proof)
          )
            throw new ORPCError("CONFLICT");
        } else await verify();
        yield { kind: command.kind, target: bot, result };
        return;
      }
      if (command.kind === "settings") {
        const result = await applySetting(this.hub, bot.name, command.action);
        await verify();
        yield { kind: command.kind, target: bot, result };
        return;
      }
      if (command.kind === "picker") {
        const result = await pickModel(this.hub, bot.name, command.action);
        await verify();
        yield { kind: command.kind, target: bot, result };
        return;
      }
      if (command.kind === "filing") {
        const result = await rosterOperation(this.hub, bot.name, command.action);
        await verify();
        yield { kind: command.kind, target: bot, result };
        return;
      }
      if (command.kind === "snapshot") {
        const result = await inspectSnapshot(
          this.hub.bot(bot.name),
          fileSource(session, bot),
          command.action,
          signal,
        );
        await verify();
        yield { kind: command.kind, target: bot, result };
        return;
      }
      if (command.kind === "download") {
        const { summary, bytes } = await this.files.read(
          this.hub,
          this.hub.bot(bot.name),
          fileSource(session, bot),
          command.query,
        );
        await verify();
        for (const part of chunks(bytes)) {
          signal.throwIfAborted();
          yield { kind: "chunk", target: bot, part };
        }
        yield { kind: "download", target: bot, summary };
        return;
      }
      if (
        command.kind === "attach" ||
        command.kind === "spend" ||
        command.kind === "usage" ||
        command.kind === "work" ||
        command.kind === "budget"
      ) {
        const result =
          command.kind === "attach"
            ? await this.receiveAttachment(session, command)
            : command.kind === "budget"
              ? {
                  kind: command.kind,
                  target: bot,
                  result: await controlBudget(this.hub, bot.name, command.action),
                }
              : command.kind === "spend"
                ? { ...command, value: await botModels.botUsage(this.hub, bot.name) }
                : command.kind === "work"
                  ? {
                      ...command,
                      page: await workUsage.readWorkPage(this.hub, bot.name, command),
                    }
                  : {
                      ...command,
                      value: await botModels.usageHistory(this.hub, bot.name, command.days),
                    };
        await verify();
        yield result;
        return;
      }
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
      switch (command.kind) {
        case "cardRows": {
          const page = await connection.history({
            limit: CARD_PAGE_ROWS,
            topic: command.topic,
            ...(command.cursor ? { cursor: command.cursor } : {}),
          });
          yield { ...command, page: cardRows(page, command.callId) };
          return;
        }
        case "turn": {
          const submission = await submissionAt(connection, command.session, command.at);
          yield { kind: "turn", target: bot, session: command.session, submission };
          return;
        }
        case "submit": {
          const chat = await connection.open(command.topic);
          signal.throwIfAborted();
          const sent = await connection.send(command.text, {
            ...(command.answer
              ? { onBehalfOf: command.author, queued: chat.running }
              : { author: command.author }),
            topic: command.topic,
            operation,
          });
          yield {
            kind: "submit",
            target: bot,
            session: sent.sessionId,
            stored: sent.sessionId === chat.sessionId ? chat.storedSessionId : null,
            admission: sent.admissionId,
            queued: sent.queued,
          };
          return;
        }
        case "shown":
          yield {
            kind: "shown",
            target: bot,
            ...(await replyFiles(this.hub, connection).shown(command.text)),
          };
          return;
        case "shows":
          yield {
            kind: "shows",
            target: bot,
            visible: await replyFiles(this.hub, connection).shows(command.file),
          };
          return;
        case "page":
          yield {
            kind: "page",
            target: bot,
            text: await replyFiles(this.hub, connection).page(command.file),
          };
          return;
      }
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
      if (streaming) this.watching--;
      else if (command.kind !== "captureAck") this.active--;
    }
  }
}

interface PeerContext {
  relay?: PluginRelay;
  session: PeerSession;
  host: PeerHost;
  lifetime: AbortSignal;
  /** Told why a request failed here, which the company is not. */
  failed?: (kind: PeerRequest["kind"], error: unknown) => void;
}

export const presenceEvent = z.strictObject({ stamp, frame: presenceFrame });
export const pluginEvent = z.strictObject({ stamp, event: callbackEvent });

// Mounted on the authenticated server-to-server socket only, outside the app and Bot routers.
export const peerRouter = {
  presence: os
    .$context<PeerContext>()
    .input(z.strictObject({ stamp, members: presenceMembers }))
    .output(eventIterator(presenceEvent))
    .handler(async function* ({ context, input, signal }) {
      if (!sameSession(context.session, input.stamp)) throw new ORPCError("FORBIDDEN");
      const live = signal ? AbortSignal.any([signal, context.lifetime]) : context.lifetime;
      try {
        for await (const frame of context.host.presence(context.session, input.members, live)) {
          live.throwIfAborted();
          yield { stamp: input.stamp, frame };
        }
      } catch {
        throw new ORPCError("SERVICE_UNAVAILABLE");
      }
    }),
  callbacks: os
    .$context<PeerContext>()
    .input(stamp)
    .output(eventIterator(pluginEvent))
    .handler(async function* ({ context, input, signal }) {
      if (!context.relay || !sameSession(context.session, input)) throw new ORPCError("FORBIDDEN");
      const live = signal ? AbortSignal.any([signal, context.lifetime]) : context.lifetime;
      try {
        for await (const event of context.relay.subscribe(input.operation, live)) {
          live.throwIfAborted();
          yield { stamp: input, event };
        }
      } catch {
        throw new ORPCError("SERVICE_UNAVAILABLE");
      }
    }),
  settle: os
    .$context<PeerContext>()
    .input(z.strictObject({ stamp, receipt: callbackReceipt }))
    .output(z.boolean())
    .handler(({ context, input }) => {
      if (!context.relay || !sameSession(context.session, input.stamp) || context.lifetime.aborted)
        throw new ORPCError("FORBIDDEN");
      return context.relay.answer(input.stamp.operation, input.receipt);
    }),
  run: os
    .$context<PeerContext>()
    .input(z.strictObject({ stamp, command: peerRequest }))
    .output(eventIterator(peerEvent))
    .handler(async function* ({ context, input, signal }) {
      if (!sameSession(input.stamp, context.session)) throw new ORPCError("FORBIDDEN");
      const live = AbortSignal.any([
        context.lifetime,
        ...(input.command.kind === "watch" || input.command.kind === "media"
          ? []
          : [AbortSignal.timeout(peerDeadline(input.command))]),
        ...(signal ? [signal] : []),
      ]);
      try {
        for await (const result of context.host.execute(
          context.session,
          input.stamp.operation,
          input.command,
          live,
          context.lifetime,
        )) {
          live.throwIfAborted();
          yield { stamp: input.stamp, result };
        }
      } catch (error) {
        if (!live.aborted) context.failed?.(input.command.kind, error);
        if (error instanceof ORPCError) throw error;
        throw new ORPCError("SERVICE_UNAVAILABLE");
      }
    }),
};
export type PeerClient = RouterClient<typeof peerRouter>;
