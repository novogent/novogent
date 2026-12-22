import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Skeleton, SkeletonGroup } from "@novogent/ui/components/skeleton";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";

import { BotFace } from "@/components/bot-face";
import { HermesRepairLink } from "@/components/settings/hermes-offline";
import { useShell } from "@/components/shell/shell-context";

import type { Density } from "./row";

/** Rows of bones while the roster loads; they fade in only after 120 ms, so a quick load never flashes. */
export function RosterSkeleton({ density }: { density: Density }) {
  const { t } = useTranslation();
  const roomy = density === "roomy";
  return (
    <SkeletonGroup label={t("roster.loading")} className={cn(!roomy && "px-2")}>
      {[0.62, 0.48, 0.55].map((width) => (
        <div
          key={width}
          className={cn(
            "flex items-center",
            roomy ? "gap-3.5 py-2.5 pe-5 ps-5" : "gap-2.5 px-2 py-2",
          )}
        >
          <Skeleton className={cn("flex-none rounded-face", roomy ? "size-12" : "size-10")} />
          <div className="flex-1 space-y-2">
            <div className="h-3 rounded-full bg-fill-2" style={{ width: `${width * 70}%` }} />
            <div className="h-2.5 rounded-full bg-fill-1" style={{ width: `${width * 100}%` }} />
          </div>
        </div>
      ))}
    </SkeletonGroup>
  );
}

/** The roster cannot be shown: the device is offline, or the server or Hermes does not answer. */
export function RosterProblem({
  kind,
  density,
  onRetry,
}: {
  kind: "offline" | "unreachable";
  density: Density;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const roomy = density === "roomy";
  return (
    <div
      role="alert"
      className={cn(
        "flex animate-rise flex-col items-center text-center",
        roomy ? "px-10 pt-16" : "px-4 pt-10",
      )}
    >
      <BotFace botId="novogent" size={roomy ? 52 : 40} state="offline" />
      <p className={cn("mt-4 font-semibold", roomy ? "text-body" : "text-subhead")}>
        {t(kind === "offline" ? "roster.state.offlineTitle" : "roster.state.unreachableTitle")}
      </p>
      <p
        className={cn(
          "mt-1 max-w-72 text-balance text-ink-2",
          roomy ? "text-subhead" : "text-footnote",
        )}
      >
        {t(kind === "offline" ? "roster.state.offlineText" : "roster.state.unreachableText")}
      </p>
      {kind === "unreachable" ? (
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button size="sm" onClick={onRetry}>
            {t("common.retry")}
          </Button>
          <HermesRepairLink size="sm" />
        </div>
      ) : null}
    </div>
  );
}

/** No Bots at all: a big face and the one thing to do, which for a member is asking an owner. */
export function RosterEmpty({ density }: { density: Density }) {
  const { t } = useTranslation();
  const { canMake } = useShell().roster;
  const roomy = density === "roomy";
  return (
    <div
      className={cn(
        "flex animate-rise flex-col items-center text-center",
        roomy ? "px-10 pt-14" : "px-4 pt-10",
      )}
    >
      <BotFace botId="novogent" size={roomy ? 96 : 52} />
      <p className={cn("mt-5 font-semibold", roomy ? "text-title" : "text-subhead")}>
        {t(canMake ? "roster.state.emptyTitle" : "roster.state.noneTitle")}
      </p>
      <p
        className={cn(
          "mt-1 max-w-72 text-balance text-ink-2",
          roomy ? "text-subhead" : "text-footnote",
        )}
      >
        {t(canMake ? "roster.state.emptyText" : "roster.state.noneText")}
      </p>
      {canMake ? (
        <Link to="/bots/new" className={cn(buttonVariants({ variant: "primary" }), "mt-6")}>
          <Plus strokeWidth={2} aria-hidden />
          {t("bots.newBot")}
        </Link>
      ) : (
        <Link to="/company/organization" className={cn(buttonVariants(), "mt-6")}>
          {t("roster.state.noneAction")}
        </Link>
      )}
    </div>
  );
}
