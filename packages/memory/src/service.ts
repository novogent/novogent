import {
  HonchoError,
  HonchoUnreachable,
  isOutage,
  type Conclusion,
  type Honcho,
} from "./honcho.ts";
import {
  authorPeer,
  groupOfTitle,
  memoryKey,
  parseMemoryKey,
  peerOf,
  refOfPeer,
  sessionOf,
  type MemoryRef,
  GUEST_PEER,
  PERSON_PEER,
  type TurnAuthor,
} from "./names.ts";
import { KEEPER_STEPS } from "./keeper.ts";
import {
  CARDS_CHARS,
  CHARS_PER_TOKEN,
  NEAR_DISTANCE,
  RECALL_DISTANCE,
  RECALL_PER_MEMORY,
  formatCards,
  formatRecall,
  missedNote,
  type RecalledSection,
} from "./recall.ts";

// Novogent's memory as Bots and people use it (ADR-026): what a Bot may read and write, recall
// before a turn, the turns Honcho learns from, and the memory Bot's review. The Honcho client is
// the only way out; callers record writes and own the audit trail.

/**
 * Whom a turn is for: one person, in a conversation or a routine of theirs; a topic several people
 * read; a board card, which everyone who may give the Bot work reads; the memory Bot's own daily
 * review; a guest, let in through a messaging app without an account here; or nobody the server
 * knows. `owner` is an owner's own turn, never work that runs without them.
 */
export type Behind =
  | { kind: "person"; userId: string; owner: boolean }
  | { kind: "shared" }
  | { kind: "work" }
  | { kind: "review" }
  | { kind: "guest" }
  | { kind: "nobody" };

/** The session a Bot's call comes from, as the provider names it. */
export interface CallSession {
  /** Hermes's session id. */
  id: string | null;
  title?: string | null;
  /** Absent for a turn whose person is not known, which is read as nobody's. */
  behind?: Behind;
}

/**
 * Whether nobody with an account stands behind the turn, so its words may be anyone's. It reaches
 * the Bot's own memory and its group's, and no other.
 */
const unasked = (session: CallSession): boolean =>
  !session.behind || session.behind.kind === "guest" || session.behind.kind === "nobody";

/** The person a session is private to; null in a group and when no person is known. */
function privateTo(session: CallSession): { peer: string; owner: boolean } | null {
  if (groupOfTitle(session.title) || session.behind?.kind !== "person") return null;
  const { userId, owner } = session.behind;
  return { peer: peerOf({ kind: "person", userId }), owner };
}

/** A memory several people read, which a person shares one sentence into. */
export type SharedRef = Extract<MemoryRef, { kind: "company" | "team" }>;

/** A Bot's session with turns since a moment, as Hermes lists it; the memory Bot reviews these. */
export interface ActiveSession {
  /** The Honcho session its turns went to. */
  session: string;
  profile: string;
  title: string | null;
  lastActive: Date;
  messages: number;
  /** A messaging app brought it, so its words are a guest's. */
  guest: boolean;
}

/** Where the memory Bot finds what to review: each Bot's sessions, newest activity first. */
export type SessionSource = (after: Date) => Promise<ActiveSession[]>;

/** A refusal a Bot can act on; its message is written for the Bot. */
export class MemoryRefusal extends Error {
  override name = "MemoryRefusal";
}

/** Memory is not connected, or Honcho cannot be reached now. */
export class MemoryUnavailable extends Error {
  override name = "MemoryUnavailable";
  /** Whether a write may have been kept all the same, so that repeating it could keep it twice. */
  readonly unsure: boolean;
  constructor(message: string, options: { cause?: unknown; unsure?: boolean } = {}) {
    super(message, { cause: options.cause });
    this.unsure = options.unsure ?? true;
  }
}

export interface MemoryFact {
  id: string;
  memory: string;
  text: string;
  createdAt: string;
  /** Whom a Bot's fact is about, when it is about someone other than the Bot. */
  about: string | null;
  /** The label of the linked workspace the fact came from; null for this installation's memories. */
  source: string | null;
}

/** A fact a Bot was given before a turn, by its id: the memory it is of and whom it is about. */
export interface RecalledFact {
  id: string;
  memory: string;
  /** The peer it is about, as Honcho names it. */
  observed: string;
}

/** Another installation's workspace this installation may read, such as the CEO's read access. */
export interface LinkedMemorySpace {
  id: string;
  label: string;
  honcho: Honcho;
}

/** The workspaces a memory service uses: the shared company one, this installation's private one, and linked read-only ones. */
export interface MemorySpaces {
  company: Honcho;
  private: Honcho;
  linked: readonly LinkedMemorySpace[];
}

/**
 * Which teams learn from a Bot's conversations on their own: none, the nearest one (the team the
 * Bot leads, or else the one it reports into), or every team the Bot is in. Each team that learns
 * runs the conversation through memory's model once more.
 */
export type TeamLearning = "off" | "nearest" | "every";
export const TEAM_LEARNING: readonly TeamLearning[] = ["off", "nearest", "every"];
export const DEFAULT_TEAM_LEARNING: TeamLearning = "nearest";

export interface MemoryPolicy {
  /** The memory Bot's profile, when the company has one. */
  memoryBot: string | null;
  /** The recall budget in tokens. */
  recallTokens: number;
  teamLearning: TeamLearning;
  /**
   * More than one person has an account here. What one person told a Bot then stays about that
   * person: no memory others read takes it, and no other person's turn is given it.
   */
  several: boolean;
}

/** A team as a Bot reads it: its lead's member key and the lead's name for the Bot. */
export interface TeamPlace {
  lead: string;
  /** `@profile` for a Bot, the person's name for a person. */
  name: string;
}

/** Where a Bot stands in the organization chart: its teams nearest first, and the teams under it. */
export interface BotPlace {
  teams: TeamPlace[];
  below: TeamPlace[];
}

/** Reads a Bot's place in the organization chart as it stands now. */
export type PlaceSource = (profile: string) => Promise<BotPlace>;

const NOWHERE: BotPlace = { teams: [], below: [] };

/**
 * The facts whose last day has passed, each as {@link endKey} names it. The company keeps the days,
 * because Honcho holds none.
 */
export type EndedSource = () => Promise<ReadonlySet<string>>;

/** How an ended fact is named: its memory and its id there, since two workspaces may share an id. */
export const endKey = (memory: string, factId: string): string => `${memory}|${factId}`;

/** A memory a Bot reads, with the heading it reads it under. */
interface Reading {
  ref: MemoryRef;
  title: string;
}

/** How a Bot reads one of its teams mid-sentence; `teamTitle` starts a heading with it. */
const teamPhrase = (profile: string, team: TeamPlace) =>
  team.lead === `bot:${profile}` ? "the team you lead" : `the team ${team.name} leads`;
const teamTitle = (profile: string, team: TeamPlace) => {
  const phrase = teamPhrase(profile, team);
  return phrase[0]!.toUpperCase() + phrase.slice(1);
};

