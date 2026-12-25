import { randomUUID } from "node:crypto";

import type { Database } from "@novogent/db";
import { notificationDevice, notificationProgress } from "@novogent/db/schema/notifications";
import { eq, inArray } from "drizzle-orm";

import type { RunningReply } from "../live/running-reply";
import type { ReplyMoment } from "../live/watch";
import type { NoteFact } from "../schemas/notifications";
import type { PersonSetting } from "./calls";
import type { ComposeNote } from "./notifier";
import type { PushOptions } from "./web-push";

type Device = typeof notificationDevice.$inferSelect;

/** A reply is worth a line on a lock screen once it has run this long. */
export const LONG_MS = 60_000;
/** A phone is woken for a change at most this often. */
export const CHANGE_MS = 30_000;
/** The present state goes out again this often, because a phone takes a line it hears no more of away. */
export const AGAIN_MS = 10 * 60_000;
/** A chat that opens again tells the reply from its start; one update carries all of it. */
const SETTLE_MS = 1_000;
/** A state older than the next one is worth nothing. An end is, until the phone would forget by itself. */
const TTL_S = { state: 10 * 60, end: 30 * 60 };

type Working = Extract<NoteFact, { kind: "working" }>;

/** What the notifier lends, so progress goes by its rules of who hears what. */
export interface ProgressHost {
  db: Database;
  now: () => number;
  /** Runs `run` once after `ms`; returns how to call it off. */
  later: (run: () => void, ms: number) => () => void;
  /** Each person who hears `fact`, with their devices that do. */
  listenersOf: (fact: NoteFact) => Promise<Map<string, string[]>>;
  hears: (userId: string, fact: NoteFact) => Promise<boolean>;
  settingOf: (userId: string) => Promise<PersonSetting>;
  compose: ComposeNote;
  /** The name of the fact's line on a device, and the page it opens. */
  placeOf: (fact: NoteFact) => { tag: string; href: string };
  send: (device: Device, payload: string, options: PushOptions) => Promise<void>;
  failed: () => void;
}

/** The replies of one conversation, which writes one at a time and has one line on a phone. */
interface Job {
  about: Pick<Working, "botId" | "botName" | "session" | "topic">;
  reply: RunningReply | null;
  /** Its chat cannot be read, so nothing is said about it until it can. */
  lost: boolean;
  /** The devices that show it. */
  told: Set<string>;
  /** Rises with every update, also across a restart, so a phone drops one that arrives late. */
  seq: number;
  sentAt: number;
  sending: boolean;
  timer: { due: number; callOff: () => void } | null;
}

/**
 * The progress of long replies on the lock screens of the phones that can draw it: one quiet line
 * for each running reply, replaced as the reply moves on and taken away when it ends. It never says
 * that work finished; the reply's own note does. Everything here lives in memory: after a restart
 * the present state goes out again, and a line nobody renews leaves the phone by itself.
 */
export class Progress {
  private readonly jobs = new Map<string, Job>();
  private stopped = false;

  constructor(private readonly host: ProgressHost) {}

  stop(): void {
    this.stopped = true;
    this.forget();
  }

  /** Lets go of every reply, as the watcher ends. */
  forget(): void {
    for (const job of this.jobs.values()) job.timer?.callOff();
    this.jobs.clear();
  }

  follow({ reply, lost, ...about }: ReplyMoment): void {
    if (this.stopped) return;
    const key = JSON.stringify([about.botId, about.topic ?? null, about.session ?? null]);
    let job = this.jobs.get(key);
    if (!job) {
      if (!reply || lost) return;
      job = {
        about,
        reply,
        lost: false,
        told: new Set(),
        seq: 0,
        sentAt: Number.NEGATIVE_INFINITY,
        sending: false,
        timer: null,
      };
      this.jobs.set(key, job);
    }
    job.about = about;
    job.reply = reply;
    job.lost = lost ?? false;
    this.plan(key, job);
  }

  /** Decides when the job is told next; while an update is on its way, that is decided after it. */
  private plan(key: string, job: Job): void {
    if (job.sending) return;
    if (job.lost) return this.callOff(job);
    if (job.reply)
      return this.runAt(
        key,
        job,
        Math.max(
          this.host.now() + SETTLE_MS,
          // A line that still tells of an earlier reply moves on to this one without the wait.
          job.told.size > 0 ? 0 : job.reply.startedAt + LONG_MS,
          job.sentAt + CHANGE_MS,
        ),
      );
    this.callOff(job);
    if (job.told.size > 0) this.run(key, job);
    else this.jobs.delete(key);
  }

