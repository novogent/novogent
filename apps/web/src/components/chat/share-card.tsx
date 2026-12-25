import { useDayName, useShareAsk, useTeamOfShare } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";

import { BotFace } from "@/components/bot-face";
import { AskDone, AskFrame, useAsker } from "@/components/for-you/ask-card";
import { useBotNames } from "@/lib/use-bot-names";

import { Buttons } from "./ask-card";

/**
 * A Bot's question whether others may know one thing the person just said, where it asked in the
 * chat: the exact sentence a yes shares, who would read it, and Only me. No answer keeps it theirs.
 */
export function ShareCard({
  botId,
  topic,
  callId,
}: {
  botId: string;
  topic: string | null;
  callId: string;
}) {
  const { t } = useTranslation();
  const asker = useAsker(botId, null);
  const teamOf = useTeamOfShare(useBotNames());
  const dayName = useDayName();
  const { view, sending, answer } = useShareAsk({ botId, topic, callId });
  if (view.kind === "hidden") return null;
  if (view.kind === "answered") {
    return (
      <div data-share={view.outcome} className="max-w-full">
        <AskDone
          botId={botId}
          hue={asker.hue}
          title={t(`asks.share.outcome.${view.outcome}`)}
          line={t(`asks.share.outcomeLine.${view.outcome}`)}
          className="animate-rise"
        />
      </div>
    );
  }
  const team = teamOf(view.memory);
  const label = team ? t("asks.share.titleTeam", { name: team }) : t("asks.share.title");
  return (
    <div data-share="ask" className="max-w-full">
      <AskFrame
        question
        label={label}
        face={<BotFace botId={botId} hue={asker.hue} size={28} state="waiting" />}
        name={asker.name}
        meta={asker.meta}
        kind="question"
        text={<h3>{label}</h3>}
        className="animate-rise"
      >
        <blockquote
          data-share-text
          className="rounded-lg bg-fill-1 px-3.5 py-3 text-subhead text-pretty break-words select-text"
        >
          {view.text}
          {view.until ? (
            <span className="mt-1 block text-footnote text-ink-2">
              {t("memory.learned.until", { day: dayName(view.until) })}
            </span>
          ) : null}
        </blockquote>
        {view.replaces ? (
          <p className="mt-3 text-footnote text-pretty break-words" data-share-replaces>
            {t(view.decides ? "asks.share.replaces" : "asks.share.contradicts", {
              text: view.replaces,
            })}
          </p>
        ) : null}
        <p className="mt-3 text-footnote text-pretty text-ink-2">
          {team ? t("asks.share.readersTeam", { name: team }) : t("asks.share.readers")}{" "}
          {t("asks.share.rest")}
        </p>
        <Buttons>
          <Button
            variant="quiet"
            name="only-me"
            busy={sending === false}
            disabled={sending !== null}
            onClick={() => answer(false)}
          >
            {t("asks.share.no")}
          </Button>
          <Button
            variant="primary"
            name="share"
            busy={sending === true}
            disabled={sending !== null}
            onClick={() => answer(true)}
          >
            {t("asks.share.yes")}
          </Button>
        </Buttons>
      </AskFrame>
    </div>
  );
}
