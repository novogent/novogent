import { followAccess } from "@novogent/auth/bot-access";
import { followRequests, requestsChanged } from "../company/access-requests";
import { pairing, type HermesHub } from "@novogent/hermes";
import { eventIterator } from "@orpc/server";

import { boardDesk } from "../company/board";
import { budgetDesk } from "../company/budget";
import { cardDesk } from "../company/cards";
import { colleagueDesk } from "../company/colleagues";
import { decisionDesk } from "../company/decisions";
import { goalDesk } from "../company/goals";
import { lookDesk } from "../company/looks";
import { organizationDesk } from "../company/organization";
import { pageProofs } from "../company/page-proofs";
import { putOffDesk } from "../company/put-off";
import { reminderDesk } from "../company/reminders";
import { waitDesk } from "../waits/start";
import { reportDesk } from "../company/reports";
import { offerDesk } from "../company/routine-offers";
import { seenDesk } from "../company/seen";
import { viewDesk } from "../company/views";
import { repeatDesk } from "../company/repeats";
import { followShares } from "../memory/sharing";
import { workLimitDesk } from "../company/work-limits";
import { ruleDesk } from "../company/rules";
import { datasetDesk } from "../company/data";
import { hears } from "../apps/collections";
import { appDesk } from "../apps/desk";
import type { Context } from "../context";
import { signedInProcedure } from "../index";
import { laterDesk } from "../later/send";
import { mailDesk } from "../mail/start";
import { forCaller } from "../live/for-caller";
import { groupsWatch } from "../live/group-live";
import { companyRoster } from "../live/company-roster";
import { streamFrom } from "../live/stream";
import { watchMenu } from "../menu";
import { notifierFor } from "../push/notifier";
import { repairDesk } from "../waiting/start";
import { liveEventSchema, type LiveEvent } from "../schemas/live";
import { companyRequests } from "./messaging";

type Emit = (event: LiveEvent) => void;

/** How long to wait before resolving Hermes again after it could not be found, at most. */
const HERMES_RETRY_MAX_MS = 30_000;

/** Names each company record that changes, from the desk that keeps it. */
function followCompany(context: Context, emit: Emit): () => void {
  const { db } = context;
  const releases = [
    decisionDesk(context).subscribe(() => emit({ type: "company", topic: "decisions" })),
    budgetDesk(context).subscribe(() => emit({ type: "company", topic: "budget" })),
    workLimitDesk(context).subscribe(() => emit({ type: "company", topic: "budget" })),
    goalDesk(context).subscribe(() => emit({ type: "company", topic: "goals" })),
    organizationDesk(context).subscribe(() => emit({ type: "company", topic: "organization" })),
    reportDesk(db).subscribe(() => emit({ type: "company", topic: "reports" })),
    boardDesk(context).subscribe(() => emit({ type: "company", topic: "board" })),
    cardDesk(context).subscribe(() => emit({ type: "company", topic: "cards" })),
    lookDesk(db).subscribe(() => emit({ type: "company", topic: "cards" })),
    offerDesk(db).subscribe(() => emit({ type: "company", topic: "cards" })),
    putOffDesk(db).subscribe((userId) => {
      if (userId === context.session?.user.id) emit({ type: "company", topic: "cards" });
    }),
    reminderDesk(db).subscribe((userId) => {
      if (userId === context.session?.user.id) emit({ type: "company", topic: "reminders" });
    }),
    colleagueDesk(db).subscribe((userId) => {
      if (userId === context.session?.user.id) emit({ type: "company", topic: "colleagues" });
    }),
    laterDesk(context).subscribe((userId) => {
      if (userId === context.session?.user.id) emit({ type: "company", topic: "later" });
    }),
    waitDesk(context).subscribe(() => emit({ type: "company", topic: "waits" })),
    mailDesk(context).subscribe(() => emit({ type: "company", topic: "mail" })),
    viewDesk(db).subscribe(() => emit({ type: "company", topic: "views" })),
    appDesk(db).subscribe(() => emit({ type: "company", topic: "apps" })),
    ruleDesk(db).subscribe(() => emit({ type: "company", topic: "rules" })),
    datasetDesk(context).subscribe(() => emit({ type: "company", topic: "data" })),
    followShares(db, () => emit({ type: "company", topic: "shares" })),
    repeatDesk(db).subscribe(() => emit({ type: "company", topic: "repeats" })),
    repairDesk(context).subscribe(() => emit({ type: "company", topic: "repairs" })),
    followAccess(db, () => emit({ type: "company", topic: "access" })),
  ];
  return () => {
    for (const release of releases) release();
  };
}

