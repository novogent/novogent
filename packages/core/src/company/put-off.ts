import type { Ask } from "@novogent/api/schemas/chat";
import type { DecisionView } from "@novogent/api/schemas/company";
import type { BlockedCard } from "@novogent/api/schemas/hub";
import type { AccessRequest } from "@novogent/api/schemas/messaging";
import type { WorkPlea } from "@novogent/api/schemas/pleas";
import { awayUntil, type PutOff } from "@novogent/api/schemas/put-off";
import type { Repair } from "@novogent/api/schemas/repairs";

import { waitingCards, type RosterRow } from "../roster.ts";

/** What a waiting item is called, how it stands and when it closes, for putting it off. */
export interface Standing {
  /** Its key in For you's list, which `put_off` keeps. */
  key: string;
  /** Changes when the item asks something new, which brings it back at once. */
  mark: string;
  /** When it closes or is due, epoch ms; it is back before that. */
  deadline: number | null;
}

export const decisionStanding = (view: Pick<DecisionView, "id" | "deadline">): Standing => ({
  key: `decision:${view.id}`,
  mark: "",
  deadline: view.deadline,
});

export const askStanding = ({
  bot,
  ask,
  group,
}: {
  bot: { id: string };
  ask: Ask;
  group?: { id: string };
}): Standing => ({
  key: `ask:${group?.id ?? bot.id}:${ask.id}`,
  mark: "",
  deadline: ("expiresAt" in ask ? ask.expiresAt : undefined) ?? null,
});

/** A card blocked again, by a new question or because its work failed, is a new thing to answer. */
export const cardStanding = (card: Pick<BlockedCard, "id" | "kind" | "since">): Standing => ({
  key: `card:${card.id}`,
  mark: `${card.kind}:${card.since ?? ""}`,
  deadline: null,
});

export const requestStanding = (
  request: Pick<AccessRequest, "botId" | "platform" | "requestId">,
): Standing => ({
  key: `request:${request.botId}:${request.platform}:${request.requestId}`,
  mark: "",
  deadline: null,
});

/** Repaired, it is a new card: it offers to run what failed. */
export const repairStanding = ({
  id,
  cause,
  since,
  fixed,
}: Pick<Repair, "id" | "cause" | "since" | "fixed">): Standing => ({
  key: `repair:${id}`,
  mark: fixed ? "fixed" : `${cause}:${since}`,
  deadline: null,
});

/** One more person who asks is something new to answer. */
export const pleaStanding = ({ botId, since, people }: WorkPlea): Standing => ({
  key: `plea:${botId ?? "company"}`,
  mark: `${since}:${people.length}`,
  deadline: null,
});

/** A limit reached again, in its next day, week or month, is a new card. */
export const limitStanding = (limit: {
  of: string;
  botId: string | null;
  team: string | null;
  reachedAt: number | null;
}): Standing => ({
  key: `limit:${limit.of}:${limit.botId ?? limit.team ?? "company"}`,
  mark: String(limit.reachedAt ?? ""),
  deadline: null,
});

export type PutOffs = ReadonlyMap<string, PutOff>;

export const putOffsOf = (items: readonly PutOff[]): PutOffs =>
  new Map(items.map((each) => [each.item, each]));

/** An item the person put off, and when it is back. */
export interface Away<T> {
  item: T;
  until: number;
}

/** What waits now and what the person put off, the next one back first. */
export function splitPutOff<T>(
  items: readonly T[],
  standing: (item: T) => Standing,
  putOffs: PutOffs,
  now: number,
): { here: T[]; away: Away<T>[] } {
  const here: T[] = [];
  const away: Away<T>[] = [];
  for (const item of items) {
    const at = standing(item);
    const until = awayUntil(putOffs.get(at.key), at, now);
    if (until === null) here.push(item);
    else away.push({ item, until });
  }
  return { here, away: away.sort((a, b) => a.until - b.until) };
}

/** The Bots whose waiting question the person put off, so nothing counts them as waiting. */
export const botsPutOff = (
  rows: readonly RosterRow[],
  putOffs: PutOffs,
  now: number,
): ReadonlySet<string> =>
  new Set(
    splitPutOff(waitingCards([...rows]), askStanding, putOffs, now).away.map(
      ({ item }) => item.bot.id,
    ),
  );
