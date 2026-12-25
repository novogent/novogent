import type { SendCount } from "@novogent/api/schemas/send-trust";
import { useSendCountWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";

import { useBotNames } from "@/lib/use-bot-names";

/** What people did with each Bot's held messages, beside the setting that holds them. */
export function SendCounts({ counts }: { counts: readonly SendCount[] }) {
  const { t } = useTranslation();
  const words = useSendCountWords(useBotNames());
  if (counts.length === 0) return null;
  return (
    <section
      id="send-counts"
      aria-label={t("company.policy.sends.counts.title")}
      className="mt-3 me-2 border-t border-line pt-3"
    >
      <h3 className="text-footnote font-medium compact:text-subhead">
        {t("company.policy.sends.counts.title")}
      </h3>
      <ul className="mt-1.5 flex flex-col gap-2">
        {counts.map((each) => {
          const { bot, way, line, share } = words(each);
          return (
            <li
              key={`${each.botId}:${each.way}`}
              data-send-count={each.botId}
              className="flex items-baseline gap-3 text-footnote compact:text-subhead"
            >
              <span className="min-w-0 flex-1 break-words">
                {bot} · {way}
                <span className="block text-ink-2">{line}</span>
              </span>
              {share === null ? null : (
                <span className="flex-none tabular-nums">
                  {t("company.policy.sends.counts.share", { share })}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
