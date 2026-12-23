import type {
  OfferOutcome,
  SettingChoice,
  SettingsOffer,
} from "@novogent/api/schemas/settings-offers";

import { centsFrom, dollarsText } from "../company/policy.ts";

/**
 * What the card of the settings a Bot offers shows. `hidden`: the chat does not hold the offer
 * (yet), so there is nothing to draw. `failed`: some setting of the last press was not saved, and
 * the person can press again.
 */
export type OfferCardView =
  | { kind: "hidden" }
  | {
      kind: "form";
      revision: string;
      reason: string;
      suggested: SettingChoice[];
      current: SettingChoice[];
      failed: boolean;
    }
  | { kind: "forbidden" }
  | { kind: "applied" }
  | { kind: "declined" };

/**
 * The card's state from the offer as the server reads it and from how this person's own answer
 * went. Their answer wins over the offer read before it.
 */
export function offerCardView(
  offer: SettingsOffer | undefined,
  outcome: OfferOutcome | null,
): OfferCardView {
  if (outcome?.outcome === "applied" || outcome?.outcome === "declined")
    return { kind: outcome.outcome };
  if (!offer || offer.state === "missing") return { kind: "hidden" };
  if (offer.state === "answered") return { kind: offer.outcome };
  if (!offer.allowed || outcome?.outcome === "forbidden") return { kind: "forbidden" };
  return {
    kind: "form",
    revision: offer.revision,
    reason: offer.reason,
    suggested: offer.suggested,
    current: offer.current,
    failed: outcome?.outcome === "failed",
  };
}

/** What the person changed on the card so far; the spending limit as they type it. */
export interface OfferDraft {
  choices: Partial<Record<SettingChoice["setting"], SettingChoice>>;
  spend: string | null;
}

export const EMPTY_OFFER_DRAFT: OfferDraft = { choices: {}, spend: null };

/** The spending limit in the card's field: as typed, else as the Bot suggests it. */
export const offeredSpend = (dollars: number, draft: OfferDraft): string =>
  draft.spend ?? dollarsText(Math.round(dollars * 100));

/** The card's settings with the person's changes; null while the typed limit is not an amount. */
export function offerChoices(
  suggested: readonly SettingChoice[],
  draft: OfferDraft,
): SettingChoice[] | null {
  const choices: SettingChoice[] = [];
  for (const each of suggested) {
    if (each.setting !== "spendLimit") {
      choices.push(draft.choices[each.setting] ?? each);
      continue;
    }
    const cents = centsFrom(offeredSpend(each.value, draft));
    if (cents === null) return null;
    choices.push({ setting: "spendLimit", value: cents / 100 });
  }
  return choices;
}