/** Names each collection whose records changed, when the person may read the one that did. */
function followAppRecords(
  { db }: Context,
  { id: userId, superadmin }: { id: string; superadmin?: boolean | null },
  emit: Emit,
): () => void {
  const viewer = { userId, owner: superadmin === true, shared: false };
  let stopped = false;
  const release = appDesk(db).followRecords((row) => {
    void hears(db, viewer, row)
      .then((heard) => {
        if (heard && !stopped)
          emit({ type: "appRecords", app: row.app, collection: row.collection });
      })
      // No caller waits on an emission; the page reads its records again when the stream reopens.
      // @allow-console
      .catch(console.error);
  });
  return () => {
    stopped = true;
    release();
  };
}

/** Sends how far the person read each conversation, first and whenever one of their devices moves it. */
function followSeen({ db }: Context, userId: string, emit: Emit): () => void {
  const desk = seenDesk(db);
  let stopped = false;
  let reading = false;
  let again = false;
  const send = async () => {
    again = true;
    if (reading) return;
    reading = true;
    try {
      while (again && !stopped) {
        again = false;
        const marks = await desk.all(userId);
        if (!stopped) emit({ type: "seen", marks });
      }
    } catch (error) {
      // No caller waits on an emission; the next change or a new stream reads the marks again.
      // @allow-console
      console.error(error);
    } finally {
      reading = false;
    }
  };
  const release = desk.subscribe((who) => {
    if (who === userId) void send();
  });
  void send();
  return () => {
    stopped = true;
    release();
  };
}

/**
 * Follows the roster, the groups and, with `requests`, the waiting access requests, each with its
 * current state first. While Hermes cannot be resolved, says so and tries again with a growing
 * pause, so the company's topics keep flowing meanwhile.
 */
function followHermes(
  context: Context,
  emit: ReturnType<typeof forCaller>["receive"],
  requests: boolean,
): () => void {
  const releases: (() => void)[] = [];
  let stopped = false;
  let wake: (() => void) | null = null;
  const hold = (release: () => void) => {
    if (stopped) release();
    else releases.push(release);
  };
  hold(companyRoster(context).subscribe((roster) => emit({ type: "roster", roster })));
  if (requests)
    hold(
      followRequests(context, companyRequests, (list) =>
        emit({ type: "requests", requests: list }),
      ),
    );
  const followed = (hub: HermesHub) => {
    const groups = groupsWatch(hub, context.db);
    void groups
      .ready()
      .catch(() => undefined)
      .then(() => {
        if (stopped) return;
        emit({ type: "groups", groups: groups.current() });
        hold(groups.subscribe((next) => emit({ type: "groups", groups: next })));
      });

    if (requests) hold(pairing.pairingWatch(hub).subscribe(() => requestsChanged(context.db)));
  };

  void (async () => {
    for (let tries = 0; !stopped; tries += 1) {
      try {
        const hub = await context.hermes();
        if (!stopped) followed(hub);
        return;
      } catch {
        if (stopped) return;
        emit({ type: "groups", groups: { status: "unreachable", groups: [] } });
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
   * Everything an open app follows, until the client disconnects: the roster and the list of groups
   * as this person may see them on every change, each company record that changes, each page a Bot that answers
   * this person wants drawn before it sends it, a Bot calling them, and for the superadmin the
   * people waiting to message a Bot. It is one stream because a browser keeps at most six HTTP/1.1 connections to a server and
   * every open stream holds one, across all of its tabs.
   */
  watch: signedInProcedure.output(eventIterator(liveEventSchema)).handler(async function* ({
    context,
    signal,
  }) {
    const superadmin = context.session.user.superadmin === true;
    yield* streamFrom<LiveEvent>((emit) => {
      // Before the roster and the groups, whose rows are unread by these marks.
      const seen = followSeen(context, context.session.user.id, emit);
      const company = followCompany(context, emit);
      const records = followAppRecords(context, context.session.user, emit);
      const menu = watchMenu(context.db, context.session.user.id, () => emit({ type: "menu" }));
      const own = forCaller(context, context.session.user.id, emit);
      const hermes = followHermes(context, own.receive, superadmin);
      const proofs = pageProofs(context.db).subscribe(context.session.user.id, (id) =>
        emit({ type: "proof", id }),
      );
      const calls = notifierFor(context.db).calls.subscribe(context.session.user.id, emit);
      return () => {
        calls();
        seen();
        company();
        records();
        menu();
        hermes();
        own.stop();
        proofs();
      };
    }, signal);
  }),
};