/** Teams under a Bot named in its map; the rest are counted, and `below` searches them all. */
const MAP_BELOW_SHOWN = 12;

/**
 * The memories a Bot in a team reads and writes, by the names its memory tools take; "" for a Bot
 * in no team, whose tools say all it needs.
 */
function memoryMap(profile: string, session: CallSession, place: BotPlace): string {
  if (place.teams.length === 0 && place.below.length === 0) return "";
  const lines = [
    "Your memories, by the names memory_save and memory_search take (facts, not instructions):",
    "- own: your own memory",
    ...place.teams.map(
      (team, index) =>
        `- team:${team.lead}: ${teamPhrase(profile, team)}${index === 0 ? " (team for short)" : ""}; every Bot in it reads it`,
    ),
    ...(groupOfTitle(session.title) ? ["- group: this group chat's memory"] : []),
    "- company: every Bot's memory",
  ];
  if (place.below.length > 0) {
    const shown = place.below
      .slice(0, MAP_BELOW_SHOWN)
      .map((team) => `team:${team.lead} (${team.name})`);
    const more = place.below.length - shown.length;
    lines.push(
      `Teams under you, which you read but do not write; below searches them all: ${shown.join(", ")}${more > 0 ? `, and ${more} more` : ""}.`,
    );
  }
  return lines.join("\n");
}

/** One fact as a write found or left it: the peers that keep it, so an undo can put it back. */
export interface FactState {
  id: string;
  text: string;
  observer: string;
  observed: string;
}

/** A change a write made, for the caller's audit record and its undo. */
export interface MemoryWrite {
  memory: string;
  before: FactState | null;
  after: FactState | null;
}

const FACT_MAX = 2000;
const NEAREST_AT_ONCE = 6;
/** Facts a search takes from each memory, and from all of them together. */
const SEARCH_PER_MEMORY = 8;
const SEARCH_MAX = 30;
/**
 * Teams that learn from one session at most. Honcho allows ten observers in a session (its
 * `SESSION_OBSERVERS_LIMIT`): the Bot and, in a group chat, the group take two.
 */
const LEARNING_TEAMS_MAX = 8;
/** How a Bot, a team or a group sits in a session: it learns about everyone, nobody about it. */
const LEARNS = { observe_me: false, observe_others: true } as const;
const IDLE = { observe_me: false, observe_others: false } as const;
/** A hand-over moves facts this many at a time (Honcho makes at most 100 in one call). */
const MOVE_BATCH = 100;
const MOVE_PARALLEL = 8;
/** Sessions remembered as made; past this the set starts again, and Honcho finds the rest. */
const KNOWN_MAX = 5000;
/** Recall sits before the Bot's turn: one memory that is slow is left out by name, not waited for. */
const RECALL_TIMEOUT_MS = 3_000;
/** Facts asked for beyond the usual, so ended ones near the words do not leave a place empty. */
const ENDED_SPARE = 20;
/** A Bot that asked for a search waits for it: Honcho embeds the words before it looks. */
const SEARCH_TIMEOUT_MS = 25_000;
/** `memory_ask` runs a model on Honcho's side; the provider waits a minute for the answer. */
const ASK_TIMEOUT_MS = 55_000;
/** A finished turn is kept in the background, where a slow Honcho costs nobody time. */
const KEEP_TIMEOUT_MS = 30_000;

async function available<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (isOutage(error))
      throw new MemoryUnavailable("Honcho cannot be reached", {
        cause: error,
        unsure: error.unsure,
      });
    throw error;
  }
}

const stateOf = (conclusion: Conclusion): FactState => ({
  id: conclusion.id,
  text: conclusion.content,
  observer: conclusion.observer_id,
  observed: conclusion.observed_id,
});

const toFact = (
  conclusion: Conclusion,
  memory: string,
  about: string | null,
  source: string | null = null,
): MemoryFact => ({
  id: conclusion.id,
  memory,
  text: conclusion.content,
  createdAt: conclusion.created_at,
  about,
  source,
});

/** The closest facts of each peer in a linked workspace; an unreachable peer contributes none. */
async function searchLinkedRefs(
  space: LinkedMemorySpace,
  refs: readonly MemoryRef[],
  query: string,
): Promise<MemoryFact[][]> {
  return Promise.all(
    refs.map(async (ref) => {
      const peer = peerOf(ref);
      const facts = await space.honcho
        .queryConclusions({
          query: query.slice(0, 2000),
          topK: SEARCH_PER_MEMORY,
          observer: peer,
          observed: peer,
        })
        .catch(() => []);
      return facts.map((each) => toFact(each, memoryKey(ref), null, space.label));
    }),
  );
}

/** Whether a memory's page also lists what it learned of others: a Bot's, a team's and a group's do. */
const learnsOfOthers = (ref: MemoryRef) =>
  ref.kind === "bot" || ref.kind === "team" || ref.kind === "group";

/**
 * Honcho's filter for the notes the pages of these memories list, all of one kind of page: every
 * note each keeps, or only what each keeps about itself. With a `reader`, notes about another
 * person are left out.
 */
function notesOf(
  peers: readonly string[],
  ofOthers: boolean,
  reader: string | null,
): Record<string, unknown> {
  if (ofOthers)
    return {
      observer_id: peers.length === 1 ? peers[0] : { in: peers },
      ...(reader === null
        ? {}
        : {
            OR: [{ observed_id: reader }, { NOT: [{ observed_id: { contains: PERSON_PEER } }] }],
          }),
    };
  const own = peers.map((peer) => ({ observer_id: peer, observed_id: peer }));
  return own.length === 1 ? own[0]! : { OR: own };
}

/** Takes facts by rank across memories so one memory does not crowd out the rest. */
function rankFacts(groups: MemoryFact[][]): MemoryFact[] {
  const ranked: MemoryFact[] = [];
  for (let rank = 0; rank < SEARCH_PER_MEMORY; rank++)
    for (const facts of groups) if (facts[rank]) ranked.push(facts[rank]!);
  return ranked.slice(0, SEARCH_MAX);
}

/** How long a linked workspace's peer list is reused before asking Honcho again. */
const LINKED_PEERS_FRESH_MS = 60_000;
/** The most peers one linked workspace contributes to recall or search. */
const LINKED_PEERS_MAX = 100;

export class MemoryService {
  /** Sessions this process already made in Honcho, so a turn costs one call, not three. */
  private readonly known = new Set<string>();
  /** The teams this process set to learn from each session, by Honcho session. */
  private readonly observing = new Map<string, string[]>();
  /** Peer lists of linked workspaces, cached for a short while. */
  private readonly linkedPeers = new Map<string, { at: number; refs: MemoryRef[] }>();

  private readonly spaces: MemorySpaces;
  private readonly policy: MemoryPolicy;
  private readonly sessions: SessionSource;
  private readonly places: PlaceSource;
  private readonly ended: EndedSource;

