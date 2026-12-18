import { z } from "zod";

import { HermesApiError } from "./api";
import type { HermesHub } from "./hub";
import { assertProfileName } from "./profile-name";

// Who may message a Bot from Telegram or WhatsApp. When someone new writes to a Bot whose channel
// asks first, Hermes holds their request for an hour (its "pairing") and tells them to wait; one
// approval lets them in. Each profile keeps its own lists (`/api/pairing?profile=`). Hermes has no
// way to turn one request down, so "Not now" only hides it here until it runs out on its own.

const pendingSchema = z.object({
  platform: z.string(),
  request_id: z.string(),
  user_id: z.string(),
  user_name: z.string().nullish(),
  age_minutes: z.number().nullish(),
});
const approvedSchema = z.object({
  platform: z.string(),
  user_id: z.string(),
  user_name: z.string().nullish(),
  approved_at: z.number().nullish(),
});
const listSchema = z.object({
  pending: z.array(pendingSchema),
  approved: z.array(approvedSchema),
});
const approvedResultSchema = z.object({ ok: z.boolean() });

/** Someone asking to message a Bot. Codes never leave Hermes; the request id approves it. */
export interface PairingRequest {
  profile: string;
  platform: string;
  requestId: string;
  userId: string;
  userName: string;
  /** Milliseconds since the epoch, to the minute as Hermes counts, so a re-read keeps the order. */
  at: number;
}

/** Someone a Bot answers on a platform. */
export interface PairedPerson {
  platform: string;
  userId: string;
  userName: string;
  at: number | null;
}

export interface PairingLists {
  pending: PairingRequest[];
  approved: PairedPerson[];
}

/** Hermes's lists for a profile; requests an older Hermes cannot approve by id are left out. */
export async function readPairing(
  hub: HermesHub,
  profile: string,
  now = Date.now(),
): Promise<PairingLists> {
  assertProfileName(profile);
  const raw = await hub.api.request("GET", "/api/pairing", {
    profile,
    schema: listSchema,
    timeoutMs: 20_000,
  });
  return pairingFrom(profile, raw, now);
}

export function pairingFrom(
  profile: string,
  raw: z.infer<typeof listSchema>,
  now: number,
): PairingLists {
  const minute = Math.floor(now / 60_000);
  return {
    pending: raw.pending
      .filter((entry) => entry.request_id)
      .map((entry) => ({
        profile,
        platform: entry.platform,
        requestId: entry.request_id,
        userId: entry.user_id,
        userName: entry.user_name ?? "",
        at: (minute - (entry.age_minutes ?? 0)) * 60_000,
      })),
    approved: raw.approved.map((entry) => ({
      platform: entry.platform,
      userId: entry.user_id,
      userName: entry.user_name ?? "",
      at: entry.approved_at ? Math.round(entry.approved_at * 1000) : null,
    })),
  };
}

/** Lets someone in; they can message the Bot at once. False when the request ran out. */
export async function approve(
  hub: HermesHub,
  profile: string,
  platform: string,
  requestId: string,
): Promise<boolean> {
  assertProfileName(profile);
  try {
    await hub.api.request("POST", "/api/pairing/approve", {
      body: { platform, request_id: requestId, profile },
      schema: approvedResultSchema,
      timeoutMs: 20_000,
    });
    return true;
  } catch (error) {
    if (error instanceof HermesApiError && error.status === 404) return false;
    throw error;
  }
}

/** Stops letting someone in on one platform; they would have to ask again. False when unknown. */
export async function revoke(
  hub: HermesHub,
  profile: string,
  platform: string,
  userId: string,
): Promise<boolean> {
  assertProfileName(profile);
  try {
    await hub.api.request("POST", "/api/pairing/revoke", {
      body: { platform, user_id: userId, profile },
      schema: approvedResultSchema,
      timeoutMs: 20_000,
    });
    return true;
  } catch (error) {
    if (error instanceof HermesApiError && error.status === 404) return false;
    throw error;
  }
}

/** How long Hermes keeps a request, and so how long "Not now" hides one. */
const REQUEST_TTL_MS = 60 * 60_000;
/** A request appears without a word from Hermes when its signal is missed; look now and then. */
const POLL_MS = 60_000;
const SIGNAL_SETTLE_MS = 300;

const requestKey = (request: Pick<PairingRequest, "profile" | "platform" | "requestId">) =>
  `${request.profile}\n${request.platform}\n${request.requestId}`;

/**
 * Every Bot's waiting requests on one Hermes, kept current while anyone listens: read again on
 * Hermes's `pairing.changed` signal and every minute, and told to listeners only when the list
 * moved. Requests put aside with {@link PairingWatch.dismiss} stay hidden for everyone.
 */
