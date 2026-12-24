import type { RosterRow } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants } from "@novogent/ui/components/button";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { BackButton } from "@/components/back-button";
import { BotFace } from "@/components/bot-face";
import { useShell } from "@/components/shell/shell-context";
import { EmptyState } from "@/components/states";

/** What a screen or control of a Bot asks for: one of the person's rights on it, or an owner. */
export type BotNeed = keyof RosterRow["can"] | "owner";

/**
 * What the person may do with the Bot, from the live roster, so a screen follows a changed right.
 * The server decides every call; this only leaves out what it would refuse.
 */
export function useBotRights(botId: string) {
  const { roster } = useShell();
  const row = roster.rows.find((each) => each.id === botId);
  return {
    row,
    may: (need: BotNeed): boolean => (need === "owner" ? roster.owner : row?.can[need] === true),
  };
}

/** The screens that make a Bot, or with `owner` bring one in; anyone else reads whom to ask. */
export function MakerGate({
  title,
  owner = false,
  children,
}: {
  title: string;
  owner?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { roster } = useShell();
  if (roster.status !== "ready" || (owner ? roster.owner : roster.canMake)) return children;
  return (
    <div data-not-given="make" className="flex min-h-pane flex-col justify-center px-5">
      <h1 className="sr-only">{title}</h1>
      <EmptyState
        quiet
        art={<BotFace botId="novogent" size={64} />}
        title={t("botEditor.ownerOnly.title")}
        action={
          <div className="flex items-center gap-2">
            <BackButton fallback={{ to: "/" }} />
            <Link to="/company/organization" className={buttonVariants()}>
              {t("roster.state.noneAction")}
            </Link>
          </div>
        }
      >
        {t("botEditor.ownerOnly.body")}
      </EmptyState>
    </div>
  );
}

/** A Bot's screen for whoever holds `need`; anyone else reads whom to ask, and nothing is loaded. */
export function BotGate({
  botId,
  need,
  title,
  children,
}: {
  botId: string;
  need: BotNeed;
  title: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { row, may } = useBotRights(botId);
  // An unlisted Bot, or a roster still loading, is the screen's own to answer.
  if (!row || may(need)) return children;
  return (
    <div data-not-given={need} className="flex min-h-pane flex-col justify-center px-5">
      <h1 className="sr-only">{title}</h1>
      <EmptyState
        quiet
        art={<BotFace botId={botId} size={64} />}
        title={t("botPage.notGiven.title", { name: row.bot.name })}
        action={<BackButton fallback={{ to: "/bots/$botId/about", params: { botId } }} />}
      >
        {t(need === "owner" ? "botPage.notGiven.owner" : "botPage.notGiven.body")}
      </EmptyState>
    </div>
  );
}
