import { workerCardId } from "../company/company-board";
import { sectionCatalog } from "../company/filing";
import type { Database } from "@novogent/db";
import { sectionPlacement, type HermesHub } from "@novogent/hermes";

import { toBot } from "../bot-record";
import { savedRoster, type BoundProfile } from "../company/bindings";
import { directoryOf } from "../company/identity";
import {
  machineFor,
  rosterReaders,
  type CompanySource,
  type RosterReader,
} from "../company/installations";
import { RemoteHome } from "../company/remote";
import {
  RESTING,
  type Section,
  type SharedRoster as Roster,
  type SharedRosterBot as RosterBot,
} from "../schemas/roster";
import { rosterWatch } from "./roster";

type Home = RemoteHome | HermesHub;
type Listener = (roster: Roster) => void;

/** The people's conversations of a Bot out of reach: what was last said, and nothing running. */
const atRest = (people: RosterBot["people"]): RosterBot["people"] =>
  people.map((each) => ({ ...each, live: RESTING, followed: false }));

function resting(
  member: Pick<BoundProfile, "main" | "botId" | "profile">,
  previous?: RosterBot,
): RosterBot {
  return {
    bot: toBot(member),
    reachable: false,
    last: previous?.last ?? null,
    sectionId: sectionPlacement(member.profile)?.id ?? null,
    elsewhere: [],
    live: RESTING,
    people: atRest(previous?.people ?? []),
  };
}

interface Part {
  reader: RosterReader;
  home?: Home;
  ticket?: symbol;
  reading?: boolean;
  expected?: Home;
  key?: string;
  release?: () => void;
  updated: number | null;
  state: "checking" | "online" | "offline";
  rows: RosterBot[];
  sections: Section[];
  canSort: boolean;
}

// A slot belongs to a connection for as long as its set of binding intervals stays the same.
// A slow read or an event left in a retired socket's queue may never publish into a new slot.
class CompanyRoster {
  private readonly listeners = new Set<Listener>();
  private parts = new Map<string, Part>();
  private timer?: ReturnType<typeof setTimeout>;
  private revision = 0;
  private unavailable = false;
  private stopConnections?: () => void;

  constructor(private readonly context: CompanySource) {}

  subscribe(emit: Listener) {
    this.listeners.add(emit);
    emit(this.current());
    if (this.listeners.size === 1) {
      this.stopConnections = this.context.installations?.followConnections(
        () => void this.refresh(false),
      );
      void this.refresh();
    }
    return () => {
      this.listeners.delete(emit);
      if (this.listeners.size) return;
      this.stopConnections?.();
      this.revision++;
      if (this.timer) clearTimeout(this.timer);
      for (const part of this.parts.values()) part.release?.();
      this.parts.clear();
    };
  }

  private current(): Roster {
    const all = [...this.parts.values()];
    const main = all.find((p) => p.reader.primary);

    const bots = all.flatMap((part) => {
      const machine =
        all.length > 1 || part.state !== "online"
          ? machineFor(part.reader, part.state, part.updated)
          : undefined;
      return part.rows.map((row) => {
        const { bot } = row;
        return machine ? { ...row, bot: { ...bot, machine } } : row;
      });
    });
    const status =
      all.length === 1 && main?.state === "checking"
        ? "loading"
        : bots.length || all.some((part) => part.state === "online")
          ? "ready"
          : this.unavailable || (all.length && all.every((part) => part.state === "offline"))
            ? "unreachable"
            : "loading";
    return {
      companyId: main?.reader.id,
      status,
      bots,
      sections: sectionCatalog(
        main?.sections ?? [],
        bots.map(({ sectionId, bot }) =>
          sectionId && bot.section ? { id: sectionId, name: bot.section } : null,
        ),
      ),
      canSort: main?.state === "online" && main.canSort,
    };
  }

  private emit() {
    const roster = this.current();
    for (const listener of this.listeners) listener(roster);
  }

  async refresh(force = true) {
    if (!this.listeners.size) return;
    const generation = ++this.revision;
    if (this.timer) clearTimeout(this.timer);
    try {
      const readers = await rosterReaders(this.context);
      const saved = await Promise.all(
        readers.map((reader) => (reader.id ? savedRoster(this.context.db, reader.id) : null)),
      );
      if (generation !== this.revision) return;
      const next = new Map<string, Part>();
      const queue: Part[] = [];
      for (const [index, reader] of readers.entries()) {
        const id = reader.id ?? "primary";
        const cached = saved[index];
        const prior = this.parts.get(id);
        const expected = this.context.installations?.destination(id);
        if (!force && prior?.reading && (reader.primary || prior.expected === expected)) {
          next.set(id, prior);
          continue;
        }
        const same =
          prior?.home &&
          (reader.primary ||
            !this.context.installations ||
            this.context.installations.destination(id) === prior.home);
        const part: Part = {
          reader,
          rows:
            cached?.bots.map((member) =>
              resting(
                member,
                prior?.rows.find((row) => row.bot.id === member.botId),
              ),
            ) ?? [],
          sections: prior?.sections ?? [],
          state: "checking",
          updated: prior?.updated ?? cached?.recordedAt.getTime() ?? null,
          canSort: false,
        };
        if (prior && same) {
          prior.reader = reader;
          next.set(id, prior);
          if (force || prior.home instanceof RemoteHome) queue.push(prior);
        } else {
          next.set(id, part);
          queue.push(part);
        }
      }
      const previous = this.parts;
      this.parts = next;
      for (const [id, part] of previous) if (next.get(id) !== part) part.release?.();
      this.unavailable = false;
      this.emit();
      // Never wait for every home before starting a healthy one's subscription.
      let cursor = 0;
      const work = async () => {
        while (generation === this.revision) {
          const part = queue[cursor++];
          if (!part) return;
          await this.connect(part, force);
        }
      };
      for (let worker = 0; worker < Math.min(5, queue.length); worker++) void work();
    } catch {
      if (generation === this.revision) {
        this.unavailable = true;
        this.emit();
      }
    } finally {
      if (generation === this.revision)
        this.timer = setTimeout(() => void this.refresh(false), 15_000);
    }
  }