export class PairingWatch {
  private readonly listeners = new Set<(requests: PairingRequest[]) => void>();
  private readonly dismissed = new Map<string, number>();
  private requests: PairingRequest[] | null = null;
  private signature = "";
  private timer: ReturnType<typeof setTimeout> | null = null;
  private settle: ReturnType<typeof setTimeout> | null = null;
  private unsubscribe: (() => void) | null = null;
  private reading: Promise<PairingRequest[]> | null = null;
  /** Each wake's poll loop runs only until the next sleep. */
  private generation = 0;

  constructor(
    private readonly hub: HermesHub,
    private readonly options: { pollMs?: number } = {},
  ) {}

  /** The waiting requests now, newest first; read from Hermes unless a listener keeps them current. */
  async current(): Promise<PairingRequest[]> {
    return this.requests && this.listeners.size > 0
      ? this.withoutDismissed(this.requests)
      : this.withoutDismissed(await this.read());
  }

  /** Calls `listener` with the whole list whenever it moves. Returns the unsubscribe function. */
  subscribe(listener: (requests: PairingRequest[]) => void): () => void {
    this.listeners.add(listener);
    if (this.listeners.size === 1) this.wake();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.sleep();
    };
  }

  /** Reads Hermes again now, as after an approval. */
  async refresh(): Promise<PairingRequest[]> {
    return this.withoutDismissed(await this.read());
  }

  /** Hides a request for as long as Hermes keeps it. */
  dismiss(request: Pick<PairingRequest, "profile" | "platform" | "requestId">): void {
    this.dismissed.set(requestKey(request), Date.now() + REQUEST_TTL_MS);
    if (this.requests) this.publish(this.requests, true);
  }

  close(): void {
    this.listeners.clear();
    this.sleep();
  }

  /** `requests` without the ones put aside, newest first. */
  withoutDismissed(requests: PairingRequest[]): PairingRequest[] {
    const now = Date.now();
    for (const [key, until] of this.dismissed) if (until <= now) this.dismissed.delete(key);
    return requests
      .filter((request) => !this.dismissed.has(requestKey(request)))
      .sort((a, b) => b.at - a.at || a.requestId.localeCompare(b.requestId));
  }

  private read(): Promise<PairingRequest[]> {
    this.reading ??= (async () => {
      const now = Date.now();
      const bots = await this.hub.listBots();
      const lists = await Promise.all(
        bots.map((bot) =>
          readPairing(this.hub, bot.name, now).then(
            (lists) => lists.pending,
            // One Bot's store that does not answer must not hide every other Bot's requests.
            () => this.requests?.filter((request) => request.profile === bot.name) ?? [],
          ),
        ),
      );
      const requests = lists.flat();
      this.publish(requests, false);
      return requests;
    })().finally(() => {
      this.reading = null;
    });
    return this.reading;
  }

  private publish(requests: PairingRequest[], force: boolean): void {
    this.requests = requests;
    const visible = this.withoutDismissed(requests);
    const signature = visible.map(requestKey).join("|");
    if (!force && signature === this.signature) return;
    this.signature = signature;
    for (const listener of this.listeners) listener(visible);
  }

  private wake(): void {
    this.unsubscribe ??= this.hub.bot("default").subscribe((event) => {
      if (event.type !== "changed" || event.what !== "pairing") return;
      if (this.settle) clearTimeout(this.settle);
      this.settle = setTimeout(() => {
        this.settle = null;
        void this.read().catch(() => undefined);
      }, SIGNAL_SETTLE_MS);
    });
    const generation = ++this.generation;
    const loop = () => {
      void this.read()
        .catch(() => undefined)
        .finally(() => {
          if (generation !== this.generation) return;
          this.timer = setTimeout(loop, this.options.pollMs ?? POLL_MS);
          this.timer.unref?.();
        });
    };
    loop();
  }

  private sleep(): void {
    this.generation += 1;
    this.unsubscribe?.();
    this.unsubscribe = null;
    if (this.timer) clearTimeout(this.timer);
    if (this.settle) clearTimeout(this.settle);
    this.timer = null;
    this.settle = null;
  }
}

const watches = new WeakMap<HermesHub, PairingWatch>();

/** The one watch of waiting requests on this Hermes. */
export function pairingWatch(hub: HermesHub): PairingWatch {
  let watch = watches.get(hub);
  if (!watch) {
    watch = new PairingWatch(hub);
    watches.set(hub, watch);
  }
  return watch;
}