  private callOff(job: Job): void {
    job.timer?.callOff();
    job.timer = null;
  }

  private runAt(key: string, job: Job, due: number): void {
    if (job.timer && job.timer.due <= due) return;
    this.callOff(job);
    const callOff = this.host.later(() => this.run(key, job), due - this.host.now());
    job.timer = { due, callOff };
  }

  private run(key: string, job: Job): void {
    this.callOff(job);
    job.sending = true;
    const { reply } = job;
    void this.tell(job, reply)
      .catch(() => this.host.failed())
      .finally(() => {
        job.sending = false;
        job.sentAt = this.host.now();
        // Another watcher may have begun meanwhile, with a job of its own under this name.
        if (this.stopped || this.jobs.get(key) !== job) return;
        if (!reply && !job.reply) this.jobs.delete(key);
        else if (job.lost || job.reply !== reply) this.plan(key, job);
        else this.runAt(key, job, job.sentAt + AGAIN_MS);
      });
  }

  /** Sends the state as it stands to everyone who hears it, and an end to whoever no longer does. */
  private async tell(job: Job, reply: RunningReply | null): Promise<void> {
    job.seq = Math.max(this.host.now(), job.seq + 1);
    const updates = reply ? await this.updates(job, reply) : new Map<string, () => Promise<void>>();
    const before = [...job.told].filter((id) => !updates.has(id));
    job.told = new Set(updates.keys());
    const { tag } = this.host.placeOf(this.factOf(job, null));
    const ends = (await this.phones(before)).map((device) =>
      this.send(device, { job: tag, seq: job.seq, ended: true }, TTL_S.end),
    );
    await Promise.all([...ends, ...Array.from(updates.values(), (send) => send())]);
  }

  private factOf(job: Job, reply: RunningReply | null): Working {
    return {
      kind: "working",
      ...job.about,
      ...(reply?.by ? { forUser: reply.by } : {}),
      done: reply?.done ?? 0,
      total: reply?.total ?? 0,
      step: reply?.step ?? null,
      waiting: (reply?.asks.length ?? 0) > 0,
    };
  }

  /** The update for each phone, by its device id, ready to be sent. */
  private async updates(job: Job, reply: RunningReply): Promise<Map<string, () => Promise<void>>> {
    const fact = this.factOf(job, reply);
    const { tag, href } = this.host.placeOf(fact);
    const out = new Map<string, () => Promise<void>>();
    for (const [userId, ids] of await this.host.listenersOf(fact)) {
      const phones = await this.phones(ids);
      if (phones.length === 0 || !(await this.host.hears(userId, fact))) continue;
      const { hideContent } = await this.host.settingOf(userId);
      for (const device of phones) {
        const [note, locked] = await Promise.all([
          this.host.compose(fact, device.language, { hideContent }),
          this.host.compose(fact, device.language, { hideContent: true }),
        ]);
        if (!note || !locked) continue;
        const state = {
          job: tag,
          seq: job.seq,
          title: note.title,
          body: note.body,
          // For a locked phone whose own setting hides what notes say.
          locked: locked.body,
          done: reply.done,
          total: reply.total,
          startedAt: reply.startedAt,
          href,
          bot: job.about.botId,
          ...(job.about.topic ? { topic: job.about.topic } : {}),
          stop: note.actions?.find(({ id }) => id === "stop")?.label ?? "",
        };
        out.set(device.id, () => this.send(device, state, TTL_S.state));
      }
    }
    return out;
  }

  /** Those of the devices that said they show progress. */
  private async phones(ids: readonly string[]): Promise<Device[]> {
    if (ids.length === 0) return [];
    const rows = await this.host.db
      .select({ device: notificationDevice })
      .from(notificationDevice)
      .innerJoin(notificationProgress, eq(notificationProgress.deviceId, notificationDevice.id))
      .where(inArray(notificationDevice.id, [...ids]));
    return rows.map((row) => row.device);
  }

  /**
   * The device's id stands inside `progress` and not beside it, as a note's does: the phone's
   * reader of notes passes over a push that names no device, and the reader of progress takes it.
   */
  private send(
    device: Device,
    state: { job: string; seq: number } & Record<string, unknown>,
    ttl: number,
  ): Promise<void> {
    const payload = JSON.stringify({ id: randomUUID(), progress: { device: device.id, ...state } });
    // A step can wait until the phone wakes by itself. A line that is over should go at once.
    return this.host.send(device, payload, { ttl, urgency: state.ended ? "high" : "normal" });
  }
}
