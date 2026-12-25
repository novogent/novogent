import { memberEventAllowed } from "./room-copy-actions";
import { matchesCapture, receiveCapture, type CaptureSink } from "./recovery-stream";
import {
  blocks,
  MEDIA_BACKLOG,
  MediaBuffer,
  type MediaView,
  type MediaPort,
  type MediaSink,
  type MediaInput,
} from "./media";
import { LIVE_CLOSE as CLOSE } from "../schemas/computer";
import { MAX_RECORDING_BYTES } from "../schemas/voice";
import { abilityReply, type AbilityRequest } from "./ability-actions";
import { chatResult, turnOf, type ChatAction } from "./chat-actions";
import { chatEventSchema } from "../schemas/chat";
import type { ProfileAction } from "./profile-actions";
import type { SettingAction } from "./setting-actions";
import type { TurnMoment } from "./turn";
import type { ModelAction } from "./model-host";
import type { PickerAction } from "./model-picker";
import type { RosterAction } from "./filing";
import { toBot } from "../bot-record";
import type { SharedRosterBot } from "../schemas/roster";
import type { SnapshotAction } from "../files/snapshots";
import { Download, type FileQuery } from "../files/downloads";
import { transferAttachment, transferBytes } from "../files/attachments";
import type { Publication } from "./publication";
import type { ReplyFiles } from "./replies";
import { unavailable, type Invocation, type PluginAnswer } from "./callbacks";
import { randomUUID } from "node:crypto";

import {
  authoredSubmission,
  type Author,
  type DiscoveredHome,
  type workUsage,
} from "@novogent/hermes";
import { HERMES_MIN_VERSION } from "@novogent/hermes/install";
import { compareVersions } from "@novogent/installer";
import { captureRequestSchema, type CaptureRequest } from "@novogent/installer/backup";
import { createORPCClient, ORPCError } from "@orpc/client";
import { StandardRPCLink } from "@orpc/client/standard";
import { ClientPeer } from "@orpc/standard-server-peer";

import type { BudgetAction } from "./budget-actions";
import type { UsageWindow } from "../schemas/budget";
import type { BusyInput } from "../schemas/bots";
import { BindingError, type BoundProfile } from "./bindings";
import {
  PEER_CONCURRENCY,
  PEER_TIMEOUT_MS,
  peerDeadline,
  peerEvent,
  pluginEvent,
  presenceEvent,
  peerSessionSchema,
  sameSession,
  sameTarget,
  type PeerClient,
  type PeerRequest,
  type PeerResult,
  type PeerSession,
} from "./peer";

const destination = ({ profile, proof }: BoundProfile) => ({ name: profile.name, proof });

/**
 * How long after a person's message the computer it was sent to may act for them. The computer says
 * itself which turn runs, so this is the one end it cannot put off; it covers a queue and a long turn.
 */
const TURN_GRANT_MS = 12 * 60 * 60 * 1000;

interface TurnGrant {
  binding: string;
  sessions: Promise<string[]>;
  until: number;
  /** The chat's sessions once the computer named this message's turn as running there. */
  ran: string[] | null;
}

/** A socket is already authenticated at this boundary. Closing it invalidates every pending reply. */
export class RemoteHome {
  private readonly lifetime = new AbortController();
  private busyInput = false;
  private readonly turns = new Map<string, TurnGrant>();
  private active = 0;
  private capturing = false;
  readonly session: PeerSession;

