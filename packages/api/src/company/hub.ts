import { kanban } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";

import type { Access } from "../access/access";
import { seesCard } from "../access/filters";
import type { BlockedCard, HubBoard } from "../schemas/hub";
import { BindingError } from "./bindings";
import { CardGone, CardRefused } from "./board";
import {
  boardRouteSnapshot,
  boardValue,
  onBoard,
  registerCard,
  withCompanyCard,
} from "./company-board";
import { directoryOf, historicalOwners } from "./identity";
import { companyHomes, type CompanySource } from "./installations";

/** The Bot a board card's profile name stands for now, which is the one Hermes would wake. */
async function holderOf(
  source: CompanySource,
  installationId: string,
  { assignee }: { assignee?: string | null },
): Promise<string | null> {
  if (!assignee) return null;
  const owner = await historicalOwners(
    { directory: directoryOf(source.db), installationId },
    new Set([assignee]),
  );
  return owner(assignee, Date.now()) ?? null;
}

const ms = (seconds: number | null | undefined) =>
  typeof seconds === "number" ? seconds * 1000 : null;

const kindOf = (stuck: kanban.Stuck, value: string | null | undefined): BlockedCard["kind"] => {
  if (stuck !== "asked") return stuck;
  return value === "needs_input" || value === "capability" || value === "transient"
    ? value
    : "other";
};

async function readHome(
  source: CompanySource,
  home: Awaited<ReturnType<typeof companyHomes>>[number],
): Promise<HubBoard> {
  const [asks, active] = await Promise.all([
    onBoard(source, home, { op: "blockedOnPerson" }).catch(() => null),
    onBoard(source, home, { op: "activeWorkers" }).catch(() => null),
  ]);
  const blocked =
    asks?.op === "blockedOnPerson" && "value" in asks.outcome ? asks.outcome.value : null;
  const workers =
    active?.op === "activeWorkers" && "value" in active.outcome ? active.outcome.value : null;
  const names = new Set<string>();
  for (const { card } of blocked ?? []) if (card.assignee) names.add(card.assignee);
  for (const worker of workers ?? []) {
    const name = worker.task_assignee ?? worker.profile;
    if (name) names.add(name);
  }
  const owner = await historicalOwners(
    { directory: directoryOf(source.db), installationId: home.id },
    names,
  );
  const assigned = (name: string | null | undefined, at: number | null | undefined) =>
    name ? (owner(name, ms(at)) ?? null) : null;
  const board: HubBoard = {
    blocked: [],
    working: [],
    boardRead: blocked !== null && workers !== null,
  };
  const { hidden, pending, index } = await boardRouteSnapshot(source);
  const reference = async (id: string) => {
    const key = home.id + "/" + id;
    if (hidden.has(key)) return null;
    const route = index.get(key) ?? (await registerCard(source, home, id).catch(() => null));
    if (!route) board.boardRead = false;
    return route?.id;
  };
  for (const { card, stuck, reason, since } of blocked ?? []) {
    if (card.idempotency_key && pending.has(card.idempotency_key)) continue;
    const id = await reference(card.id);
    if (!id) continue;
    board.blocked.push({
      id,
      title: card.title,
      botId: assigned(card.assignee, since),
      kind: kindOf(stuck, card.block_kind),
      reason,
      since: ms(since),
    });
  }
  for (const worker of workers ?? []) {
    const id = await reference(worker.task_id);
    if (!id) continue;
    board.working.push({
      id,
      title: worker.task_title ?? "",
      botId: assigned(worker.task_assignee ?? worker.profile, worker.started_at),
      startedAt: ms(worker.started_at),
    });
  }
  return board;
}

/** A missing home or worker feed leaves the remaining cards visible. */
export async function readBoard(source: CompanySource): Promise<HubBoard> {
  const homes = await companyHomes(source.db);
  const parts = await Promise.all(homes.map((home) => readHome(source, home).catch(() => null)));
  return {
    blocked: parts
      .flatMap((part) => part?.blocked ?? [])
      .sort((a, b) => (b.since ?? 0) - (a.since ?? 0)),
    working: parts.flatMap((part) => part?.working ?? []),
    boardRead: parts.length > 0 && parts.every((part) => part?.boardRead),
  };
}

/**
 * Answers a card waiting on a person: the answer becomes a comment in the person's name, which the
 * card's worker reads when it wakes, and Hermes sends the card back to where it left off. A failed
 * card is tried again with or without words; any other needs them.
 */
export async function answerCard(
  source: CompanySource & { access: Access },
  input: { id: string; text: string },
  author: string,
): Promise<{ id: string }> {
  return withCompanyCard(source, input.id, async (home, id) => {
    const read = await onBoard(source, home, { op: "readCardDetail", id });
    if (read.op !== "readCardDetail") throw new BindingError("mismatch");
    const detail = boardValue(read.outcome);
    if (!detail) throw new CardGone(input.id);
    const card = detail.task;
    if (card.id !== id) throw new BindingError("mismatch");
    if (!seesCard(source.access, { botId: await holderOf(source, home.id, card) }))
      throw new CardGone(input.id);
    const wait = kanban.waitsOnPerson(card, detail.events);
    if (!wait) throw new CardRefused(input.id);
    if (!input.text && wait.stuck !== "failed") throw new ORPCError("BAD_REQUEST");
    if (input.text) {
      const comment = await onBoard(source, home, { op: "comment", id, body: input.text, author });
      if (comment.op !== "comment") throw new BindingError("mismatch");
      boardValue(comment.outcome);
    }
    // Hermes holds a ready card until it forgets what the attempt failed on, and it forgets that
    // only when it releases a parked one.
    if (card.status === "ready") {
      const park = await onBoard(source, home, { op: "schedule", id, reason: "Trying again" });
      if (park.op !== "schedule") throw new BindingError("mismatch");
      boardValue(park.outcome);
    }
    const release = await onBoard(source, home, { op: "makeReady", id });
    if (release.op !== "makeReady") throw new BindingError("mismatch");
    const released = boardValue(release.outcome);
    if (!released) throw new CardGone(input.id);
    if (released.id !== id) throw new BindingError("mismatch");
    return { id: input.id };
  });
}