  private async connect(part: Part, force: boolean) {
    const reader = part.reader;
    part.reading = true;
    part.expected = reader.id ? this.context.installations?.destination(reader.id) : undefined;
    const active = () => this.parts.get(reader.id ?? "primary") === part && part.reader === reader;
    try {
      const { home, bots } = await reader.read();
      if (!active()) return;
      const key = JSON.stringify(bots.map((b) => [b.bindingId, toBot(b)]));
      if (part.home === home && part.key === key && !force) return;
      const ticket = Symbol();
      part.ticket = ticket;
      part.release?.();
      part.home = home;
      part.key = key;
      const valid = () =>
        this.parts.get(reader.id ?? "primary") === part &&
        part.home === home &&
        part.ticket === ticket &&
        (reader.primary ||
          !this.context.installations ||
          this.context.installations.destination(reader.id ?? "") === home);
      const publish = (rows: RosterBot[], sections: Section[], canSort: boolean) => {
        if (!valid()) return;
        part.rows = rows;
        part.sections = sections;
        part.canSort = canSort;
        part.updated = Date.now();
        part.state = "online";
        this.emit();
      };
      let revision = 0;
      const project = async (rows: RosterBot[], sections: Section[], canSort: boolean) => {
        const frame = ++revision;
        if (!rows.some((row) => row.elsewhere.some((work) => work.kind === "task" && work.card))) {
          publish(rows, sections, canSort);
          return;
        }
        const mapped = await Promise.all(
          rows.map(async (row) => ({
            ...row,
            elsewhere: await Promise.all(
              row.elsewhere.map(async (work) => {
                if (work.kind !== "task" || !work.card) return work;
                const id = await workerCardId(this.context, row.bot.id, work.card.id).catch(
                  () => null,
                );
                return { ...work, card: id ? { ...work.card, id } : null };
              }),
            ),
          })),
        );
        if (frame === revision) publish(mapped, sections, canSort);
      };
      if (home instanceof RemoteHome) {
        if (!reader.id) throw new Error("Missing installation");
        const intervals = await directoryOf(this.context.db).history(
          reader.id,
          bots.map((b) => b.profile.name),
        );
        if (!valid()) return;
        const since = new Map(
          intervals.filter((row) => !row.end).map((row) => [row.botId, row.start.getTime()]),
        );
        const stop = new AbortController();
        const lost = () => {
          if (
            this.parts.get(reader.id ?? "primary") === part &&
            part.home === home &&
            part.ticket === ticket
          )
            this.offline(part);
        };
        home.signal.addEventListener("abort", lost, { once: true });
        part.release = () => {
          home.signal.removeEventListener("abort", lost);
          if (!home.signal.aborted) stop.abort();
        };
        publish(
          bots.map((b) =>
            resting(
              b,
              part.rows.find((row) => row.bot.id === b.botId),
            ),
          ),
          [],
          true,
        );
        void home
          .followRoster(bots, since, stop.signal, (rows) => void project(rows, [], true))
          .catch(lost);
      } else {
        const watch = rosterWatch(home);
        const receive = (next: Roster) => {
          if (!valid()) return;
          if (next.status === "unreachable") return this.offline(part);
          if (next.status === "ready") void project(next.bots, next.sections, next.canSort);
        };
        part.release = watch.subscribe(receive);
        const now = watch.current();
        if (now.status === "ready") receive(now);
        if (force && now.status !== "loading")
          void watch.refresh().catch(() => {
            if (valid()) this.offline(part);
          });
      }
    } catch {
      if (active()) this.offline(part);
    } finally {
      if (active()) part.reading = false;
    }
  }

  private offline(part: Part) {
    const release = part.release;
    part.ticket = undefined;
    part.home = undefined;
    part.release = undefined;
    part.state = "offline";
    part.rows = part.rows.map((row) => ({
      ...row,
      reachable: false,
      elsewhere: [],
      live: RESTING,
      people: atRest(row.people),
    }));
    release?.();
    this.emit();
  }
}

const companies = new WeakMap<Database, CompanyRoster>();

export function companyRoster({ db, hermes, installations }: CompanySource) {
  let watch = companies.get(db);
  if (!watch) {
    watch = new CompanyRoster({ db, hermes, installations });
    companies.set(db, watch);
  }
  return watch;
}