  static connected(
    session: PeerSession,
    socket: Pick<
      WebSocket,
      "addEventListener" | "removeEventListener" | "send" | "readyState" | "close"
    >,
  ): RemoteHome {
    // oRPC can finish encoding a cancellation after revocation. Reject the pending calls
    // through the peer instead of throwing from its asynchronous abort listener.
    const peer = new ClientPeer((frame) => {
      if (home.signal.aborted || socket.readyState !== WebSocket.OPEN) return home.close();
      try {
        if (typeof frame === "string" || frame instanceof ArrayBuffer) socket.send(frame);
        else if (frame instanceof Uint8Array) socket.send(Uint8Array.from(frame));
        else socket.send(new Uint8Array(frame).slice());
      } catch {
        home.close();
      }
    });
    const link = new StandardRPCLink(
      {
        async call(request) {
          home.signal.throwIfAborted();
          const response = await peer.request(request);
          return { ...response, body: async () => response.body };
        },
      },
      { url: "http://orpc" },
    );
    const home: RemoteHome = new RemoteHome(session, createORPCClient(link), () => {
      peer.close({ reason: home.signal.reason });
      socket.close();
    });
    const receive = async (data: unknown) => {
      const frame = data instanceof Blob ? await data.arrayBuffer() : data;
      if (
        typeof frame !== "string" &&
        !(frame instanceof ArrayBuffer) &&
        !(frame instanceof Uint8Array)
      )
        return home.close();
      if (!home.signal.aborted) await peer.message(frame);
    };
    socket.addEventListener("message", (event) => {
      void receive(event.data).catch(() => home.close());
    });
    socket.addEventListener("close", () => home.close(), { once: true });
    return home;
  }

  constructor(
    session: PeerSession,
    private readonly client: PeerClient,
    private readonly shutdown: () => void,
  ) {
    const accepted = peerSessionSchema.safeParse(session);
    if (!accepted.success || compareVersions(accepted.data.hermes, HERMES_MIN_VERSION) < 0)
      throw new BindingError("incompatible");
    this.session = Object.freeze(accepted.data);
  }

  get signal(): AbortSignal {
    return this.lifetime.signal;
  }

  close() {
    if (this.signal.aborted) return;
    this.turns.clear();
    this.lifetime.abort(new BindingError("unreachable"));
    this.shutdown();
  }

  /** Each event can run once and only on this connection. */
  async listen(execute: (call: Invocation) => Promise<PluginAnswer>) {
    const ready = Promise.withResolvers<void>();
    const fail = () => {
      ready.reject(new BindingError("unreachable"));
      this.close();
    };
    this.signal.throwIfAborted();
    this.signal.addEventListener("abort", fail, { once: true });
    const timer = setTimeout(fail, PEER_TIMEOUT_MS);
    const stamp = { ...this.session, operation: randomUUID() };
    const receive = async () => {
      const events = await this.client.callbacks(stamp);
      let expected = 0;
      let active = 0;
      for await (const raw of events) {
        this.signal.throwIfAborted();
        const { stamp: received, event } = pluginEvent.parse(raw);
        if (!sameSession(this.session, received) || received.operation !== stamp.operation)
          throw new BindingError("mismatch");
        if (event.kind === "ready") {
          if (expected !== 0) throw new BindingError("duplicate");
          expected = 1;
          ready.resolve();
          continue;
        }
        if (event.order !== expected++ || active >= PEER_CONCURRENCY)
          throw new BindingError("mismatch");
        active++;
        const { order, invocation } = event;
        const settle = async () => {
          const answer = await execute(invocation).catch(unavailable);
          this.signal.throwIfAborted();
          await this.client.settle({
            stamp,
            receipt: { order, target: invocation.target, answer },
          });
        };
        void settle()
          .catch(fail)
          .finally(() => {
            active--;
          });
      }
    };
    void receive().then(fail, fail);
    try {
      await ready.promise;
    } finally {
      clearTimeout(timer);
      this.signal.removeEventListener("abort", fail);
    }
  }

