import type { BotDetails, BusyInput } from "@novogent/api/schemas/bots";
import { useBusyInput } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";

import { ChoiceList } from "@/components/choice-list";
import { Section } from "@/components/page";

/**
 * The technical facts behind a Bot, in their own section near the foot of its page: the words a
 * main screen never uses (AGENTS.md "Human words on main screens") live here, with what a message
 * sent while the Bot writes a reply does.
 */
export function BotDetailsSection({ details }: { details: BotDetails }) {
  const { t } = useTranslation();
  const rows: [string, string][] = [
    [t("botPage.details.profile"), details.bot.profileName],
    [t("botPage.details.model"), details.bot.model ?? t("botPage.details.none")],
    [t("botPage.details.service"), details.provider ?? t("botPage.details.none")],
    [t("botPage.details.skills"), String(details.skills)],
  ];
  return (
    <Section title={t("botPage.details.title")} id="details">
      <dl className="card overflow-hidden">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex min-h-12 items-center gap-3 px-4 py-2 not-first:separator-t"
          >
            <dt className="shrink-0 text-subhead text-ink-2">{label}</dt>
            <dd className="min-w-0 flex-1 truncate text-end font-mono text-footnote select-text">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {details.busyInput ? (
        <div className="pt-3">
          <BusyInputChoice botId={details.bot.id} saved={details.busyInput} />
        </div>
      ) : null}
    </Section>
  );
}

/** Picks what a message sent during a reply does; the choice shows at once and goes back on a failure. */
function BusyInputChoice({ botId, saved }: { botId: string; saved: BusyInput }) {
  return <ChoiceList {...useBusyInput(botId, saved)} />;
}
