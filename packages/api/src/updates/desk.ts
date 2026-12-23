import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor } from "@novogent/db/audit";
import { auditEntry } from "@novogent/db/schema/company";
import type { Language } from "@novogent/i18n/catalog";
import {
  CHANNEL_URL,
  ChannelError,
  compareReleases,
  endedRun,
  installedBuild,
  isDue,
  isNewer,
  MAX_ENVELOPE_BYTES,
  newReleaseState,
  noteRelease,
  openRelease,
  planRelease,
  readChannel,
  readHermes,
  readReleaseState,
  readRun,
  RELEASE_KEYS,
  ReleaseRefused,
  runs,
  startRelease,
  updateWay,
  writeReleaseState,
  type Built,
  type CheckProblem,
  type Fetch,
  type Plan,
  type ReleaseManifest,
  type ReleaseState,
  type UpdateWay,
} from "@novogent/installer/release";
import { layoutOf, readInstallation } from "@novogent/installer";
import { and, eq } from "drizzle-orm";

import { NOVOGENT_UPDATE, type NovogentUpdates, type UpdateChange } from "../schemas/updates";
import { NOVOGENT_VERSION } from "../version";
import type { UpdateNews } from "./tell";

// Novogent's own updates on this installation. Code decides everything here: a release counts only
// by its signature, and what a Bot may do is what an owner may press, on that one release.

/** The change log's record of decisions; an update's end is recorded under the update's own id. */
const INSTALLATION = "installation";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const TICK_MS = MINUTE;
const CHECK_EVERY_MS = 6 * HOUR;
/** After a check that got no answer. */
const CHECK_AGAIN_MS = HOUR;
/** After an update that found a backup or a restore running. */
const BUSY_AGAIN_MS = 10 * MINUTE;
/** Without a genuine answer for this long, or with a signature older than that, owners are told. */
const UNREACHED_MS = 14 * DAY;
const OLD_SIGNATURE_MS = 120 * DAY;
const HERMES_KEPT_MS = 10 * MINUTE;
const KEPT_TOLD = 40;

export interface UpdateSource {
  db: Database;
  /** `NOVOGENT_HOME`; absent in development. */
  home: string | undefined;
  /** Whether some Bot of any workspace here is in the middle of a turn. */
  working: () => Promise<boolean>;
  /** Whether Hermes's own update runs, which this one waits for. */
  hermesUpdating: () => boolean;
  /** Tells every owner; null when nobody could be told yet. */
  tell: (news: UpdateNews, language: Language) => Promise<string[] | null>;
  /** Takes messages back that no longer hold. */
  withdraw: (cards: readonly string[]) => Promise<void>;
  log: (line: string) => void;
}

/** What tests replace; an installation's own are fixed in code and never read from a setting. */
export interface UpdateParts {
  keys: readonly string[];
  fetcher?: Fetch;
  now: () => number;
  start: typeof startRelease;
  way: (home: string | undefined) => UpdateWay | "workspace";
  readHermes: typeof readHermes;
}

/** Why a press in Settings was not taken. */
export class UpdateRefused extends Error {
  override name = "UpdateRefused";
}

const iso = (at: number) => new Date(at).toISOString();
const buildOf = (release: Pick<ReleaseManifest, "version" | "builtAt">) =>
  `${release.version}@${release.builtAt}`;

export class UpdateDesk {
  private readonly parts: UpdateParts;
  /** Spreads the installations' checks, which would otherwise follow the hour a release came out. */
  private readonly jitter = Math.floor(Math.random() * 20 * MINUTE);
  private timer: NodeJS.Timeout | null = null;
  private last: Promise<unknown> = Promise.resolve();
  private hermes: { at: number; version: string | null; shared: boolean } | null = null;
  /** A development checkout or an image without a folder keeps what it saw in memory. */
  private memory: ReleaseState | null = null;