  private async request(
    command: PeerRequest,
    operation: string,
    caller?: AbortSignal,
    download?: Download | CaptureSink,
  ): Promise<PeerResult> {
    // oRPC sends an abort frame for a cancelled call. Closing the transport already ends all
    // calls, and trying to send that frame after a disconnect rejects outside the caller.
    const wire = AbortSignal.any([
      AbortSignal.timeout(peerDeadline(command)),
      ...(caller ? [caller] : []),
    ]);
    const signal = AbortSignal.any([this.signal, wire]);
    if (signal.aborted || (this.active >= PEER_CONCURRENCY && command.kind !== "captureAck"))
      throw new BindingError("unreachable");
    this.active++;
    const cancelled = Promise.withResolvers<never>();
    const stop = () => cancelled.reject(new BindingError("unreachable"));
    signal.addEventListener("abort", stop, { once: true });
    try {
      return await Promise.race([
        this.receive(command, operation, wire, download),
        cancelled.promise,
      ]);
    } catch (error) {
      if (error instanceof BindingError) throw error;
      if (
        (command.kind === "archive" ||
          command.kind === "profile" ||
          command.kind === "chat" ||
          command.kind === "ability") &&
        error instanceof ORPCError &&
        (error.code === "CONFLICT" ||
          error.code === "PRECONDITION_FAILED" ||
          error.code === "BAD_REQUEST" ||
          error.code === "NOT_FOUND" ||
          error.code === "NOT_TAKEN" ||
          error.code === "BAD_GATEWAY" ||
          (command.kind === "ability" &&
            [
              "SKILL_FIXED",
              "SKILL_TAKEN",
              "SKILL_CHANGED",
              "SKILL_REFUSED",
              "NOT_UNDOABLE",
            ].includes(error.code)) ||
          error.code === "FORBIDDEN")
      )
        throw new ORPCError(
          error.code,
          error.code === "SKILL_REFUSED"
            ? { status: 422 }
            : error.code === "NOT_TAKEN" ||
                error.code.startsWith("SKILL_") ||
                error.code === "NOT_UNDOABLE"
              ? { status: 409 }
              : {},
        );
      throw new BindingError("unreachable");
    } finally {
      signal.removeEventListener("abort", stop);
      this.active--;
    }
  }

  private async receive(
    command: PeerRequest,
    operation: string,
    signal: AbortSignal,
    download?: Download | CaptureSink,
  ): Promise<PeerResult> {
    const events = await this.client.run(
      { stamp: { ...this.session, operation }, command },
      { signal },
    );
    let final: PeerResult | undefined;
    let started = false;
    for await (const raw of events) {
      this.signal.throwIfAborted();
      signal.throwIfAborted();
      const parsed = peerEvent.safeParse(raw);
      if (!parsed.success || final) throw new BindingError("mismatch");
      const { stamp, result } = parsed.data;
      if (!sameSession(this.session, stamp) || stamp.operation !== operation)
        throw new BindingError("mismatch");
      if (command.kind === "capture") {
        if (result.kind === "captureChunk" && typeof download === "function") {
          const offset = await download(result.part);
          await this.request(
            { kind: "captureAck", capture: operation, offset },
            randomUUID(),
            signal,
          );
          continue;
        }
        if (result.kind !== "capture") throw new BindingError("mismatch");
      } else if (command.kind === "captureAck") {
        if (
          result.kind !== "captureAck" ||
          result.capture !== command.capture ||
          result.offset !== command.offset
        )
          throw new BindingError("mismatch");
      } else if (command.kind === "recoveryMark") {
        if (result.kind !== "recoveryMark") throw new BindingError("mismatch");
      } else if (command.kind === "publish") {
        const ids = new Set(command.members.map(({ botId }) => botId));
        if (
          result.kind !== "publish" ||
          result.revision !== command.revision ||
          result.applied.failed.some((botId) => !ids.has(botId)) ||
          new Set(result.applied.failed).size !== result.applied.failed.length
        )
          throw new BindingError("mismatch");
      } else if (command.kind === "confirm") {
        if (result.kind !== "confirm") throw new BindingError("mismatch");
      } else if (command.kind === "pause") {
        if (result.kind !== "pause" || command.desired !== result.desired)
          throw new BindingError("mismatch");
      } else if (command.kind === "counts") {
        if (result.kind !== "counts") throw new BindingError("mismatch");
      } else if (command.kind === "probe") {
        if (result.kind !== "probe" || result.identity !== this.session.installation)
          throw new BindingError("mismatch");
      } else if (command.kind === "roster") {
        if (result.kind !== "roster" || result.roster.identity !== this.session.installation)
          throw new BindingError("mismatch");
      } else {
        if (!("target" in result) || !sameTarget(command.target, result.target))
          throw new BindingError("mismatch");
        if (
          result.kind === "chunk" &&
          (command.kind === "download" || command.kind === "chat" || command.kind === "ability") &&
          download instanceof Download
        ) {
          download.append(result.part);
          continue;
        }
        if (result.kind === "before" && command.kind === "set" && !started) {
          started = true;
          continue;
        }
        if (
          result.kind !== command.kind ||
          (result.kind === "set" && command.kind === "set" && result.mode !== command.mode) ||
          (result.kind === "receipt" &&
            command.kind === "receipt" &&
            result.write !== command.write)
        )
          throw new BindingError("mismatch");
      }
      final = result;
    }
    signal.throwIfAborted();
    if (!final || this.signal.aborted) throw new BindingError("unreachable");
    return final;
  }

