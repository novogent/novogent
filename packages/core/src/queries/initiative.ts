import type { Advice } from "@novogent/api/schemas/company";
import type { Initiative, InitiativeChange } from "@novogent/api/schemas/initiative";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useApi } from "./api.ts";
import { useUnsaved } from "./unsaved.ts";

const ADVICE: readonly Advice[] = ["asked", "matters", "always"];
/** The choice of having no setting of its own. */
const INHERIT = "inherit";
/** The four things worth saying, each a line a person may start from. */
const EXAMPLES = ["raise", "leaveOut", "often", "tone"] as const;

/** One of the two texts while a person edits it: what it was when they began, and what they wrote. */
function useDraft(place: string, saved: string | null) {
  const [draft, setDraft] = useUnsaved<string>(place);
  const kept = saved ?? "";
  return {
    value: draft ?? kept,
    changed: draft !== null && draft.trim() !== kept,
    edit: setDraft,
    drop: () => setDraft(null),
  };
}

/**
 * What a Bot brings up by itself, for whoever manages it: a choice that holds as soon as it is made,
 * a text of their own, and what the Bot learned from the ratings of its cards.
 */
export function useInitiative(botId: string) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const options = orpc.company.initiative.queryOptions({ input: { botId } });
  const read = useQuery({ ...options, meta: { ownErrorState: true } });
  const wishes = useDraft(`wishes/${botId}`, read.data?.wishes ?? null);
  const learned = useDraft(`learned/${botId}`, read.data?.learned ?? null);
  const failed = () => tell({ tone: "error", text: t("botPage.initiative.failed") });
  const set = useMutation({
    mutationFn: (change: InitiativeChange) => client.company.setInitiative({ botId, ...change }),
    onSuccess: (saved: Initiative, change) => {
      queryClient.setQueryData(options.queryKey, saved);
      if (change.wishes !== undefined) wishes.drop();
      if (change.learned !== undefined) learned.drop();
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
    },
    onError: failed,
  });
  const pending = set.isPending ? set.variables : null;
  const own = pending?.advice !== undefined ? pending.advice : (read.data?.advice ?? null);
  const company = read.data?.company ?? "matters";
  const before = read.data;
  return {
    read,
    busy: set.isPending,
    advice: {
      value: own ?? INHERIT,
      options: [
        {
          value: INHERIT,
          label: t("botPage.initiative.inherit", {
            level: t(`company.policy.advice.${company}`),
          }),
        },
        ...ADVICE.map((value) => ({ value, label: t(`company.policy.advice.${value}`) })),
      ],
      hint: t(`botPage.initiative.${own ?? company}Hint`),
      choose: (value: string) =>
        set.mutate({ advice: ADVICE.find((level) => level === value) ?? null }),
    },
    wishes: {
      ...wishes,
      save: () => set.mutate({ wishes: wishes.value }),
      saving: pending?.wishes !== undefined,
      examples: EXAMPLES.map((name) => ({
        name,
        text: t(`botPage.initiative.examples.${name}`),
      })),
      /** Puts an example on a line of its own, for the person to change. */
      add: (text: string) => wishes.edit([wishes.value.trimEnd(), text].filter(Boolean).join("\n")),
    },
    learned: {
      ...learned,
      known: before?.learned != null,
      save: () => set.mutate({ learned: learned.value }),
      saving: pending?.learned !== undefined,
      /** Clears it at once, with Undo; ratings from before stay dealt with. */
      clear: () => {
        const was = before?.learned ?? null;
        set.mutate(
          { learned: null },
          {
            onSuccess: () =>
              tell({
                text: t("botPage.initiative.cleared"),
                action: {
                  label: t("company.cards.undo"),
                  onPress: () => set.mutate({ learned: was }),
                },
              }),
          },
        );
      },
    },
  };
}
