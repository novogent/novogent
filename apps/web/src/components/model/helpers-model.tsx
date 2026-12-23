import type { ModelPick } from "@novogent/api/schemas/models";
import { pinKey, prettyModel, samePick } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { ModelList } from "@/components/model/model-list";
import { usePickerOptions } from "@/components/model/use-picker-options";
import { ButtonRow, ListGroup } from "@/components/settings/list";
import { ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

interface HelpersBot {
  id: string;
  name: string;
}

const useHelpersModel = (botId: string) =>
  useQuery({
    ...orpc.models.helpers.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });

/** The row in the model sheet that names the helpers' model and opens its choice; for an owner. */
export function HelpersRow({ bot, onOpen }: { bot: HelpersBot; onOpen: () => void }) {
  const { t } = useTranslation();
  const { data } = useHelpersModel(bot.id);
  return (
    <ListGroup>
      <ButtonRow
        id="helpers-model"
        onClick={onOpen}
        chevron
        title={t("models.helpers.title")}
        detail={
          data
            ? data.pick
              ? prettyModel(data.pick.model)
              : t("models.botsOwn", { name: bot.name })
            : undefined
        }
      />
    </ListGroup>
  );
}

/** The model the helpers of a Bot work with: the Bot's own, or one of the connected services'. */
export function HelpersSheet({
  open,
  onOpenChange,
  bot,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bot: HelpersBot;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("models.helpers.title")}
      description={t("models.helpers.description")}
    >
      <HelpersPicker bot={bot} onDone={() => onOpenChange(false)} />
    </Sheet>
  );
}

function HelpersPicker({ bot, onDone }: { bot: HelpersBot; onDone: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const options = usePickerOptions(bot.id);
  const helpers = useHelpersModel(bot.id);
  const save = useMutation(
    orpc.models.setHelpers.mutationOptions({
      onSuccess: ({ pick }) => {
        const queryKey = orpc.models.helpers.queryKey({ input: { botId: bot.id } });
        queryClient.setQueryData(queryKey, { pick });
        toast(
          pick
            ? t("models.helpers.saved", { model: prettyModel(pick.model) })
            : t("models.helpers.savedOwn"),
        );
        onDone();
      },
      onError: () => toast.error(t("models.saveFailed")),
    }),
  );

  if (options.isPending || helpers.isPending)
    return <ListSkeleton label={t("models.loading")} rows={4} />;
  if (!options.data || !helpers.data)
    return (
      <LoadError
        message={t("models.loadError")}
        botId={bot.id}
        onRetry={() => {
          void options.refetch();
          void helpers.refetch();
        }}
      />
    );

  const current = helpers.data.pick;
  const choose = (pick: ModelPick | null) => {
    if (pick ? samePick(current, pick) : current === null) onDone();
    else save.mutate({ botId: bot.id, pick });
  };
  const saving = save.isPending ? save.variables.pick : undefined;
  return (
    <div className="space-y-6 pt-1">
      <ModelList
        botId={bot.id}
        options={options.data}
        current={current}
        saving={saving === undefined ? null : saving ? pinKey(saving) : "lead"}
        onPick={choose}
        lead={{
          label: t("models.botsOwn", { name: bot.name }),
          selected: current === null,
          busy: saving === null,
          onPick: () => choose(null),
        }}
      />
      <p className="px-4 text-footnote text-pretty text-ink-2">{t("models.helpers.note")}</p>
    </div>
  );
}
