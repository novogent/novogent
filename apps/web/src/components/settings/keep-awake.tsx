import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ChoiceList } from "@/components/choice-list";
import { orpc } from "@/utils/orpc";

import { ListGroup, NoteRow } from "./list";

const MODES = ["off", "working", "always"] as const;
/** While Bots work, the hold follows their work, so the line under the choice is read again. */
const WORKING_REFRESH_MS = 15_000;

/**
 * Whether the server keeps its computer awake: off, while Bots work or always, with whether it
 * holds it awake now. In a container the computer is not the server's to hold, and the page says so.
 */
export function KeepAwake() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const options = orpc.settings.keepAwake.queryOptions();
  const state = useQuery({
    ...options,
    meta: { ownErrorState: true },
    refetchInterval: (query) => (query.state.data?.mode === "working" ? WORKING_REFRESH_MS : false),
  });
  const change = useMutation(
    orpc.settings.setKeepAwake.mutationOptions({
      onSuccess: (next) => queryClient.setQueryData(options.queryKey, next),
      onError: () => toast.error(t("settings.keepAwake.failed")),
    }),
  );
  if (!state.data) return null;
  if (!state.data.applies) {
    return (
      <ListGroup>
        <NoteRow title={t("settings.keepAwake.title")}>{t("settings.keepAwake.notHere")}</NoteRow>
      </ListGroup>
    );
  }
  const value = change.isPending ? change.variables.mode : state.data.mode;
  return (
    <section id="keep-awake" aria-busy={change.isPending}>
      <ChoiceList
        legend={t("settings.keepAwake.title")}
        value={value}
        options={MODES.map((mode) => ({
          value: mode,
          label: t(`settings.keepAwake.${mode}`),
          hint: t(`settings.keepAwake.${mode}Hint`),
          disabled: change.isPending,
        }))}
        onChange={(mode) => change.mutate({ mode })}
      />
      <p className="px-4 pt-2 text-footnote text-ink-2" aria-live="polite">
        {state.data.holding ? t("settings.keepAwake.holding") : t("settings.keepAwake.resting")}{" "}
        {t("settings.keepAwake.lid")}
      </p>
    </section>
  );
}