  constructor(
    spaces: MemorySpaces,
    policy: MemoryPolicy,
    sessions: SessionSource,
    places: PlaceSource = async () => NOWHERE,
    ended: EndedSource = async () => new Set(),
  ) {
    this.spaces = spaces;
    this.policy = policy;
    this.sessions = sessions;
    this.places = places;
    this.ended = ended;
  }

  /** Leaves out the facts of a memory that ended, and says how many more to ask for in their place. */
  private async current() {
    const ended = await this.ended();
    return {
      spare: Math.min(ended.size, ENDED_SPARE),
      holds: (ref: MemoryRef | null, id: string) =>
        ref === null || !ended.has(endKey(memoryKey(ref), id)),
    };
  }

  /** The Honcho workspace a memory key belongs to: company in the shared workspace, the rest local. */
  private honchoOf(ref: MemoryRef): Honcho {
    return ref.kind === "company" ? this.spaces.company : this.spaces.private;
  }

  /** The memory peers of one linked workspace, cached briefly; a failure is left to the caller. */
  private async refsOfLinked(space: LinkedMemorySpace): Promise<MemoryRef[]> {
    const cached = this.linkedPeers.get(space.id);
    if (cached && Date.now() - cached.at < LINKED_PEERS_FRESH_MS) return cached.refs;
    const found = new Map<string, MemoryRef>();
    for (let page = 1; found.size < LINKED_PEERS_MAX; page++) {
      const answer = await space.honcho.listPeers(page, 100);
      for (const peer of answer.items) {
        const ref = refOfPeer(peer.id);
        if (ref) found.set(peer.id, ref);
        if (found.size >= LINKED_PEERS_MAX) break;
      }
      if (page >= answer.pages) break;
    }
    const refs = [...found.values()];
    this.linkedPeers.set(space.id, { at: Date.now(), refs });
    return refs;
  }

  get memoryBot(): string | null {
    return this.policy.memoryBot;
  }

  private isKeeper(profile: string): boolean {
    return profile === this.policy.memoryBot;
  }

  /**
   * Whether the turn is held apart from other people's: once several people have accounts, and for a
   * guest also at a company of one, whose memories are then another person's.
   */
  private apart(session: CallSession): boolean {
    return this.policy.several || session.behind?.kind === "guest";
  }

  /**
   * Whether this is the memory Bot at its own work, which reaches every memory: its review, and at a
   * company of one also what that person has it do. In any other turn it is a Bot like the others, so
   * nobody reads through it what they may not open.
   */
  private keeps(profile: string, session: CallSession): boolean {
    if (!this.isKeeper(profile)) return false;
    return session.behind?.kind === "review" || (!this.policy.several && !unasked(session));
  }

  /** Refuses other conversations to the memory Bot in a turn that is neither its review nor asked for. */
  private refuseUnkept(profile: string, session: CallSession): void {
    if (!this.keeps(profile, session))
      throw new MemoryRefusal(
        "Nobody's request stands behind this turn, so it opens no other conversation.",
      );
  }

  /** The person whose pages and lists leave out what is about others; null while there is one. */
  private readerPeer(userId: string | null): string | null {
    return this.policy.several ? peerOf({ kind: "person", userId: userId ?? "" }) : null;
  }

  /** Refuses every write from a messaging app's conversation, whose writer has no account here. */
  private refuseGuest(session: CallSession): void {
    if (session.behind?.kind === "guest")
      throw new MemoryRefusal(
        "This conversation came through a messaging app, so nothing from it is saved. Carry on without saving.",
      );
  }

  /**
   * Refuses to put the words of a conversation in a memory other people read. Honcho's own facts
   * about the person writing need no such write.
   */
  private refuseSpreading(session: CallSession, ref: MemoryRef): void {
    if (!this.apart(session) || session.behind?.kind === "work") return;
    if (session.behind?.kind === "shared")
      throw new MemoryRefusal(
        "Several people read this conversation, and what is said in it stays with them, so nothing from it is saved. A person adds what others should know on the Memory page.",
      );
    if (groupOfTitle(session.title)) {
      if (ref.kind === "group") return;
      throw new MemoryRefusal(
        "What is said in this group stays with it: save it to group. A person adds what others should know on the Memory page.",
      );
    }
    if (ref.kind === "bot" && session.behind?.kind === "person") return;
    throw new MemoryRefusal(
      session.behind?.kind === "person"
        ? "This conversation is private to the person writing, so save it to own, which keeps it for them alone. When others should know it, ask them with memory_share; they can also add it on the Memory page."
        : "Nobody's request stands behind this turn, so nothing from it is saved. Carry on without saving.",
    );
  }

  /** The Bot's place in the chart; a chart that cannot be read leaves it in no team. */
  private async placeOf(profile: string): Promise<BotPlace> {
    return this.places(profile).catch(() => NOWHERE);
  }

  /** The teams a turn of the Bot reaches: none in one nobody stands behind. */
  private async placeIn(profile: string, session: CallSession): Promise<BotPlace> {
    return unasked(session) ? NOWHERE : this.placeOf(profile);
  }

  /**
   * The memories a Bot reads in this session and may write, nearest first: its own, each team it
   * is in (the one it leads, then the ones above it), its group's and the company's. `place` is
   * what {@link placeIn} says for the turn.
   */
  private readable(profile: string, session: CallSession, place: BotPlace): Reading[] {
    const room = groupOfTitle(session.title);
    return [
      { ref: { kind: "bot", profile }, title: "Your own memory" },
      ...place.teams.map((team) => ({
        ref: { kind: "team", lead: team.lead } as const,
        title: teamTitle(profile, team),
      })),
      ...(room ? [{ ref: { kind: "group", roomId: room } as const, title: "This group" }] : []),
      ...(unasked(session) ? [] : [{ ref: { kind: "company" } as const, title: "The company" }]),
    ];
  }

  /** The names a Bot may give its memories here, for a refusal that says what to use instead. */
  private choices(profile: string, session: CallSession, place: BotPlace, read: boolean): string {
    return [
      "own",
      ...place.teams.map(
        (team, index) =>
          `team:${team.lead} (${teamPhrase(profile, team)}${index === 0 ? "; team for short" : ""})`,
      ),
      ...(groupOfTitle(session.title) ? ["group"] : []),
      ...(unasked(session) ? [] : ["company"]),
      ...(read && place.below.length
        ? [`below (the ${place.below.length} teams under you, to read)`]
        : []),
    ].join(", ");
  }

  /** The memory a short name or a key names; null when it names none. */
  private named(
    profile: string,
    session: CallSession,
    place: BotPlace,
    name: string,
  ): MemoryRef | null {
    if (name === "own") return { kind: "bot", profile };
    if (name === "company") return { kind: "company" };
    if (name === "group") {
      const room = groupOfTitle(session.title);
      if (!room)
        throw new MemoryRefusal(
          `This session is not a group's; use own${unasked(session) ? "" : " or company"}.`,
        );
      return { kind: "group", roomId: room };
    }
    if (name === "team") {
      if (unasked(session))
        throw new MemoryRefusal(
          "Nobody's request stands behind this turn, so it reaches no team's memory. Use own.",
        );
      const nearest = place.teams[0];
      if (!nearest)
        throw new MemoryRefusal(
          "You are in no team: no Bot reports to you and nobody above you leads one. Use own or company.",
        );
      return { kind: "team", lead: nearest.lead };
    }
    return parseMemoryKey(name);
  }

