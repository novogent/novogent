import type { RoutineOffer } from "@novogent/api/schemas/routine-offers";
import { useRoutineOffer } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useNavigate } from "@tanstack/react-router";
import { CalendarClock } from "lucide-react";
import { useId } from "react";

import { Notice } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

/** The routines Bots suggested, each with its time, its reason, Set it up and No, thanks. */
export function RoutineOffers({ offers }: { offers: readonly RoutineOffer[] }) {
  if (offers.length === 0) return null;
  return (
    <ul data-routine-offers={offers.length} className="flex flex-col gap-3">
      {offers.map((offer) => (
        <li key={offer.id}>
          <OfferCard offer={offer} />
        </li>
      ))}
    </ul>
  );
}

function OfferCard({ offer }: { offer: RoutineOffer }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const title = useId();
  const botName = useBotNames();
  const { name, why, instruction, accounts, sends } = offer;
  const { when, busy, settingUp, setUp, decline } = useRoutineOffer(
    offer,
    (params) => void navigate({ to: "/bots/$botId/routines/$routineId", params }),
  );
  return (
    <Notice icon={<CalendarClock />} data-offer={offer.id} role="group" aria-labelledby={title}>
      <p className="text-footnote text-ink-2">
        {t("readyJobs.offer.title", { bot: botName(offer.botId) })}
      </p>
      <h2 id={title} className="font-medium break-words">
        {name}
      </h2>
      <p className="mt-0.5 text-pretty break-words">{why}</p>
      <p className="mt-0.5 text-footnote text-pretty text-ink-2">
        {[
          when,
          ...(accounts.length > 0
            ? [
                t("readyJobs.offer.accounts", {
                  accounts: new Intl.ListFormat(i18n.language).format(accounts),
                }),
              ]
            : []),
        ].join(" · ")}
      </p>
      {sends ? (
        <p className="mt-0.5 text-footnote text-pretty text-ink-2">{t("readyJobs.offer.trial")}</p>
      ) : null}
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center text-footnote font-medium text-ink-2">
          {t("readyJobs.offer.what")}
        </summary>
        <p className="pb-2 text-footnote whitespace-pre-wrap break-words">{instruction}</p>
      </details>
      <div className="mt-1 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="primary"
          data-action="set-up-offer"
          busy={settingUp}
          disabled={busy}
          onClick={setUp}
        >
          {t("readyJobs.offer.setUp")}
        </Button>
        <Button size="sm" data-action="decline-offer" disabled={busy} onClick={decline}>
          {t("readyJobs.offer.decline")}
        </Button>
      </div>
    </Notice>
  );
}