  constructor(
    private readonly source: UpdateSource,
    parts: Partial<UpdateParts> = {},
  ) {
    this.parts = {
      keys: RELEASE_KEYS,
      now: Date.now,
      start: startRelease,
      way: updateWay,
      readHermes,
      ...parts,
    };
  }

  /** Looks after updates until `stop`; nothing runs while no key is built in. */
  start(): void {
    if (this.parts.keys.length === 0 || this.timer) return;
    const way = this.parts.way(this.source.home);
    if (way === "workspace" || way === "development") return;
    const next = () => {
      this.timer = setTimeout(() => {
        void this.tick()
          .catch((error: unknown) => this.source.log(`Novogent update: ${String(error)}`))
          .finally(() => this.timer && next());
      }, TICK_MS);
      this.timer.unref();
    };
    next();
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** One thing at a time: a check, a press and the timer all read and write one record. */
  private serial<T>(work: () => Promise<T>): Promise<T> {
    const result = this.last.then(work, work);
    this.last = result.catch(() => undefined);
    return result;
  }

  private read(): ReleaseState {
    const { home } = this.source;
    return home ? readReleaseState(home) : (this.memory ??= newReleaseState());
  }

  private write(state: ReleaseState): ReleaseState {
    if (this.source.home) writeReleaseState(this.source.home, state);
    else this.memory = state;
    return state;
  }

  private installed(): Built {
    const { home } = this.source;
    const build = home ? installedBuild(layoutOf(home)) : null;
    return build ?? { version: NOVOGENT_VERSION, builtAt: null };
  }

  private language(): Language {
    const { home } = this.source;
    return (home && readInstallation(layoutOf(home))?.language) || "en";
  }

  /** The release seen last, its signature checked again; null when none holds. */
  private release(state: ReleaseState): ReleaseManifest | null {
    if (!state.envelope) return null;
    try {
      return openRelease(state.envelope, this.parts.keys);
    } catch {
      return null;
    }
  }

  private async plan(state: ReleaseState, release: ReleaseManifest): Promise<Plan | null> {
    const { home } = this.source;
    const way = this.parts.way(home);
    const installed = this.installed();
    if (way === "workspace" || !isNewer(release, installed)) return null;
    const now = this.parts.now();
    if (home && way === "here" && (!this.hermes || now - this.hermes.at > HERMES_KEPT_MS))
      this.hermes = { at: now, ...(await this.parts.readHermes(home)) };
    const last = home ? endedRun(home) : null;
    return planRelease(
      release,
      state,
      {
        installed,
        way,
        hermes: this.hermes?.version ?? null,
        hermesShared: this.hermes?.shared ?? false,
        takenBack:
          last !== null &&
          last.end.problem === null &&
          buildOf({ version: last.to.version, builtAt: last.to.builtAt ?? "" }) ===
            buildOf(release),
      },
      now,
    );
  }

  /** What the timer does each minute: the last run's end, a check, what people are told, an install. */
  tick(): Promise<void> {
    return this.serial(async () => {
      const { home } = this.source;
      let state = this.read();
      if (home) {
        const run = readRun(home);
        if (run && runs(run)) return;
        state = await this.settle(state);
      }
      const now = this.parts.now();
      const wait = state.checked?.problem === "unreachable" ? CHECK_AGAIN_MS : CHECK_EVERY_MS;
      if (!state.checked || now >= Date.parse(state.checked.at) + wait + this.jitter)
        state = await this.ask(state);
      state = await this.tellQuiet(state);
      const release = this.release(state);
      const plan = release && (await this.plan(state, release));
      if (!release || !plan) return;
      state = await this.tellWaiting(state, release, plan);
      if (!home || plan.from === null || now < plan.from || this.source.hermesUpdating()) return;
      const before = endedRun(home)?.end;
      if (before?.problem === "busy" && now - Date.parse(before.at) < BUSY_AGAIN_MS) return;
      if (!isDue(plan, await this.source.working(), now)) return;
      this.source.log(`Novogent update: installing ${release.version}`);
      await this.parts.start(home, release, null);
    });
  }

  /** Asks the channel once and keeps a genuine release that is not older than one seen before. */
  private async ask(state: ReleaseState): Promise<ReleaseState> {
    const now = this.parts.now();
    const checked = (problem: CheckProblem | null) => ({ at: iso(now), problem });
    try {
      const envelope = await readChannel(CHANNEL_URL, MAX_ENVELOPE_BYTES, this.parts.fetcher);
      const release = openRelease(envelope, this.parts.keys);
      const seen = this.release(state);
      if (seen && compareReleases(release, seen) < 0)
        return this.write({ ...state, checked: checked("older") });
      const same = seen !== null && buildOf(release) === buildOf(seen);
      const next = noteRelease(state, envelope, release, same, this.installed(), now);
      if (seen && !same)
        await this.takeBack(next, buildOf(seen), ["will", "new", "needs", "failed", "stopped"]);
      return this.write({ ...next, checked: checked(null), goodAt: iso(now) });
    } catch (error) {
      if (!(error instanceof ChannelError || error instanceof ReleaseRefused)) throw error;
      const problem: CheckProblem =
        error instanceof ChannelError
          ? error.reason === "unreachable"
            ? "unreachable"
            : "refused"
          : error.reason === "tooNew"
            ? "tooNew"
            : "refused";
      this.source.log(`Novogent update: ${error.message}`);
      return this.write({
        ...state,
        checked: checked(problem),
        // From here on the two weeks count, also on a server that never got an answer.
        goodAt: state.goodAt ?? iso(now),
      });
    }
  }

  /** Tells once under `key`; null when nobody could be told, which the next tick tries again. */
  private async tellOnce(
    state: ReleaseState,
    key: string,
    news: UpdateNews,
  ): Promise<ReleaseState> {
    if (state.told[key]) return state;
    let cards: string[] | null = null;
    try {
      cards = await this.source.tell(news, this.language());
    } catch (error) {
      this.source.log(`Novogent update: nobody was told: ${String(error)}`);
    }
    if (!cards) return state;
    const told = Object.entries({ ...state.told, [key]: cards }).slice(-KEPT_TOLD);
    return this.write({ ...state, told: Object.fromEntries(told) });
  }

  /** Closes the messages about `build` of these kinds; that they were told stays on record. */
  private async takeBack(state: ReleaseState, build: string, kinds: string[]): Promise<void> {
    const cards = kinds.flatMap((kind) => state.told[`${kind}:${build}`] ?? []);
    if (cards.length > 0)
      await this.source
        .withdraw(cards)
        .catch((error: unknown) => this.source.log(`Novogent update: ${String(error)}`));
  }

  /** The message that named a time which an owner has just changed; Settings shows the new one. */
  private async takeBackAnnounced(state: ReleaseState): Promise<void> {
    const release = this.release(state);
    if (release) await this.takeBack(state, buildOf(release), ["will"]);
  }

  private async tellWaiting(
    state: ReleaseState,
    release: ReleaseManifest,
    plan: Plan,
  ): Promise<ReleaseState> {
    const { version, notes, minHermes } = release;
    const build = buildOf(release);
    const security = plan.urgency !== "ordinary";
    if (plan.hold === null && plan.from !== null && plan.latest !== null)
      return this.tellOnce(state, `will:${build}`, {
        kind: "will",
        version,
        from: plan.from,
        latest: plan.latest,
        notes,
      });
    if (plan.hold === "ordinary")
      return this.tellOnce(state, `new:${build}`, { kind: "new", version, notes });
    // The owner who switched it off after being told, went back, or read of a failure knows.
    if (plan.hold === "takenBack" || plan.hold === "failed") return state;
    if (plan.hold === "off" && state.told[`will:${build}`]) return state;
    const way = this.parts.way(this.source.home);
    const why =
      plan.hold !== "way"
        ? plan.hold
        : way === "app" || way === "noService" || way === "container"
          ? way
          : null;
    return why
      ? this.tellOnce(state, `needs:${build}`, { kind: "needs", version, why, minHermes, security })
      : state;
  }

  private quiet(state: ReleaseState): NovogentUpdates["quiet"] {
    const now = this.parts.now();
    if (state.goodAt && state.checked?.problem && now - Date.parse(state.goodAt) > UNREACHED_MS)
      return "unreached";
    const release = this.release(state);
    return release && now - Date.parse(release.issuedAt) > OLD_SIGNATURE_MS ? "old" : null;
  }

  private async tellQuiet(state: ReleaseState): Promise<ReleaseState> {
    if (this.quiet(state)) return this.tellOnce(state, "quiet", { kind: "quiet" });
    if (!state.told.quiet) return state;
    const { quiet, ...told } = state.told;
    await this.source.withdraw(quiet ?? []).catch(() => undefined);
    return this.write({ ...state, told });
  }

  /**
   * Records and tells how the last update ended, once, also when the server that started it is
   * gone: the record of the updating process says it, or what runs now does.
   */
  private async settle(state: ReleaseState): Promise<ReleaseState> {
    const { home } = this.source;
    const run = home ? endedRun(home) : null;
    if (!run || state.settledRun === run.id) return state;
    const { problem } = run.end;
    if (problem === "busy") return this.write({ ...state, settledRun: run.id });
    const versions = { version: run.to.version, from: run.from.version };
    await this.record(
      run.by ?? { kind: "system", id: null },
      { kind: problem ? "failed" : "installed", ...versions },
      run.id,
    );
    const build = buildOf({ version: run.to.version, builtAt: run.to.builtAt ?? "" });
    const release = this.release(state);
    const current = release !== null && buildOf(release) === build;
    let next = state;
    if (problem) {
      if (current && !state.failed.includes(run.end.at))
        next = this.write({ ...state, failed: [...state.failed, run.end.at] });
      const plan = release && current ? await this.plan(next, release) : null;
      const again = plan?.hold === null;
      // The first failure said that it tries again; that it stopped is news of its own, and an open
      // card with the same title would swallow it.
      const key = `${again ? "failed" : "stopped"}:${build}`;
      if (!again) await this.takeBack(next, build, ["will", "failed"]);
      next = await this.tellOnce(next, key, { kind: "failed", ...versions, again });
      if (!next.told[key]) return next;
    } else {
      next = await this.tellOnce(next, `done:${build}`, { kind: "done", ...versions });
      if (!next.told[`done:${build}`]) return next;
      await this.takeBack(next, build, ["will", "new", "needs", "failed", "stopped"]);
      next = { ...next, securityAt: null, urgentAt: null, postponedUntil: null, failed: [] };
    }
    return this.write({ ...next, settledRun: run.id });
  }

  /** Writes the change log; an update's end only once, however often its end is read. */
  private async record(actor: Actor, change: UpdateChange, id = INSTALLATION): Promise<void> {
    await this.source.db.transaction(
      async (tx) => {
        if (id !== INSTALLATION) {
          const [written] = await tx
            .select({ id: auditEntry.id })
            .from(auditEntry)
            .where(and(eq(auditEntry.subject, NOVOGENT_UPDATE), eq(auditEntry.subjectId, id)))
            .limit(1);
          if (written) return;
        }
        await recordChange(tx, {
          actor,
          at: await entryMoment(tx),
          subject: NOVOGENT_UPDATE,
          subjectId: id,
          before: null,
          after: change,
          undoes: null,
        });
      },
      { behavior: "immediate" },
    );
  }

  /** Asks the channel now, as the owner pressed. */
  check(): Promise<NovogentUpdates> {
    return this.serial(async () => {
      if (this.parts.keys.length === 0 || this.parts.way(this.source.home) === "workspace")
        throw new UpdateRefused("Automatic updates are not set up here.");
      await this.ask(this.read());
      this.hermes = null;
      return this.view();
    });
  }

  /** Turns the automatic installation of security updates on or off. */
  setAutomatic(actor: Actor, on: boolean): Promise<NovogentUpdates> {
    return this.serial(async () => {
      this.ours();
      const state = this.read();
      if (state.automatic !== on) {
        this.write({ ...state, automatic: on });
        if (!on) await this.takeBackAnnounced(state);
        await this.record(actor, { kind: "automatic", on });
      }
      return this.view();
    });
  }

  /** Puts the waiting security update off by a day, as far as its bound allows. */
  postpone(actor: Actor): Promise<NovogentUpdates> {
    return this.serial(async () => {
      this.ours();
      const state = this.read();
      const release = this.release(state);
      const plan = release && (await this.plan(state, release));
      if (!release || !plan?.postponeTo || this.running())
        throw new UpdateRefused("No update waits that can be put off any longer.");
      this.write({ ...state, postponedUntil: iso(plan.postponeTo) });
      await this.takeBackAnnounced(state);
      await this.record(actor, {
        kind: "postponed",
        version: release.version,
        until: plan.postponeTo,
      });
      return this.view();
    });
  }

  /** Installs the waiting release now, security update or not, without waiting for the Bots. */
  install(actor: Actor): Promise<NovogentUpdates> {
    return this.serial(async () => {
      const home = this.ours();
      this.hermes = null;
      const state = this.read();
      const release = this.release(state);
      const plan = release && (await this.plan(state, release));
      if (!release || !plan || plan.hold === "way" || plan.hold === "hermes")
        throw new UpdateRefused("No update waits that can be installed here.");
      if (this.running() || this.source.hermesUpdating())
        throw new UpdateRefused("Another update is running.");
      const run = await this.parts.start(home, release, actor.kind === "system" ? null : actor);
      if (!run) throw new UpdateRefused("Another update is running.");
      await this.record(actor, { kind: "asked", version: release.version });
      return this.view();
    });
  }

  /** The folder of an installation whose updates this server looks after. */
  private ours(): string {
    const { home } = this.source;
    if (!home || this.parts.way(home) === "workspace" || this.parts.keys.length === 0)
      throw new UpdateRefused("Automatic updates are not set up here.");
    return home;
  }

  private running() {
    const run = this.source.home ? readRun(this.source.home) : null;
    return run && runs(run) ? run : null;
  }

  /** What Settings, Server shows. */
  async view(): Promise<NovogentUpdates> {
    const { home } = this.source;
    const way = this.parts.way(home);
    const state = this.read();
    const setUp = this.parts.keys.length > 0;
    const release = setUp && way !== "workspace" ? this.release(state) : null;
    const plan = release && (await this.plan(state, release));
    const running = this.running();
    const last = home && way !== "workspace" ? endedRun(home) : null;
    return {
      setUp,
      way,
      version: this.installed().version,
      automatic: state.automatic,
      checkedAt: state.checked ? Date.parse(state.checked.at) : null,
      problem: state.checked?.problem ?? null,
      quiet: setUp ? this.quiet(state) : null,
      waiting:
        release && plan
          ? {
              version: release.version,
              urgency: plan.urgency,
              notes: release.notes,
              minHermes: release.minHermes,
              hold: plan.hold,
              from: plan.from,
              latest: plan.latest,
              postponed:
                state.postponedUntil !== null &&
                plan.from !== null &&
                Date.parse(state.postponedUntil) >= this.parts.now(),
              postponeTo: plan.postponeTo,
              canInstall: plan.hold !== "way" && plan.hold !== "hermes",
            }
          : null,
      running: running ? { version: running.to.version, stage: running.stage } : null,
      last: last
        ? { version: last.to.version, at: Date.parse(last.end.at), problem: last.end.problem }
        : null,
    };
  }
}