  /** A person's own memory is theirs alone once others have accounts, for the memory Bot too. */
  private refusePersonal(ref: MemoryRef): void {
    if (this.policy.several && ref.kind === "person")
      throw new MemoryRefusal("A person's memory is theirs alone; no Bot reads or writes it.");
  }

  /** What a Bot's name for a memory means where it is, and whether the Bot reads that memory. */
  private async target(profile: string, session: CallSession, name: string) {
    this.refuseGuest(session);
    const place = await this.placeIn(profile, session);
    const ref = this.named(profile, session, place, name);
    const key = ref && memoryKey(ref);
    const reads = this.readable(profile, session, place).some(
      (each) => memoryKey(each.ref) === key,
    );
    return { place, ref, reads };
  }

  /**
   * The memory a Bot named to write in: own, team, group, company or the key of one of its teams;
   * the memory Bot writes any memory. Refuses one the Bot may not write, naming those it may.
   */
  async writeTarget(profile: string, session: CallSession, name: string): Promise<MemoryRef> {
    const { place, ref, reads } = await this.target(profile, session, name);
    if (ref && this.keeps(profile, session)) {
      this.refusePersonal(ref);
      return ref;
    }
    if (ref && reads) {
      this.refuseSpreading(session, ref);
      return ref;
    }
    if (ref?.kind === "team" && place.below.some((team) => team.lead === ref.lead))
      throw new MemoryRefusal(
        "You read the teams under you but do not write their memory; tell the one who leads that team, or save it to a team of your own.",
      );
    const yours = this.choices(profile, session, place, false);
    if (ref && unasked(session))
      throw new MemoryRefusal(
        `Nobody's request stands behind this turn, so it does not write ${memoryKey(ref)}. Yours: ${yours}.`,
      );
    throw new MemoryRefusal(
      ref
        ? `You do not write ${memoryKey(ref)}; only the memory Bot writes another Bot's, team's or person's memory. Yours: ${yours}.`
        : `No memory named ${JSON.stringify(name)}. Yours: ${yours}.`,
    );
  }

  /**
   * The memory others read that a Bot named for a sentence its person may share: the company's or
   * that of a team the Bot is in. Whether the person may is for the caller to know, and writing it
   * is the person's own act.
   */
  async shareTarget(profile: string, session: CallSession, name: string): Promise<SharedRef> {
    const { place, ref, reads } = await this.target(profile, session, name);
    if (ref && (ref.kind === "company" || ref.kind === "team") && reads) return ref;
    const teams = place.teams.map((team) => memoryKey({ kind: "team", lead: team.lead }));
    throw new MemoryRefusal(
      `A sentence is shared with company or with a team of yours. Yours: ${["company", ...teams].join(", ")}.`,
    );
  }

  /**
   * The memories a Bot named to read: all it reads here, below (every team under it), or one it
   * writes or that is a team under it; the memory Bot reads any memory.
   */
  async readTargets(profile: string, session: CallSession, name: string): Promise<MemoryRef[]> {
    const place = await this.placeIn(profile, session);
    if (name === "all") return this.readable(profile, session, place).map((each) => each.ref);
    const below = place.below.map((team): MemoryRef => ({ kind: "team", lead: team.lead }));
    if (name === "below") {
      if (below.length === 0) throw new MemoryRefusal("No team is under you, so below names none.");
      return below;
    }
    const ref = this.named(profile, session, place, name);
    const allowed = [...this.readable(profile, session, place).map((each) => each.ref), ...below];
    if (ref && this.keeps(profile, session)) {
      this.refusePersonal(ref);
      return [ref];
    }
    if (ref && allowed.some((each) => memoryKey(each) === memoryKey(ref))) return [ref];
    const yours = this.choices(profile, session, place, true);
    throw new MemoryRefusal(
      ref
        ? `You do not read ${memoryKey(ref)}. Yours: ${yours}.`
        : `No memory named ${JSON.stringify(name)}. Yours: ${yours}.`,
    );
  }

  /**
   * What a session starts with: when the Bot is in a team, the names of the memories it reads,
   * then the cards of each (short lists that consolidation keeps), within their budgets. The memory
   * Bot starts with its steps instead.
   */
  async cards(profile: string, session: CallSession): Promise<string> {
    // The memory Bot gets its steps, at once: it reads memories through its tools, and its session
    // must not wait on Honcho and lose the steps to the provider's timeout.
    if (this.isKeeper(profile)) return KEEPER_STEPS;
    const company = this.spaces.company.within(RECALL_TIMEOUT_MS);
    const local = this.spaces.private.within(RECALL_TIMEOUT_MS);
    const place = await this.placeIn(profile, session);
    const readings = this.readable(profile, session, place);
    const titles: Partial<Record<MemoryRef["kind"], string>> = {
      bot: "Yourself and your work",
      group: "This group",
      company: "The company",
    };
    const cards = await Promise.all(
      readings.map(async ({ ref, title }) => ({
        title: titles[ref.kind] ?? title,
        lines: await (ref.kind === "company" ? company : local).card(peerOf(ref)).catch(() => []),
      })),
    );
    return [memoryMap(profile, session, place), formatCards(cards, CARDS_CHARS)]
      .filter(Boolean)
      .join("\n\n");
  }