  async followRoster(
    bots: BoundProfile[],
    since: ReadonlyMap<string, number>,
    signal: AbortSignal,
    emit: (bots: SharedRosterBot[]) => void,
  ) {
    const operation = randomUUID();
    const members = bots.map((bot) => {
      const start = since.get(bot.botId);
      if (start === undefined) throw new BindingError("changed");
      return { ...destination(bot), botId: bot.botId, bindingId: bot.bindingId, since: start };
    });
    const targets = new Map(bots.map((bot) => [bot.bindingId, bot]));
    const pending = new Map<string, SharedRosterBot>();
    let sequence = 0;
    const input = { stamp: { ...this.session, operation }, members };
    const events = await this.client.presence(input, { signal });
    for await (const raw of events) {
      this.signal.throwIfAborted();
      signal.throwIfAborted();
      const { stamp, frame } = presenceEvent.parse(raw);
      if (!sameSession(this.session, stamp) || stamp.operation !== operation)
        throw new BindingError("mismatch");
      if (frame.kind === "bot") {
        const member = targets.get(frame.bindingId);
        if (!member || pending.has(frame.bindingId)) throw new BindingError("mismatch");
        pending.set(frame.bindingId, {
          ...frame.state,
          bot: { ...toBot(member), section: frame.section },
        });
        continue;
      }
      if (frame.sequence !== sequence++ || pending.size !== targets.size)
        throw new BindingError("mismatch");
      emit([...pending.values()]);
      pending.clear();
    }
    throw new BindingError("unreachable");
  }

  async modelService(
    bot: BoundProfile,
    action: ModelAction,
    principal: string,
    signal: AbortSignal,
  ) {
    const reply = await this.request(
      { kind: "modelService", target: destination(bot), action, principal },
      randomUUID(),
      signal,
    );
    if (
      reply.kind !== "modelService" ||
      (reply.result.op !== action.op && reply.result.op !== "refused")
    )
      throw new BindingError("mismatch");
    return reply.result;
  }

