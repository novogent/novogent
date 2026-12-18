import type {
  ChannelSetups,
  TELEGRAM_START_ERRORS,
  TelegramSetup,
  WhatsAppLink,
} from "@novogent/api/schemas/messaging";
import type {
  ScanAction,
  ScanEnd,
  ScanFailure,
  ScanRequest,
  ScanStart,
} from "@novogent/api/schemas/scan-requests";

import { effectiveTelegram, effectiveWhatsApp } from "../messaging/words.ts";

/** The words of why a link did not finish, in the messaging pages' own sentences. */
export type ScanFailureKey =
  | `messaging.whatsapp.failure.${NonNullable<WhatsAppLink["failure"]>}`
  | `messaging.telegram.failure.${NonNullable<TelegramSetup["failure"]>}`
  | `messaging.telegram.startFailed.${(typeof TELEGRAM_START_ERRORS)[number]}`;

/** Why a link of `app` did not finish, as the sentence its own setup page says it with. */
export function scanFailureKey(app: ScanEnd["app"], failure: ScanFailure | null): ScanFailureKey {
  const reason = failure ?? "unknown";
  if (app === "whatsapp")
    switch (reason) {
      case "restarted":
      case "claimed":
      case "no_owner":
      case "refused":
      case "service":
        return "messaging.whatsapp.failure.unknown";
      default:
        return `messaging.whatsapp.failure.${reason}`;
    }
  switch (reason) {
    case "restarted":
    case "claimed":
    case "no_owner":
    case "refused":
    case "not_saved":
      return `messaging.telegram.failure.${reason}`;
    case "unreachable":
    case "service":
    case "unknown":
      return `messaging.telegram.startFailed.${reason}`;
    default:
      return "messaging.telegram.startFailed.unknown";
  }
}

interface ScanCardBase {
  action: ScanAction;
  app: ScanEnd["app"];
  /** The Bot the link is for. */
  botId: string;
  mode: "self" | "spare" | null;
  /** The Bot's own line on what the link is for. */
  reason: string;
}

/**
 * What the card of a Bot's request for a scan shows. `hidden`: the chat does not hold the request
 * (yet). `ready`: nothing runs, and the person starts the link. `starting` (`installing` while
 * Hermes gets WhatsApp ready), `waiting` with the code and when it expires, `saving` and `done`
 * follow the link; `expired` and `failed` offer a new code. `forbidden`: this person may not start
 * it, and sees whether someone who may is at it.
 */
export type ScanCardView =
  | { kind: "hidden" }
  | (ScanCardBase &
      (
        | { kind: "ready" }
        | { kind: "starting"; installing: boolean }
        | { kind: "waiting"; qr: string; link: string | null; expiresAt: number | null }
        | { kind: "saving"; account: ScanEnd["account"] }
        | { kind: "done"; account: ScanEnd["account"]; username: string | null }
        | { kind: "expired" }
        | { kind: "failed"; failure: ScanFailureKey }
        | { kind: "forbidden"; following: boolean }
      ));

type Shown = Exclude<ScanCardView, { kind: "hidden" }>;

/** The Bot's link as the messaging pages read it, in the card's terms; null while there is none. */
function liveView(
  base: ScanCardBase,
  setups: ChannelSetups | null | undefined,
  now: number,
): Shown | null {
  if (base.app === "telegram") {
    const setup = setups?.telegram && effectiveTelegram(setups.telegram, now);
    if (!setup) return null;
    switch (setup.phase) {
      case "waiting":
        return {
          ...base,
          kind: "waiting",
          qr: setup.qr,
          link: setup.link,
          expiresAt: setup.expiresAt,
        };
      case "saving":
        return { ...base, kind: "saving", account: null };
      case "done":
        return { ...base, kind: "done", account: null, username: setup.username };
      case "expired":
        return { ...base, kind: "expired" };
      case "failed":
        return { ...base, kind: "failed", failure: scanFailureKey("telegram", setup.failure) };
    }
  }
  const link = setups?.whatsapp && effectiveWhatsApp(setups.whatsapp, now);
  if (!link) return null;
  switch (link.phase) {
    case "starting":
    case "installing":
      return { ...base, kind: "starting", installing: link.phase === "installing" };
    case "waiting":
      return link.qr
        ? { ...base, kind: "waiting", qr: link.qr, link: null, expiresAt: link.expiresAt }
        : { ...base, kind: "starting", installing: false };
    case "saving":
      return { ...base, kind: "saving", account: link.account };
    case "done":
      return { ...base, kind: "done", account: link.account, username: null };
    case "expired":
      return { ...base, kind: "expired" };
    case "failed":
      return { ...base, kind: "failed", failure: scanFailureKey("whatsapp", link.failure) };
  }
}

/** Whether a card shows a link still under way, which is worth reading closely. */
export const scanUnderWay = (view: ScanCardView) =>
  view.kind === "starting" || view.kind === "waiting" || view.kind === "saving";

/**
 * The card's state from the request as the server reads it, the Bot's link as the messaging pages
 * read it (`setups`, the owner's only) and what this person's own press did. A link the card's
 * server follows shows live; one that ended shows how; a link someone started elsewhere for the
 * same Bot shows while it runs.
 */
export function scanCardView(
  request: ScanRequest | undefined,
  setups: ChannelSetups | null | undefined,
  started: ScanStart["outcome"] | null,
  now = Date.now(),
): ScanCardView {
  if (!request || request.state === "missing") return { kind: "hidden" };
  const { action, app, botId, mode, reason, ended, following } = request;
  const base: ScanCardBase = { action, app, botId, mode, reason };
  if (!request.allowed || started === "forbidden")
    return ended?.outcome === "done" && !following
      ? { ...base, kind: "done", account: ended.account, username: ended.username }
      : { ...base, kind: "forbidden", following };
  const live = liveView(base, setups, now);
  if (following) return live ?? { ...base, kind: "starting", installing: false };
  if (ended?.outcome === "done")
    return { ...base, kind: "done", account: ended.account, username: ended.username };
  if (ended?.outcome === "expired") return { ...base, kind: "expired" };
  if (ended) return { ...base, kind: "failed", failure: scanFailureKey(app, ended.failure) };
  return live && scanUnderWay(live) ? live : { ...base, kind: "ready" };
}