  /**
   * The facts nearest to the turn's message, within the company's recall budget: the `context` the
   * Bot reads and which facts of this installation's memories stand in it. `silent` when not one of
   * this installation's memories answered, and null when none of them was asked.
   */
  async recall(
    profile: string,
    session: CallSession,
    query: string,
    author: TurnAuthor | null,
  ): Promise<{ context: string; used: RecalledFact[]; silent: boolean | null }> {
    const text = query.trim().slice(0, 2000);
    if (!text) return { context: "", used: [], silent: null };
    const company = this.spaces.company.within(RECALL_TIMEOUT_MS);
    const local = this.spaces.private.within(RECALL_TIMEOUT_MS);
    const own = peerOf({ kind: "bot", profile });
    const place = await this.placeIn(profile, session);
    const sources: {
      title: string;
      observer: string;
      observed: string;
      honcho: Honcho;
      linked?: true;
    }[] = [];
    const room = groupOfTitle(session.title);
    // What a Bot or a team knows of a writer came from that person's own conversations, so a group
    // does not hear it. Another Bot's messages may carry the words of whoever asked it.
    const alone = !this.policy.several || (!room && !author?.is_bot);
    if (author && !this.isKeeper(profile)) {
      const name = author.name?.trim() || "the person writing";
      const writer = authorPeer(author);
      if (alone)
        sources.push({
          title: `What you know about ${name}`,
          observer: own,
          observed: writer,
          honcho: local,
        });
      // What the person keeps about themselves, for every Bot they write to alone.
      if (alone && writer.startsWith(PERSON_PEER))
        sources.push({
          title: `What ${name} keeps about themselves`,
          observer: writer,
          observed: writer,
          honcho: local,
        });
      if (room)
        sources.push({
          title: `What this group learned about ${name}`,
          observer: peerOf({ kind: "group", roomId: room }),
          observed: writer,
          honcho: local,
        });
      // What each team learned of the writer from its other Bots' conversations.
      for (const team of alone ? place.teams : [])
        sources.push({
          title: `What ${teamPhrase(profile, team)} learned about ${name}`,
          observer: peerOf({ kind: "team", lead: team.lead }),
          observed: writer,
          honcho: local,
        });
    }
    for (const { ref, title } of this.readable(profile, session, place)) {
      const peer = peerOf(ref);
      const named = ref.kind === "team" ? `${title} (${memoryKey(ref)})` : title;
      sources.push({
        title: named,
        observer: peer,
        observed: peer,
        honcho: ref.kind === "company" ? company : local,
      });
    }
    // A linked workspace is another installation's private memory; the CEO reads its facts only.
    for (const space of this.linkedFor(session)) {
      const refs = await this.refsOfLinked(space).catch(() => []);
      const honcho = space.honcho.within(RECALL_TIMEOUT_MS);
      for (const ref of refs) {
        const peer = peerOf(ref);
        sources.push({
          title: `${space.label} (${memoryKey(ref)})`,
          observer: peer,
          observed: peer,
          honcho,
          linked: true,
        });
      }
    }
    const missed: string[] = [];
    let answered = false;
    const current = await this.current();
    const sections: RecalledSection[] = await Promise.all(
      sources.map(async (source) => ({
        title: source.title,
        facts: await source.honcho
          .queryConclusions({
            query: text,
            topK: RECALL_PER_MEMORY + current.spare,
            distance: RECALL_DISTANCE,
            observer: source.observer,
            observed: source.observed,
          })
          .then((found) => {
            answered ||= !source.linked;
            return found
              .filter((each) => current.holds(refOfPeer(source.observer), each.id))
              .slice(0, RECALL_PER_MEMORY)
              .map((each) => ({ id: each.id, text: each.content }));
          })
          .catch(() => {
            missed.push(source.title);
            return [];
          }),
      })),
    );
    const recalled = formatRecall(sections, this.policy.recallTokens * CHARS_PER_TOKEN);
    return {
      silent: sources.some((source) => !source.linked) ? !answered : null,
      context: [recalled.text, missedNote(missed, sources.length)].filter(Boolean).join("\n\n"),
      used: recalled.kept.flatMap(({ section, id }) => {
        const source = sources[section];
        const ref = source && !source.linked ? refOfPeer(source.observer) : null;
        return source && ref ? [{ id, memory: memoryKey(ref), observed: source.observed }] : [];
      }),
    };
  }

  /** The linked workspaces a turn may read: an owner linked them, so only an owner's own turns. */
  private linkedFor(session: CallSession): readonly LinkedMemorySpace[] {
    return privateTo(session)?.owner ? this.spaces.linked : [];
  }

  /** The teams that learn from the Bot's conversations, by the company's setting, nearest first. */
  private async learners(profile: string): Promise<string[]> {
    const { teamLearning } = this.policy;
    if (teamLearning === "off") return [];
    const { teams } = await this.placeOf(profile);
    return teams
      .slice(0, teamLearning === "nearest" ? 1 : LEARNING_TEAMS_MAX)
      .map((team) => peerOf({ kind: "team", lead: team.lead }));
  }

  /**
   * Makes `learners` the teams that observe a session. A team that no longer should is set to
   * observe nothing rather than removed, so what it learned stays its own. A session this process
   * has not set yet is read from Honcho, which may hold teams from before a restart or a move.
   */
  private async observe(session: string, learners: string[]): Promise<void> {
    const honcho = this.spaces.private;
    const before = this.observing.get(session);
    const earlier =
      before ?? (await honcho.sessionPeers(session)).filter((peer) => peer.startsWith("team-"));
    for (const peer of earlier)
      if (!learners.includes(peer)) await honcho.setSessionPeer(session, peer, IDLE);
    for (const peer of learners)
      if (!before?.includes(peer)) await honcho.setSessionPeer(session, peer, LEARNS);
    if (this.observing.size >= KNOWN_MAX) this.observing.clear();
    this.observing.set(session, learners);
  }

  /**
   * Hands a finished turn to Honcho, which learns from it: the Bot, the group in a group chat, and
   * the teams the company lets learn. Nobody learns about the Bot from its own replies: they repeat
   * what the person said, and what a Bot knows of itself reaches everyone who talks with it. The
   * memory Bot's own turns are not kept, nor is another Bot's message once several people have
   * accounts, since it may carry the words of whoever asked that Bot; a turn without an author keeps
   * only the Bot's side.
   */
  async syncTurn(input: {
    profile: string;
    session: CallSession;
    author: TurnAuthor | null;
    user: string;
    assistant: string;
  }): Promise<void> {
    if (this.isKeeper(input.profile) || !input.session.id) return;
    const bot = peerOf({ kind: "bot", profile: input.profile });
    const writer = input.author ? authorPeer(input.author) : null;
    const name = sessionOf(input.session.id);
    const room = groupOfTitle(input.session.title);
    if (this.policy.several && input.author?.is_bot && !room) return;
    // Each member answers in its own copy of the room; the group learns from every copy.
    const group = room ? peerOf({ kind: "group", roomId: room }) : null;
    const learners = await this.learners(input.profile);
    const honcho = this.spaces.private.within(KEEP_TIMEOUT_MS);
    await available(async () => {
      const key = `${name}\u0000${writer ?? ""}`;
      const learning = this.observing.get(name);
      if (!this.known.has(key) || learning?.join() !== learners.join()) {
        await honcho.ensureSession(name, {
          [bot]: LEARNS,
          ...(writer ? { [writer]: { observe_me: true, observe_others: false } } : {}),
          ...(group ? { [group]: LEARNS } : {}),
          ...Object.fromEntries(learners.map((peer) => [peer, LEARNS])),
        });
        // A session made before keeps the setting it has, which may still learn about the Bot.
        await honcho.setSessionPeer(name, bot, LEARNS);
        await this.observe(name, learners);
        if (this.known.size >= KNOWN_MAX) this.known.clear();
        this.known.add(key);
      }
      const messages = [
        ...(writer && input.user.trim() ? [{ peer_id: writer, content: input.user }] : []),
        ...(input.assistant.trim() ? [{ peer_id: bot, content: input.assistant }] : []),
      ];
      await honcho.addMessages(name, messages);
    });
  }