  openMedia(bot: BoundProfile, view: MediaView, sink: MediaSink): MediaPort {
    const target = destination(bot);
    const channel = randomUUID();
    const stamp = { ...this.session, operation: channel };
    const controller = new AbortController();
    const wire = controller.signal;
    let ended = false;
    let ready = false;
    let incoming = 0;
    let outgoing = 0;
    let closing = false;
    const pending: MediaInput[] = [];
    const timer = setTimeout(() => end(CLOSE.dropped), PEER_TIMEOUT_MS);
    const lost = () => end(CLOSE.dropped);
    const end = (code: number) => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      pending.length = 0;
      this.signal.removeEventListener("abort", lost);
      if (!this.signal.aborted) controller.abort();
      sink.end(code);
    };
    this.signal.throwIfAborted();
    this.signal.addEventListener("abort", lost, { once: true });
    let sending = false;
    let queued = 0;
    const pump = async () => {
      if (sending || !ready || ended) return;
      sending = true;
      try {
        while (!ended) {
          const frame = pending.shift();
          if (!frame) break;
          if (frame.kind === "bytes") queued -= frame.data.length;
          const index = outgoing++;
          const result = await this.request(
            { kind: "mediaWrite", target, channel, index, frame },
            randomUUID(),
            wire,
          );
          if (result.kind !== "mediaWrite" || result.channel !== channel || result.index !== index)
            throw new BindingError("mismatch");
          if (frame.kind === "close") return end(1000);
        }
      } catch {
        end(CLOSE.dropped);
      } finally {
        sending = false;
      }
    };
    const read = async () => {
      const events = await this.client.run(
        { stamp, command: { kind: "media", target, view } },
        { signal: wire },
      );
      const buffer = new MediaBuffer(MAX_RECORDING_BYTES);
      for await (const raw of events) {
        if (ended || this.signal.aborted) return;
        const parsed = peerEvent.safeParse(raw);
        if (
          !parsed.success ||
          !sameSession(parsed.data.stamp, this.session) ||
          parsed.data.stamp.operation !== channel
        )
          throw new BindingError("mismatch");
        const { result } = parsed.data;
        if (
          result.kind !== "media" ||
          !sameTarget(target, result.target) ||
          result.index !== incoming++
        )
          throw new BindingError("mismatch");
        const { frame } = result;
        if (frame.kind === "closed") return end(frame.code);
        if (frame.kind === "ready") {
          if (ready) throw new BindingError("mismatch");
          ready = true;
          clearTimeout(timer);
          void pump();
          continue;
        }
        if (!ready) throw new BindingError("mismatch");
        if (closing) continue;
        if (frame.kind === "bytes") {
          const bytes = buffer.accept(frame);
          if (bytes) sink.send(bytes);
        } else {
          buffer.boundary();
          if (view.kind !== "voice") throw new BindingError("mismatch");
          sink.send(frame.message);
        }
      }
      end(CLOSE.dropped);
    };
    void read().catch(lost);
    return {
      write: (message) => {
        if (ended || closing) return;
        if (message instanceof Uint8Array) {
          for (const part of blocks(message)) {
            queued += part.data.length;
            pending.push(part);
          }
        } else pending.push({ kind: "voice", message });
        if (queued > MEDIA_BACKLOG || pending.length > 512) return end(1009);
        void pump();
      },
      close: (clean) => {
        if (ended || closing) return;
        closing = true;
        pending.length = 0;
        if (!ready || !clean) return end(CLOSE.dropped);
        pending.push({ kind: "close", clean });
        void pump();
      },
    };
  }

  async *followChat(bot: BoundProfile, topic: string | null, signal: AbortSignal, room?: string) {
    const target = destination(bot);
    const stamp = { ...this.session, operation: randomUUID() };
    this.signal.throwIfAborted();
    const events = await this.client.run(
      { stamp, command: { kind: "watch", target, topic, room } },
      { signal },
    );
    let data = new Download();
    for await (const raw of events) {
      this.signal.throwIfAborted();
      signal.throwIfAborted();
      const frame = peerEvent.safeParse(raw);
      if (
        !frame.success ||
        !sameSession(frame.data.stamp, this.session) ||
        frame.data.stamp.operation !== stamp.operation
      )
        throw new BindingError("mismatch");
      const { result } = frame.data;
      if (
        (result.kind !== "chunk" && result.kind !== "watch") ||
        !sameTarget(target, result.target)
      )
        throw new BindingError("mismatch");
      if (result.kind === "chunk") {
        data.append(result.part);
        continue;
      }
      if (result.topic !== topic || result.room !== room) throw new BindingError("mismatch");
      const event = chatEventSchema.safeParse(JSON.parse(data.complete(result.summary).toString()));
      if (
        !event.success ||
        event.data.type === "lookout" ||
        event.data.type === "carry" ||
        (room && !memberEventAllowed(event.data))
      )
        throw new BindingError("mismatch");
      data = new Download();
      yield event.data;
    }
    if (!room && !signal.aborted) throw new BindingError("unreachable");
  }

  async chat(bot: BoundProfile, request: ChatAction, operation: string, signal?: AbortSignal) {
    const turn = turnOf(request);
    const read = async () => {
      const data = new Download();
      const result = await this.request(
        { kind: "chat", target: destination(bot), request },
        operation,
        signal,
        data,
      );
      if (result.kind !== "chat" || Boolean(result.sessions.length) !== Boolean(turn))
        throw new BindingError("mismatch");
      const parsed = chatResult.safeParse(JSON.parse(data.complete(result.summary).toString()));
      if (
        !parsed.success ||
        parsed.data.kind !== request.kind ||
        parsed.data.result.op !== request.action.op
      )
        throw new BindingError("mismatch");
      return { value: parsed.data, sessions: result.sessions };
    };
    return turn ? this.withTurn(bot, turn.author, operation, read) : (await read()).value;
  }

  async ability(bot: BoundProfile, request: AbilityRequest, signal?: AbortSignal) {
    const target = destination(bot);
    const data = new Download(true);
    const summary = await transferBytes(Buffer.from(JSON.stringify(request)), {}, async (part) => {
      const result = await this.request(
        { kind: "ability", target, part },
        randomUUID(),
        signal,
        data,
      );
      if (result.kind !== "ability") throw new BindingError("mismatch");
      return result.receipt;
    });
    const reply = abilityReply.safeParse(JSON.parse(data.complete(summary).toString()));
    if (!reply.success || reply.data.kind !== request.kind) throw new BindingError("mismatch");
    return reply.data;
  }

  async profile(bot: BoundProfile, action: ProfileAction, signal?: AbortSignal) {
    const reply = await this.request(
      { kind: "profile", target: destination(bot), action },
      randomUUID(),
      signal,
    );
    if (reply.kind !== "profile" || reply.result.op !== action.op)
      throw new BindingError("mismatch");
    return reply.result;
  }

  async settings(bot: BoundProfile, action: SettingAction, signal?: AbortSignal) {
    const reply = await this.request(
      { kind: "settings", target: destination(bot), action },
      randomUUID(),
      signal,
    );
    if (
      reply.kind !== "settings" ||
      (reply.result.op !== action.op && reply.result.op !== "refused") ||
      (reply.result.op === "set" && (action.op !== "set" || reply.result.change.key !== action.key))
    )
      throw new BindingError("mismatch");
    return reply.result;
  }

  async picker(bot: BoundProfile, action: PickerAction, signal?: AbortSignal) {
    const reply = await this.request(
      { kind: "picker", target: destination(bot), action },
      randomUUID(),
      signal,
    );
    if (
      reply.kind !== "picker" ||
      (reply.result.op !== action.op && reply.result.op !== "unavailable")
    )
      throw new BindingError("mismatch");
    return reply.result;
  }

  async filing(bot: BoundProfile, action: RosterAction, signal?: AbortSignal) {
    const reply = await this.request(
      { kind: "filing", target: destination(bot), action },
      randomUUID(),
      signal,
    );
    if (reply.kind !== "filing" || reply.result.op !== action.op)
      throw new BindingError("mismatch");
    return reply.result;
  }

  async snapshot(bot: BoundProfile, action: SnapshotAction, signal?: AbortSignal) {
    const reply = await this.request(
      { kind: "snapshot", target: destination(bot), action },
      randomUUID(),
      signal,
    );
    if (reply.kind !== "snapshot" || reply.result.op !== action.op)
      throw new BindingError("mismatch");
    return reply.result;
  }

  async download(bot: BoundProfile, query: FileQuery, signal?: AbortSignal) {
    const data = new Download(query.door === "archive");
    const result = await this.request(
      { kind: "download", target: destination(bot), query },
      randomUUID(),
      signal,
      data,
    );
    if (result.kind !== "download") throw new BindingError("mismatch");
    return data.finish(query, result.summary);
  }

  async importProfile(
    bot: BoundProfile,
    bytes: Uint8Array,
    fields: { name: string; key: string; mode: "duplicate" | "import"; place?: string },
  ) {
    return transferBytes(bytes, fields, async (part) => {
      const result = await this.request(
        { kind: "archive", target: destination(bot), part },
        randomUUID(),
      );
      if (result.kind !== "archive") throw new BindingError("mismatch");
      return result.receipt;
    });
  }

  async upload(
    bot: BoundProfile,
    bytes: Uint8Array,
    fields: Parameters<typeof transferAttachment>[1],
    signal?: AbortSignal,
  ) {
    return transferAttachment(bytes, fields, async (part) => {
      const result = await this.request(
        { kind: "attach", target: destination(bot), part },
        randomUUID(),
        part.op === "discard" ? undefined : signal,
      );
      if (result.kind !== "attach") throw new BindingError("mismatch");
      return result.receipt;
    });
  }

  async cardRows(
    bot: BoundProfile,
    topic: string | null,
    callId: string,
    cursor: string | null = null,
  ) {
    const result = await this.request(
      { kind: "cardRows", target: destination(bot), topic, callId, cursor },
      randomUUID(),
    );
    if (
      result.kind !== "cardRows" ||
      result.topic !== topic ||
      result.callId !== callId ||
      result.cursor !== cursor
    )
      throw new BindingError("mismatch");
    return result.page;
  }

  /** Only a submission issued on this socket can prove a person's authority here. */
  async submit(
    bot: BoundProfile,
    author: Author,
    text: string,
    topic: string | null,
    options: { answer?: boolean; signal?: AbortSignal } = {},
  ) {
    const operation = randomUUID();
    return this.withTurn(bot, author, operation, async () => {
      const result = await this.request(
        {
          kind: "submit",
          target: destination(bot),
          author,
          text,
          topic,
          answer: options.answer ?? false,
        },
        operation,
        options.signal,
      );
      if (result.kind !== "submit") throw new BindingError("mismatch");
      return {
        sessions: result.stored ? [result.session, result.stored] : [result.session],
        value: { sessionId: result.session, admissionId: result.admission, queued: result.queued },
      };
    });
  }
  private async withTurn<T>(
    bot: BoundProfile,
    author: Author,
    operation: string,
    run: () => Promise<{ sessions: string[]; value: T }>,
  ) {
    const submission = authoredSubmission(author, operation);
    const sessions = Promise.withResolvers<string[]>();
    this.turns.set(submission, {
      binding: bot.bindingId,
      sessions: sessions.promise,
      until: Date.now() + TURN_GRANT_MS,
      ran: null,
    });
    if (this.turns.size > 512) {
      const oldest = this.turns.keys().next();
      if (!oldest.done) this.turns.delete(oldest.value);
    }
    try {
      const result = await run();
      sessions.resolve(result.sessions);
      return result.value;
    } catch (error) {
      if (this.turns.get(submission)?.sessions === sessions.promise) this.turns.delete(submission);
      sessions.resolve([]);
      throw error;
    }
  }

  async submission(bot: BoundProfile, session: string, at: TurnMoment = "running") {
    const result = await this.request(
      { kind: "turn", target: destination(bot), session, at },
      randomUUID(),
    );
    if (result.kind !== "turn" || result.session !== session) throw new BindingError("mismatch");
    if (!result.submission) return null;
    const grant = this.turns.get(result.submission);
    if (!grant || grant.binding !== bot.bindingId) return null;
    const sessions = await grant.sessions;
    // Read again: the grant may have ended while its session was on the way.
    if (!sessions.includes(session) || this.turns.get(result.submission) !== grant) return null;
    this.signal.throwIfAborted();
    if (Date.now() >= grant.until) {
      this.turns.delete(result.submission);
      return null;
    }
    if (typeof at === "object") return result.submission;
    grant.ran = sessions;
    // One turn runs in a chat at a time, so whichever ran there before has ended. A message still
    // queued behind this one never ran and keeps its grant.
    for (const [submission, other] of this.turns)
      if (
        other !== grant &&
        other.binding === grant.binding &&
        other.ran?.some((id) => sessions.includes(id))
      )
        this.turns.delete(submission);
    return result.submission;
  }

  replyFiles(bot: BoundProfile): ReplyFiles {
    const target = destination(bot);
    return {
      shown: async (text) => {
        const result = await this.request({ kind: "shown", target, text }, randomUUID());
        if (result.kind !== "shown") throw new BindingError("mismatch");
        return { text: result.text, unserved: result.unserved };
      },
      shows: async (file) => {
        const result = await this.request({ kind: "shows", target, file }, randomUUID());
        if (result.kind !== "shows") throw new BindingError("mismatch");
        return result.visible;
      },
      page: async (file) => {
        const result = await this.request({ kind: "page", target, file }, randomUUID());
        if (result.kind !== "page") throw new BindingError("mismatch");
        return result.text;
      },
    };
  }

  async confirm(signal: AbortSignal, admitted: boolean) {
    const reply = await this.request({ kind: "confirm", admitted }, randomUUID(), signal);
    if (reply.kind !== "confirm" || reply.admitted !== admitted) throw new BindingError("mismatch");
  }

  async recoveryMark(signal: AbortSignal): Promise<string> {
    const reply = await this.request({ kind: "recoveryMark" }, randomUUID(), signal);
    if (reply.kind !== "recoveryMark") throw new BindingError("mismatch");
    return reply.mark;
  }

  async capture(request: CaptureRequest, file: string, signal: AbortSignal): Promise<void> {
    if (this.capturing) throw new BindingError("duplicate");
    const parsed = captureRequestSchema.safeParse(request);
    if (!parsed.success || !matchesCapture(this.session, parsed.data))
      throw new BindingError("mismatch");
    this.capturing = true;
    try {
      await receiveCapture(file, AbortSignal.any([signal, this.signal]), async (write) => {
        const reply = await this.request(
          { kind: "capture", request: parsed.data },
          randomUUID(),
          signal,
          write,
        );
        if (reply.kind !== "capture") throw new BindingError("mismatch");
        return reply;
      });
    } finally {
      this.capturing = false;
    }
  }

  async budget(bot: BoundProfile, action: BudgetAction) {
    const reply = await this.request(
      { kind: "budget", target: destination(bot), action },
      randomUUID(),
    );
    if (reply.kind !== "budget" || reply.result.op !== action.op)
      throw new BindingError("mismatch");
    return reply.result;
  }

  async spend(bot: BoundProfile) {
    const reply = await this.request({ kind: "spend", target: destination(bot) }, randomUUID());
    if (reply.kind !== "spend") throw new BindingError("mismatch");
    return reply.value;
  }

  async usage(bot: BoundProfile, days: UsageWindow) {
    const reply = await this.request(
      { kind: "usage", target: destination(bot), days },
      randomUUID(),
    );
    if (reply.kind !== "usage" || reply.days !== days) throw new BindingError("mismatch");
    return reply.value;
  }

  async work(bot: BoundProfile, query: workUsage.WorkPageQuery) {
    const reply = await this.request(
      { kind: "work", target: destination(bot), since: query.since, offset: query.offset },
      randomUUID(),
    );
    if (reply.kind !== "work" || reply.since !== query.since || reply.offset !== query.offset)
      throw new BindingError("mismatch");
    return reply.page;
  }

  async reconcilePause(desired: boolean | null) {
    const reply = await this.request({ kind: "pause", desired }, randomUUID());
    if (reply.kind !== "pause") throw new BindingError("mismatch");
    return reply.observed;
  }

  async conversationCounts() {
    const reply = await this.request({ kind: "counts" }, randomUUID());
    if (reply.kind !== "counts") throw new BindingError("mismatch");
    return { total: reply.total, byBot: reply.byBot };
  }

  async probe(signal: AbortSignal) {
    const reply = await this.request({ kind: "probe" }, randomUUID(), signal);
    if (reply.kind !== "probe") throw new BindingError("mismatch");
    return reply.capabilities;
  }

  async publish(value: Publication) {
    const reply = await this.request(value, randomUUID());
    if (reply.kind !== "publish") throw new BindingError("mismatch");
    return reply.applied;
  }

  async discover(expectedNames: readonly string[] = []): Promise<DiscoveredHome> {
    const reply = await this.request(
      { kind: "roster", expected: [...expectedNames] },
      randomUUID(),
    );
    if (reply.kind !== "roster") throw new BindingError("mismatch");
    this.busyInput = reply.capabilities.includes("busyInput");
    return reply.roster;
  }

  async readBusyInput(bot: BoundProfile, signal?: AbortSignal) {
    if (!this.busyInput) throw new BindingError("unsupported");
    const result = await this.request(
      { kind: "read", target: destination(bot) },
      randomUUID(),
      signal,
    );
    if (result.kind !== "read") throw new BindingError("mismatch");
    return result.mode;
  }

  async setBusyInput(bot: BoundProfile, mode: BusyInput, operation: string, signal?: AbortSignal) {
    if (!this.busyInput) throw new BindingError("unsupported");
    const result = await this.request(
      { kind: "set", target: destination(bot), mode },
      operation,
      signal,
    );
    if (result.kind !== "set") throw new BindingError("mismatch");
  }

  async receipt(bot: BoundProfile, write: string, signal?: AbortSignal) {
    const result = await this.request(
      { kind: "receipt", target: destination(bot), write },
      randomUUID(),
      signal,
    );
    if (result.kind !== "receipt") throw new BindingError("mismatch");
    return result.mode;
  }
}
