import { useCommandPlaces } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";

import { ChoiceList } from "@/components/choice-list";
import { OwnComputerNotice } from "@/components/company/work-place";
import { LoadError } from "@/components/states";

/**
 * Where the Bot runs its commands: this server, a container or a cloud sandbox Hermes offers, each
 * with whether it is ready or what it still needs. The owner moves the Bot to a ready place; the
 * other Bots keep theirs, and everyone else reads the choice.
 */
export function CommandPlaces({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const { places, ownerOnly, change, value, options } = useCommandPlaces(botId, name);

  if (places.isPending) return null;
  if (!places.data) {
    return (
      <LoadError
        botId={botId}
        message={t("computer.commands.loadError", { name })}
        onRetry={() => void places.refetch()}
      />
    );
  }
  return (
    <section id="command-places" aria-busy={change.isPending} className="space-y-3">
      <OwnComputerNotice />
      <ChoiceList
        legend={t("computer.commands.title", { name })}
        value={value}
        options={options.map(({ note, stuck, ...option }) => ({
          ...option,
          note: note ? (
            <span className={stuck ? "text-danger" : "text-ink-2"}>{note}</span>
          ) : undefined,
        }))}
        onChange={(place) => change.mutate({ botId, place })}
      />
      <p className="px-1 pt-2 text-footnote text-ink-2">
        {ownerOnly ? t("computer.commands.ownerOnly") : t("computer.commands.footer")}
      </p>
    </section>
  );
}
