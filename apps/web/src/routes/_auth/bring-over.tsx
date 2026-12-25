import { mainRosterRow } from "@novogent/core";
import { useBringOver } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { AskCard, PasteCard } from "@/components/bring-over/ask-and-paste";
import { ReviewLines } from "@/components/bring-over/review-lines";
import { LastImport } from "@/components/bring-over/last-import";
import { Page } from "@/components/page";
import { useShell } from "@/components/shell/shell-context";
import { LoadError } from "@/components/states";
import { useSentFrom } from "@/lib/sent-from";

export const Route = createFileRoute("/_auth/bring-over")({
  /** `bot`: the Bot the page was opened from, which then takes the skills and routines. */
  validateSearch: z.object({ bot: z.string().optional().catch(undefined) }),
  component: BringOverScreen,
});

/**
 * What another assistant knows about the person, brought over: a question to copy, its answer
 * pasted or added as a file, each line read before it is kept, and one undo for all of it.
 */
function BringOverScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { roster } = useShell();
  const { bot: from } = Route.useSearch();
  const [picked, setPicked] = useState<string | null>(null);
  const over = useBringOver({
    mark: useSentFrom(),
    open: (botId, topic) =>
      void navigate({ to: "/bots/$botId", params: { botId }, search: { topic } }),
  });
  const { state, review, needsBot } = over;

  const sorter =
    [picked, from, state.data?.draft?.botId, mainRosterRow(roster.rows)?.id]
      .map((id) => roster.rows.find((row) => row.id === id && row.can.message))
      .find((row) => row !== undefined) ?? roster.rows.find((row) => row.can.message);
  const takers = roster.rows.filter(
    ({ can }) => (!needsBot.manage || can.manage) && (!needsBot.assign || can.assign),
  );
  const wanted = picked ?? from ?? state.data?.draft?.botId ?? sorter?.id;
  const taker = takers.find((row) => row.id === wanted) ?? takers[0] ?? null;

  return (
    <Page
      title={t("bringOver.title")}
      intro={t("bringOver.intro")}
      back={{ to: "/settings/memory" }}
    >
      <LastImport over={over} />
      {state.isError && !state.data ? (
        <LoadError message={t("bringOver.loadFailed")} onRetry={() => void state.refetch()} />
      ) : null}
      {review ? (
        <ReviewLines
          over={over}
          review={review}
          bots={takers}
          taker={taker}
          onTaker={setPicked}
          sorter={sorter ?? null}
        />
      ) : (
        <>
          <AskCard />
          <PasteCard over={over} />
          <p className="px-1 text-footnote text-pretty text-ink-2">{t("bringOver.folders")}</p>
        </>
      )}
      {review ? (
        <div>
          <Button variant="quiet" onClick={over.startOver} data-action="bring-over-back">
            {t("bringOver.startOver")}
          </Button>
        </div>
      ) : null}
    </Page>
  );
}
