import { useSourceWords, useTaught } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useNavigate } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";

import { useFormat } from "@/components/settings/format";
import { useSentFrom } from "@/lib/sent-from";

/**
 * Where a skill or a rule comes from: the file or the page, the day and its sentence, with the way
 * to have it read again; nothing for one nobody taught.
 */
export function TaughtNote({ of }: { of: Parameters<typeof useTaught>[0]["of"] }) {
  const { t } = useTranslation();
  const format = useFormat();
  const navigate = useNavigate();
  const words = useSourceWords();
  const { taught, again, starting } = useTaught({
    of,
    mark: useSentFrom(),
    open: (botId, topic) =>
      void navigate({ to: "/bots/$botId", params: { botId }, search: topic ? { topic } : {} }),
  });
  if (!taught) return null;
  return (
    <section
      aria-labelledby="taught-title"
      data-taught={taught.changedSince ? "changed" : "same"}
      className="space-y-2 card p-4"
    >
      <h2 id="taught-title" className="text-footnote font-medium text-ink-2">
        {t("lessons.taught.title")}
      </h2>
      <p className="text-subhead text-pretty [overflow-wrap:anywhere]">
        {t("lessons.taught.from", {
          sources: words(taught.sources, { own: false }),
          day: format.day(new Date(taught.at)),
        })}
      </p>
      {taught.quote ? (
        <blockquote
          dir="auto"
          className="border-s-2 border-line-strong ps-3 text-footnote text-pretty text-ink-2 [overflow-wrap:anywhere]"
        >
          {taught.quote}
        </blockquote>
      ) : null}
      {taught.changedSince ? (
        <p className="text-footnote text-pretty">{t("lessons.taught.changed")}</p>
      ) : null}
      {taught.again ? (
        <Button
          size="sm"
          variant={taught.changedSince ? "primary" : "secondary"}
          icon={<RefreshCw aria-hidden />}
          busy={starting}
          onClick={again}
          data-action="read-again"
        >
          {t("lessons.taught.again")}
        </Button>
      ) : null}
    </section>
  );
}
