import { useKeepAwake } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";

import { ChoiceList } from "@/components/choice-list";
import { ListSkeleton, LoadError } from "@/components/states";

import { ListGroup, NoteRow } from "./list";

/**
 * Whether the server keeps its computer awake: off, while Bots work or always, with whether it
 * holds it awake now. In a container the computer is not the server's to hold, and the page says so.
 */
export function KeepAwake({ home }: { home: string }) {
  const { t } = useTranslation();
  const { query: state, busy, value, options, set, line } = useKeepAwake(home);
  if (state.isError || state.isPaused) {
    return <LoadError message={t("settings.loadError")} onRetry={() => void state.refetch()} />;
  }
  if (state.isPending) return <ListSkeleton rows={3} />;
  if (!state.data.applies) {
    return (
      <ListGroup>
        <NoteRow title={t("settings.keepAwake.title")}>{t("settings.keepAwake.notHere")}</NoteRow>
      </ListGroup>
    );
  }
  return (
    <section id="keep-awake" aria-busy={busy}>
      <ChoiceList
        legend={t("settings.keepAwake.title")}
        value={value}
        options={options}
        onChange={set}
      />
      <p className="px-4 pt-2 text-footnote text-ink-2" aria-live="polite">
        {line}
      </p>
    </section>
  );
}