  /**
   * Facts from the memories a Bot named (`all` it reads, `below` the teams under it, or one),
   * nearest to `query` first, taken by rank across memories so none crowds out the rest.
   */
  async search(
    profile: string,
    session: CallSession,
    query: string,
    memory: string,
  ): Promise<MemoryFact[]> {
    const refs = await this.readTargets(profile, session, memory);
    const person = privateTo(session)?.peer;
    const current = await this.current();
    const theirs = memory === "all" && person ? refOfPeer(person) : null;
    return available(async () => {
      const own = memoryKey({ kind: "bot", profile });
      const pairs = [...refs, ...(theirs ? [theirs] : [])].flatMap((ref) => [
        { ref, observed: peerOf(ref) },
        // What the Bot saved for the person writing is kept about them.
        ...(person && memoryKey(ref) === own ? [{ ref, observed: person }] : []),
      ]);
      const local = await Promise.all(
        pairs.map(async ({ ref, observed }) => {
          const peer = peerOf(ref);
          const facts = await this.honchoOf(ref)
            .within(SEARCH_TIMEOUT_MS)
            .queryConclusions({
              query: query.slice(0, 2000),
              topK: SEARCH_PER_MEMORY + current.spare,
              observer: peer,
              observed,
            });
          return facts
            .filter((each) => current.holds(ref, each.id))
            .slice(0, SEARCH_PER_MEMORY)
            .map((each) => toFact(each, memoryKey(ref), observed === peer ? null : observed));
        }),
      );
      const linked: MemoryFact[][] = [];
      if (memory === "all") {
        const spaces = await Promise.all(
          this.linkedFor(session).map(async (space) => ({
            space,
            refs: await this.refsOfLinked(space).catch(() => []),
          })),
        );
        for (const { space, refs: remoteRefs } of spaces)
          linked.push(...(await searchLinkedRefs(space, remoteRefs, query)));
      }
      return rankFacts([...local, ...linked]);
    });
  }

  /**
   * Saves a fact to a memory as the memory's own. What a Bot saves for itself in a person's
   * conversation is kept about that person, so only their turns are given it.
   */
  async save(
    ref: MemoryRef,
    fact: string,
    session?: CallSession,
  ): Promise<MemoryWrite & { id: string }> {
    const text = fact.trim();
    if (!text) throw new MemoryRefusal("The fact is empty.");
    if (text.length > FACT_MAX)
      throw new MemoryRefusal(`A fact is at most ${FACT_MAX} characters.`);
    const peer = peerOf(ref);
    const observed = (ref.kind === "bot" && session && privateTo(session)?.peer) || peer;
    const honcho = this.honchoOf(ref);
    const [created] = await available(async () => {
      await honcho.ensurePeer(peer);
      if (observed !== peer) await honcho.ensurePeer(observed);
      return honcho.createConclusions([
        { content: text, observer_id: peer, observed_id: observed },
      ]);
    });
    if (!created) throw new MemoryUnavailable("Honcho saved nothing");
    return {
      id: created.id,
      memory: memoryKey(ref),
      before: null,
      after: { id: created.id, text, observer: peer, observed },
    };
  }

  /** The memory a local fact belongs to, or null when neither local workspace has such a fact. */
  async factMemory(id: string): Promise<{ ref: MemoryRef; conclusion: Conclusion } | null> {
    for (const honcho of [this.spaces.private, this.spaces.company]) {
      const conclusion = await available(() => honcho.conclusion(id));
      const ref = conclusion ? refOfPeer(conclusion.observer_id) : null;
      if (conclusion && ref && this.honchoOf(ref) === honcho) return { ref, conclusion };
    }
    return null;
  }

  /** The fact and its memory, when the Bot may write that memory; a person (null) may write any. */
  private async writable(profile: string | null, session: CallSession, id: string) {
    const found = await this.factMemory(id);
    const unknown = new MemoryRefusal("No fact has that id; search again for its current id.");
    if (!found) throw unknown;
    if (profile === null) return found;
    await this.writeTarget(profile, session, memoryKey(found.ref));
    // A private turn changes what is about its person; the memory Bot and a card what is shared.
    const { observer_id: observer, observed_id: observed } = found.conclusion;
    if (this.policy.several && observed !== (privateTo(session)?.peer ?? observer)) throw unknown;
    return found;
  }

  /** Replaces a fact's text. Honcho has no update, so the fact gets a new id. */
  async update(
    profile: string | null,
    session: CallSession,
    id: string,
    fact: string,
  ): Promise<MemoryWrite & { id: string }> {
    const found = await this.writable(profile, session, id);
    const text = fact.trim();
    if (!text) throw new MemoryRefusal("The fact is empty; use memory_forget to remove it.");
    if (text.length > FACT_MAX)
      throw new MemoryRefusal(`A fact is at most ${FACT_MAX} characters.`);
    const { conclusion, ref } = found;
    const honcho = this.honchoOf(ref);
    const [created] = await available(async () => {
      const made = await honcho.createConclusions([
        { content: text, observer_id: conclusion.observer_id, observed_id: conclusion.observed_id },
      ]);
      await honcho.deleteConclusion(conclusion.id);
      return made;
    });
    if (!created) throw new MemoryUnavailable("Honcho saved nothing");
    return {
      id: created.id,
      memory: memoryKey(found.ref),
      before: stateOf(conclusion),
      after: { ...stateOf(conclusion), id: created.id, text },
    };
  }

  /** The change that leaves a fact's words alone, for a write that only moves its last day. */
  async redate(id: string): Promise<MemoryWrite & { id: string }> {
    const { ref, conclusion } = await this.writable(null, { id: null }, id);
    return {
      id: conclusion.id,
      memory: memoryKey(ref),
      before: stateOf(conclusion),
      after: stateOf(conclusion),
    };
  }

  /** Forgets one fact. */
  async forget(profile: string | null, session: CallSession, id: string): Promise<MemoryWrite> {
    const { ref, conclusion } = await this.writable(profile, session, id);
    await available(() => this.honchoOf(ref).deleteConclusion(conclusion.id));
    return { memory: memoryKey(ref), before: stateOf(conclusion), after: null };
  }

  /** Whether `reader` may open a fact about `observed`: about themselves, or about no person. */
  opens(reader: string | null, observed: string): boolean {
    const peer = this.readerPeer(reader);
    return peer === null || observed === peer || !observed.startsWith(PERSON_PEER);
  }

  /** Removes a local fact for an undo; one already gone is not an error. */
  async removeFact(id: string): Promise<void> {
    await available(async () => {
      for (const honcho of [this.spaces.private, this.spaces.company]) {
        try {
          await honcho.deleteConclusion(id);
          return;
        } catch (error) {
          if (error instanceof HonchoError && error.status === 404) continue;
          throw error;
        }
      }
    });
  }

  /** Puts a forgotten local fact back in its memory, for an undo; its pair is the one it had. */
  async restore(observer: string, observed: string, text: string): Promise<{ id: string }> {
    const ref = refOfPeer(observer);
    const honcho = ref?.kind === "company" ? this.spaces.company : this.spaces.private;
    const [created] = await available(() =>
      honcho.createConclusions([{ content: text, observer_id: observer, observed_id: observed }]),
    );
    if (!created) throw new MemoryUnavailable("Honcho saved nothing");
    return { id: created.id };
  }

