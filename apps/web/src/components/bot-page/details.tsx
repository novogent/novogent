import type { BotDetails, BusyInput } from "@novogent/api/schemas/bots";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { ChoiceList } from "@/components/choice-list";
import { Section } from "@/components/page";
import { orpc } from "@/utils/orpc";

const BUSY_INPUTS = ["redirect", "steer", "queue"] as const satisfies readonly BusyInput[];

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
            <dd className="min-w-0 flex-1 truncate text-right font-mono text-footnote select-text">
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
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<BusyInput | null>(null);
  const save = useMutation(
    orpc.bots.setBusyInput.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: orpc.botAdmin.get.queryKey({ input: { botId } }),
          exact: true,
        }),
      onError: () => {
        setPicked(null);
        toast.error(t("chat.busyInput.saveFailed"));
      },
    }),
  );
  return (
    <ChoiceList
      legend={t("chat.busyInput.title")}
      value={picked ?? saved}
      options={BUSY_INPUTS.map((how) => ({
        value: how,
        label: t(`chat.busyInput.${how}`),
        hint: t(`chat.busyInput.${how}Hint`),
      }))}
      onChange={(mode) => {
        setPicked(mode);
        save.mutate({ botId, mode });
      }}
    />
  );
}
