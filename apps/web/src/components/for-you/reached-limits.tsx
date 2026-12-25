import { limitStanding } from "@novogent/core";
import { useReachedLimit, type ReachedLimit } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CircleAlert } from "lucide-react";

import { Notice } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";
import { orpc } from "@/utils/orpc";

import { RemoveItem } from "./put-off";

/**
 * The limits on work that hold routines and tasks back now, one card each: which work used most,
 * when it goes on by itself, and the press that lets it go on today.
 */
export function ReachedLimits({ limits }: { limits: readonly ReachedLimit[] }) {
  if (limits.length === 0) return null;
  return (
    <ul id="for-you-limits" className="flex flex-col gap-3">
      {limits.map((limit) => (
        <li key={`${limit.of}:${limit.botId ?? limit.team ?? "company"}`}>
          <ReachedCard limit={limit} />
        </li>
      ))}
    </ul>
  );
}

/** A removed limit, named by whose it is. */
export function LimitTitle({ limit }: { limit: ReachedLimit }) {
  return useLimitWords(limit).title;
}

function useLimitWords(limit: ReachedLimit) {
  const botName = useBotNames();
  // The budget names the lead of every team; only a team's limit has to ask for it.
  const budget = useQuery({
    ...orpc.budget.state.queryOptions(),
    enabled: limit.team !== null,
    meta: { ownErrorState: true },
  });
  const teamName = (lead: string) =>
    budget.data?.teams.find((team) => team.lead === lead)?.name ?? "";
  return useReachedLimit(limit, { botName, teamName });
}

function ReachedCard({ limit }: { limit: ReachedLimit }) {
  const { t } = useTranslation();
  const { title, lines, allowLabel, allowing, allow, opens } = useLimitWords(limit);
  const look = buttonVariants({ size: "sm" });
  return (
    <Notice tone="warning" icon={<CircleAlert />} data-limit={limit.of}>
      <h2 className="font-medium">{title}</h2>
      {lines.map((line) => (
        <p key={line} className="mt-0.5 break-words text-ink-2">
          {line}
        </p>
      ))}
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="primary"
          data-action="allow-more"
          busy={allowing}
          onClick={allow}
        >
          {allowLabel}
        </Button>
        {opens?.kind === "routine" ? (
          <Link
            to="/bots/$botId/routines/$routineId"
            params={{ botId: opens.botId, routineId: opens.id }}
            data-action="open-work"
            className={look}
          >
            {t("company.budget.limits.card.openRoutine")}
          </Link>
        ) : opens ? (
          <Link
            to="/board/$cardId"
            params={{ cardId: opens.id }}
            data-action="open-work"
            className={look}
          >
            {t("company.budget.limits.card.openCard")}
          </Link>
        ) : null}
        <Link to="/company/budget" className={look}>
          {t("company.budget.limits.card.change")}
        </Link>
        <RemoveItem size="sm" standing={limitStanding(limit)} />
      </div>
    </Notice>
  );
}