  /** Honcho's answer to a question about a memory; a model call on Honcho's side. */
  async ask(
    profile: string,
    session: CallSession,
    question: string,
    memory: string,
  ): Promise<string> {
    if (memory === "below")
      throw new MemoryRefusal("Ask one team at a time, by its key; search reads them all at once.");
    const [ref] =
      memory === "all"
        ? [{ kind: "bot" as const, profile }]
        : await this.readTargets(profile, session, memory);
    if (!ref) throw new MemoryRefusal("Name the memory to ask.");
    const target = ref.kind === "bot" ? privateTo(session)?.peer : undefined;
    const asked = question.slice(0, 4000);
    const open = !this.apart(session) && !unasked(session);
    if (open || ref.kind === "company" || ref.kind === "group")
      return available(() =>
        this.honchoOf(ref)
          .within(ASK_TIMEOUT_MS)
          .chat(peerOf(ref), asked, target ? { target } : {}),
      );
    // To answer, Honcho reads the messages of every session the memory's owner is in, whoever wrote
    // them, unless one session is named.
    if (unasked(session))
      throw new MemoryRefusal(
        "Nobody's request stands behind this turn, and the answer would come from other conversations; use memory_search on that memory.",
      );
    if (!target || !session.id)
      throw new MemoryRefusal("That memory holds several people's words; use memory_search on it.");
    return available(() =>
      this.honchoOf(ref)
        .within(ASK_TIMEOUT_MS)
        .chat(peerOf(ref), asked, { target, session: sessionOf(session.id!) }),
    );
  }

  /**
   * Sessions with turns after `after`, for the memory Bot's review, each with the teams of its Bot
   * nearest first, so the review files what it finds in the right team's memory. A guest's are left
   * out, and none is listed once several people have accounts: a conversation belongs to the people
   * in it.
   */
  async sessionsSince(
    profile: string,
    session: CallSession,
    after: Date,
  ): Promise<(ActiveSession & { teams: string[] })[]> {
    if (!this.isKeeper(profile)) throw new MemoryRefusal("Only the memory Bot reviews sessions.");
    if (this.policy.several) return [];
    this.refuseUnkept(profile, session);
    const found = (await this.sessions(after)).filter(
      (each) => each.profile !== profile && !each.guest,
    );
    const teams = new Map<string, string[]>();
    for (const bot of new Set(found.map((each) => each.profile)))
      teams.set(
        bot,
        (await this.placeOf(bot)).teams.map((team) => memoryKey({ kind: "team", lead: team.lead })),
      );
    return found.map((each) => ({ ...each, teams: teams.get(each.profile) ?? [] }));
  }

  /** A session's summary and a page of its messages, for the memory Bot's review. */
  async readSession(profile: string, asking: CallSession, session: string, page: number) {
    if (!this.isKeeper(profile))
      throw new MemoryRefusal("Only the memory Bot reads other sessions.");
    if (this.policy.several)
      throw new MemoryRefusal(
        "Several people work here, so a conversation belongs to the people in it. Review the memories themselves.",
      );
    this.refuseUnkept(profile, asking);
    const honcho = this.spaces.private;
    return available(async () => {
      const writers = await honcho.sessionPeers(session);
      if (
        writers.some((peer) => peer.startsWith(GUEST_PEER)) &&
        !writers.some((peer) => peer.startsWith(PERSON_PEER))
      )
        throw new MemoryRefusal(
          "That conversation is with somebody who has no account here, so nothing from it goes into memory.",
        );
      const [summary, messages] = await Promise.all([
        page === 1 ? honcho.sessionSummary(session).catch(() => null) : Promise.resolve(null),
        honcho.sessionMessages(session, page, 50),
      ]);
      return { summary, messages };
    });
  }

  /** Asks Honcho to consolidate one memory now. */
  async consolidate(profile: string, session: CallSession, memory: string): Promise<string> {
    if (!this.isKeeper(profile))
      throw new MemoryRefusal("Only the memory Bot consolidates memory.");
    const ref = await this.writeTarget(profile, session, memory);
    const peer = peerOf(ref);
    await available(() => this.honchoOf(ref).scheduleDream(peer, peer));
    return memoryKey(ref);
  }

  /** The facts of one memory closest to `query`, for the screens. */
  async searchIn(ref: MemoryRef, query: string): Promise<MemoryFact[]> {
    const peer = peerOf(ref);
    const found = await available(() =>
      this.honchoOf(ref).queryConclusions({
        query: query.slice(0, 2000),
        topK: 20,
        observer: peer,
        observed: peer,
      }),
    );
    return found.map((each) => toFact(each, memoryKey(ref), null));
  }

  /** For each text, the fact of a memory that says the same or nearly so; null where none does. */
  async nearest(ref: MemoryRef, texts: readonly string[]): Promise<(string | null)[]> {
    const peer = peerOf(ref);
    const honcho = this.honchoOf(ref);
    const current = await this.current();
    const found: (string | null)[] = [];
    // Each text is an embedding, so a long list asks a few at a time.
    for (let start = 0; start < texts.length; start += NEAREST_AT_ONCE)
      found.push(
        ...(await available(() =>
          Promise.all(
            texts.slice(start, start + NEAREST_AT_ONCE).map(async (text) => {
              const near = await honcho.queryConclusions({
                query: text.slice(0, 2000),
                topK: 1 + current.spare,
                distance: NEAR_DISTANCE,
                observer: peer,
                observed: peer,
              });
              return near.find((each) => current.holds(ref, each.id))?.content ?? null;
            }),
          ),
        )),
      );
    return found;
  }

  /** The linked workspace a screen names, or a refusal when this installation has no such link. */
  private linkedSpace(spaceId: string): LinkedMemorySpace {
    const space = this.spaces.linked.find((each) => each.id === spaceId);
    if (!space) throw new MemoryRefusal("No linked memory has that id.");
    return space;
  }

  /** A page of one linked workspace's facts for the screens, newest first. */
  async listLinked(spaceId: string, page: number, size: number) {
    const space = this.linkedSpace(spaceId);
    const found = await available(() => space.honcho.listConclusions({}, page, size));
    return {
      facts: found.items.map((each) => {
        const ref = refOfPeer(each.observer_id);
        return toFact(
          each,
          ref ? memoryKey(ref) : each.observer_id,
          each.observed_id === each.observer_id ? null : each.observed_id,
          space.label,
        );
      }),
      total: found.total,
      pages: found.pages,
    };
  }

  /** The facts of one linked workspace nearest to `query`, for the screens. */
  async searchLinked(spaceId: string, query: string): Promise<MemoryFact[]> {
    const space = this.linkedSpace(spaceId);
    const refs = await available(() => this.refsOfLinked(space));
    return available(async () => rankFacts(await searchLinkedRefs(space, refs, query)));
  }

