import type { AppSummary } from "@novogent/api/schemas/apps";
import type { Bot } from "@novogent/api/schemas/bots";
import type { ReactNode } from "react";

import { useCommentsTo } from "@/components/marks/comments-to";
import { MarkingContext } from "@/components/marks/marking";
import { useShell } from "@/components/shell/shell-context";

const toButton = () => document.querySelector<HTMLElement>("[data-action='point']")?.focus();

/**
 * Comments on a page of an app read outside a chat: they join the unsent message to the Bot that
 * makes the app. A person who may not write to it reads the app without them.
 */
export function AppComments({
  app,
  page,
  children,
}: {
  app: AppSummary | undefined;
  page: string;
  /** The screen, given the line that counts the waiting comments. */
  children: (waiting: ReactNode) => ReactNode;
}) {
  const { roster } = useShell();
  const bot = app && roster.rows.find((row) => row.can.message && row.bot?.id === app.bot)?.bot;
  if (!app || !bot) return children(null);
  return (
    <CommentsToMaker app={app} page={page} bot={bot}>
      {children}
    </CommentsToMaker>
  );
}

function CommentsToMaker({
  app,
  page,
  bot,
  children,
}: {
  app: AppSummary;
  page: string;
  bot: Bot;
  children: (waiting: ReactNode) => ReactNode;
}) {
  const { marking, waiting, surface } = useCommentsTo(
    bot,
    { kind: "app", app: app.name, page, version: app.version },
    toButton,
  );
  return (
    <MarkingContext.Provider value={marking}>
      {children(waiting)}
      {surface}
    </MarkingContext.Provider>
  );
}
