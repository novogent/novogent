import { pairing, type HermesHub } from "@novogent/hermes";
import { eventIterator } from "@orpc/server";

import { boardDesk } from "../company/board";
import { budgetDesk } from "../company/budget";
import { cardDesk } from "../company/cards";
import { decisionDesk } from "../company/decisions";
import { goalDesk } from "../company/goals";
import { organizationDesk } from "../company/organization";
import { pageProofs } from "../company/page-proofs";
import { reportDesk } from "../company/reports";
import { viewDesk } from "../company/views";
import { appDesk } from "../apps/desk";
import type { Context } from "../context";
import { signedInProcedure } from "../index";
import { groupsWatch } from "../live/group-live";
import { rosterWatch } from "../live/roster";
import { streamFrom } from "../live/stream";
import { liveEventSchema, type LiveEvent } from "../schemas/live";
import { toRequest } from "./messaging";

type Emit = (event: LiveEvent) => void;

/** How long to wait before resolving Hermes again after it could not be found, at most. */
const HERMES_RETRY_MAX_MS = 30_000;

/** Names each company record that changes, from the desk that keeps it. */
function followCompany(context: Context, emit: Emit): () => void {
  const { db, hermes } = context;
  const releases = [
    decisionDesk(db, hermes).subscribe(() => emit({ type: "company", topic: "decisions" })),
    budgetDesk(db, hermes).subscribe(() => emit({ type: "company", topic: "budget" })),
    goalDesk(db, hermes).subscribe(() => emit({ type: "company", topic: "goals" })),
    organizationDesk(db, hermes).subscribe(() => emit({ type: "company", topic: "organization" })),
    reportDesk(db).subscribe(() => emit({ type: "company", topic: "reports" })),
    boardDesk(db, hermes).subscribe(() => emit({ type: "company", topic: "board" })),
    cardDesk(db, hermes).subscribe(() => emit({ type: "company", topic: "cards" })),
    viewDesk(db).subscribe(() => emit({ type: "company", topic: "views" })),
    appDesk(db).subscribe(() => emit({ type: "company", topic: "apps" })),
  ];
  return () => {
    for (const release of releases) release();
  };
}

/**
 * Follows the roster, the groups and, with `requests`, the waiting access requests, each with its
 * current state first. While Hermes cannot be resolved, says so and tries again with a growing
 * pause, so the company's topics keep flowing meanwhile.
 */
function followHermes(context: Context, emit: Emit, requests: boolean): () => void {
  const releases: (() => void)[] = [];
  let stopped = false;
  let wake: (() => void) | null = null;
  const hold = (release: () => void) => {
    if (stopped) release();
    else releases.push(release);
  };
  const followed = (hub: HermesHub) => {
    const roster = rosterWatch(hub);
    emit({ type: "roster", roster: roster.current() });
    hold(roster.subscribe((next) => emit({ type: "roster", roster: next })));

    const groups = groupsWatch(hub);
    void groups
      .ready()
      .catch(() => undefined)
      .then(() => {
        if (stopped) return;
        emit({ type: "groups", groups: groups.current() });
        hold(groups.subscribe((next) => emit({ type: "groups", groups: next })));
      });

    if (!requests) return;
    const waiting = pairing.pairingWatch(hub);
    let heard = false;
    hold(
      waiting.subscribe((list) => {
        heard = true;
        emit({ type: "requests", requests: list.map((request) => toRequest(hub, request)) });
      }),
    );
    void waiting.current().then(
      (list) => {
        if (!stopped && !heard)
          emit({ type: "requests", requests: list.map((request) => toRequest(hub, request)) });
      },
      () => {
        if (!stopped && !heard) emit({ type: "requests", requests: null });
      },
    );
  };

  void (async () => {
    for (let tries = 0; !stopped; tries += 1) {
      try {
        const hub = await context.hermes();
        if (!stopped) followed(hub);
        return;
      } catch {
        if (stopped) return;
        emit({
          type: "roster",
          roster: { status: "unreachable", bots: [], sections: [], canSort: false },
        });
        emit({ type: "groups", groups: { status: "unreachable", groups: [] } });
        if (requests) emit({ type: "requests", requests: null });
      }
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, Math.min(HERMES_RETRY_MAX_MS, 2_000 * 2 ** tries));
        wake = () => {
          clearTimeout(timer);
          resolve();
        };
      });
      wake = null;
    }
  })();

  return () => {
    stopped = true;
    wake?.();
    for (const release of releases) release();
  };
}

export const liveRouter = {
  /**
   * Everything an open app follows, until the client disconnects: the whole roster and the whole
   * list of groups on every change, each company record that changes, each page a Bot that answers
   * this person wants drawn before it sends it, and for the superadmin the people waiting to message
   * a Bot. It is one stream because a browser keeps at most six HTTP/1.1 connections to a server and
   * every open stream holds one, across all of its tabs.
   */
  watch: signedInProcedure.output(eventIterator(liveEventSchema)).handler(async function* ({
    context,
    signal,
  }) {
    const superadmin = context.session.user.superadmin === true;
    yield* streamFrom<LiveEvent>((emit) => {
      const company = followCompany(context, emit);
      const hermes = followHermes(context, emit, superadmin);
      const proofs = pageProofs.subscribe(context.session.user.id, (id) =>
        emit({ type: "proof", id }),
      );
      return () => {
        company();
        hermes();
        proofs();
      };
    }, signal);
  }),
};