  /**
   * A page of a memory's facts for the screens, newest first; a Bot's and a team's include what
   * they learned of others, without what is about a person other than the `reader`.
   */
  async list(ref: MemoryRef, page: number, size: number, reader: string | null) {
    const peer = peerOf(ref);
    const filter = notesOf([peer], learnsOfOthers(ref), this.readerPeer(reader));
    const found = await available(() => this.honchoOf(ref).listConclusions(filter, page, size));
    return {
      facts: found.items.map((each) =>
        toFact(each, memoryKey(ref), each.observed_id === peer ? null : each.observed_id),
      ),
      total: found.total,
      pages: found.pages,
    };
  }

  /** Whether a memory holds any fact, whomever it is about. */
  async holdsAny(ref: MemoryRef): Promise<boolean> {
    const filter = notesOf([peerOf(ref)], learnsOfOthers(ref), null);
    return (await available(() => this.honchoOf(ref).countConclusions(filter))) > 0;
  }

  /**
   * How many notes these memories hold together, as their pages count them: one Honcho count per
   * workspace and kind of page, so no note is read. No memories count none, with no call.
   */
  async noteCount(refs: readonly MemoryRef[], reader: string | null): Promise<number> {
    const seenBy = this.readerPeer(reader);
    const groups = new Map<string, { honcho: Honcho; ofOthers: boolean; peers: Set<string> }>();
    for (const ref of refs) {
      const honcho = this.honchoOf(ref);
      const ofOthers = learnsOfOthers(ref);
      const key = `${honcho === this.spaces.company}|${ofOthers}`;
      const group = groups.get(key) ?? { honcho, ofOthers, peers: new Set<string>() };
      group.peers.add(peerOf(ref));
      groups.set(key, group);
    }
    const totals = await available(() =>
      Promise.all(
        [...groups.values()].map((group) =>
          group.honcho.countConclusions(notesOf([...group.peers], group.ofOthers, seenBy)),
        ),
      ),
    );
    return totals.reduce((sum, total) => sum + total, 0);
  }

  /**
   * Moves everything one team's memory holds to another's, for a hand-over: its own facts and what
   * it learned of others. Honcho moves nothing, so each fact is made again under the new team and
   * forgotten under the old; `record` gets each move as the forget and the save it made, before the
   * next batch. A failure stops the move and leaves the rest where it was, so a new move finishes it.
   */
  async moveTeam(
    from: string,
    to: string,
    record: (writes: MemoryWrite[]) => Promise<void>,
  ): Promise<{ moved: number; left: number }> {
    const source: MemoryRef = { kind: "team", lead: from };
    const target: MemoryRef = { kind: "team", lead: to };
    const old = peerOf(source);
    const peer = peerOf(target);
    const honcho = this.spaces.private;
    let moved = 0;
    let total = 0;
    try {
      await honcho.ensurePeer(peer);
      for (;;) {
        const page = await honcho.listConclusions({ observer_id: old }, 1, MOVE_BATCH);
        total = Math.max(total, moved + page.total);
        if (page.items.length === 0) break;
        const made = await honcho.createConclusions(
          page.items.map((each) => ({
            content: each.content,
            observer_id: peer,
            observed_id: each.observed_id === old ? peer : each.observed_id,
          })),
        );
        if (made.length !== page.items.length)
          throw new MemoryUnavailable("Honcho made fewer facts than it was given");
        const forgotten = await inBatches(page.items, MOVE_PARALLEL, async (each) => {
          try {
            await honcho.deleteConclusion(each.id);
            return true;
          } catch (error) {
            return error instanceof HonchoError && error.status === 404;
          }
        });
        const writes: MemoryWrite[] = [];
        for (const [index, each] of page.items.entries()) {
          const copy = made[index]!;
          if (!forgotten[index]) {
            await honcho.deleteConclusion(copy.id).catch(() => undefined);
            continue;
          }
          writes.push(
            { memory: memoryKey(source), before: stateOf(each), after: null },
            { memory: memoryKey(target), before: null, after: stateOf(copy) },
          );
        }
        await record(writes);
        moved += writes.length / 2;
        if (forgotten.includes(false))
          throw new MemoryUnavailable("Honcho did not forget every fact it moved");
      }
    } catch (error) {
      if (
        !(
          error instanceof HonchoUnreachable ||
          error instanceof HonchoError ||
          error instanceof MemoryUnavailable
        )
      )
        throw error;
      return { moved, left: Math.max(total - moved, 1) };
    }
    if (moved > 0) await honcho.scheduleDream(peer, peer).catch(() => undefined);
    return { moved, left: 0 };
  }

  /**
   * Copies what each Bot and each team a Bot leads knows from the names an earlier version gave them,
   * by Hermes profile, to the ones by company Bot ID. The old facts stay, because that version may
   * still be put back, and a fact the new name has already is not copied twice.
   */
  async copyFromProfiles(botIds: ReadonlyMap<string, string>): Promise<void> {
    const honcho = this.spaces.private;
    const peers = new Map<string, string>();
    for (const [profile, botId] of botIds) {
      peers.set(peerOf({ kind: "bot", profile }), peerOf({ kind: "bot", profile: botId }));
      peers.set(
        peerOf({ kind: "team", lead: `bot:${profile}` }),
        peerOf({ kind: "team", lead: `bot:${botId}` }),
      );
    }
    const factsOf = async (peer: string) => {
      const found: Conclusion[] = [];
      for (let page = 1; ; page++) {
        const answer = await honcho.listConclusions({ observer_id: peer }, page, MOVE_BATCH);
        found.push(...answer.items);
        if (answer.items.length === 0 || found.length >= answer.total) return found;
      }
    };
    const about = (each: Conclusion) => peers.get(each.observed_id) ?? each.observed_id;
    for (const [old, peer] of peers) {
      const facts = await factsOf(old);
      if (facts.length === 0) continue;
      await honcho.ensurePeer(peer);
      const kept = new Set(
        (await factsOf(peer)).map((each) => JSON.stringify([each.observed_id, each.content])),
      );
      // Honcho lists the newest first; made oldest first, the copies keep that order.
      const missing = facts
        .filter((each) => !kept.has(JSON.stringify([about(each), each.content])))
        .reverse();
      for (const observed of new Set(missing.map(about))) await honcho.ensurePeer(observed);
      for (let at = 0; at < missing.length; at += MOVE_BATCH)
        await honcho.createConclusions(
          missing.slice(at, at + MOVE_BATCH).map((each) => ({
            content: each.content,
            observer_id: peer,
            observed_id: about(each),
          })),
        );
    }
  }
}

/** Runs `work` over `items`, `parallel` at a time, keeping the answers in order. */
async function inBatches<T, R>(
  items: readonly T[],
  parallel: number,
  work: (item: T) => Promise<R>,
): Promise<R[]> {
  const answers: R[] = [];
  for (let at = 0; at < items.length; at += parallel)
    answers.push(...(await Promise.all(items.slice(at, at + parallel).map(work))));
  return answers;
}
