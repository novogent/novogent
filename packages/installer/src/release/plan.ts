import { compareVersions } from "../detect/system";
import { isNewer, urgencyOf, type Built, type ReleaseManifest } from "./manifest";
import type { ReleaseState } from "./store";

// When a waiting release installs. All of it follows from the signed release, what runs here and
// the owner's settings; no text a Bot reads or writes takes part.

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * The times of a security update. `notice` is how long people know of it before it installs,
 * `latest` how long it waits for the Bots to be between turns, `postpone` how far an owner can put
 * it off, both from when the installation first saw it, and `retry` the wait after a failure.
 */
const TIMES = {
  security: { notice: HOUR, latest: 3 * DAY, postpone: 7 * DAY, retry: DAY },
  urgent: { notice: 15 * MINUTE, latest: DAY, postpone: DAY, retry: 6 * HOUR },
};
/** One press puts it off this long. */
export const POSTPONE_MS = DAY;
/** After an owner's delay ends, how long a not urgent one still waits for the Bots. */
const AFTER_POSTPONE = 12 * HOUR;
/** An update that failed this often waits for a person or a newer release. */
const MAX_FAILURES = 3;

/**
 * Whether this installation can update itself. `container`, `development`, `app` and `noService`
 * only announce: the image is replaced, a checkout pulled, the desktop app updates what it
 * installed, and without a service nothing would start the server again.
 */
export type UpdateWay = "here" | "container" | "development" | "app" | "noService";

/**
 * Why a waiting release does not install itself. `takenBack` is a release that ran here until a
 * person went back to the version before it, which an automatic update does not undo.
 */
export type Hold = "ordinary" | "way" | "hermes" | "shared" | "off" | "takenBack" | "failed";

export interface Plan {
  urgency: "urgent" | "security" | "ordinary";
  hold: Hold | null;
  /** From when it installs once the Bots are between turns, and by when it installs anyway. */
  from: number | null;
  latest: number | null;
  /** How far one more postponement puts it off; null when it cannot be put off any more. */
  postponeTo: number | null;
}

/** Notes a release the channel gave; the times of a security update run from when it was first seen. */
export function noteRelease(
  state: ReleaseState,
  envelope: string,
  release: ReleaseManifest,
  sameBuild: boolean,
  installed: Built,
  now: number,
): ReleaseState {
  const at = new Date(now).toISOString();
  const waits = isNewer(release, installed) ? urgencyOf(release, installed) : "ordinary";
  const becameUrgent = waits === "urgent" && state.urgentAt === null;
  return {
    ...state,
    envelope,
    seenAt: sameBuild ? (state.seenAt ?? at) : at,
    securityAt: waits === "ordinary" ? null : (state.securityAt ?? at),
    urgentAt: waits === "urgent" ? (state.urgentAt ?? at) : null,
    // A delay was given for what was known then; an urgent fix asks again.
    postponedUntil: waits === "ordinary" || becameUrgent ? null : state.postponedUntil,
    failed: sameBuild ? state.failed : [],
  };
}

export interface Here {
  installed: Built;
  way: UpdateWay;
  /** The installed Hermes's version; null when it cannot be read. */
  hermes: string | null;
  hermesShared: boolean;
  /** The last update installed this release, and an older version runs again. */
  takenBack: boolean;
}

/** The plan for `release` at `now`, or null when nothing newer waits. */
export function planRelease(
  release: ReleaseManifest,
  state: ReleaseState,
  here: Here,
  now: number,
): Plan | null {
  if (!isNewer(release, here.installed)) return null;
  const urgency = urgencyOf(release, here.installed);
  const needsHermes = here.hermes === null || compareVersions(here.hermes, release.minHermes) < 0;
  const hold: Hold | null =
    here.way !== "here"
      ? "way"
      : needsHermes
        ? "hermes"
        : urgency === "ordinary"
          ? "ordinary"
          : here.hermesShared
            ? "shared"
            : !state.automatic
              ? "off"
              : here.takenBack
                ? "takenBack"
                : state.failed.length >= MAX_FAILURES
                  ? "failed"
                  : null;
  if (hold || urgency === "ordinary")
    return { urgency, hold: hold ?? "ordinary", from: null, latest: null, postponeTo: null };

  const times = TIMES[urgency];
  const since = (at: string | null) => (at === null ? now : Date.parse(at));
  const first = since(urgency === "urgent" ? state.urgentAt : state.securityAt);
  const end = first + times.postpone;
  // Bounded again here, so a hand-changed record cannot put a security update off for ever.
  const postponed = state.postponedUntil
    ? Math.min(Date.parse(state.postponedUntil), end)
    : Number.NEGATIVE_INFINITY;
  const lastFailure = state.failed.at(-1);
  const from = Math.max(
    since(state.seenAt) + times.notice,
    postponed,
    lastFailure ? Date.parse(lastFailure) + times.retry : Number.NEGATIVE_INFINITY,
  );
  const latest = Math.max(
    from,
    first + times.latest,
    urgency === "urgent" ? Number.NEGATIVE_INFINITY : postponed + AFTER_POSTPONE,
  );
  const next = Math.min(Math.max(now, from) + POSTPONE_MS, end);
  return { urgency, hold, from, latest, postponeTo: next > Math.max(now, from) ? next : null };
}

/** Whether a plan installs now, given whether some Bot is in the middle of a turn. */
export const isDue = (plan: Plan, working: boolean, now: number): boolean =>
  plan.hold === null &&
  plan.from !== null &&
  plan.latest !== null &&
  now >= plan.from &&
  (!working || now >= plan.latest);
