import type { HelperTask, ModelChoice } from "@novogent/api/schemas/accounts";
import { pinKey, prettyModel, samePick } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { CostlyNotice, ModelList } from "@/components/model/model-list";
import { usePickerOptions } from "@/components/model/use-picker-options";
import { ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

/** The main Bot, whose model options are the installation's connected models. */
const MAIN = "default";

/**
 * The main Bot's model, picked from every connected service's models; with `task`, the model of
 * one helper job instead, with Automatic first. With `onPick` the caller saves the choice (a
 * backup model), and the models in `exclude` are not offered.
 */
export function ModelPicker({
  open,
  onOpenChange,
  current,
  task,
  onPick,
  picking: pickingOutside = false,
  title,
  exclude = [],
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  current: ModelChoice | null;
  task?: HelperTask;
  onPick?: (choice: ModelChoice) => void;
  /** The caller is saving the choice `onPick` got. */
  picking?: boolean;
  title?: string;
  exclude?: readonly ModelChoice[];
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const options = usePickerOptions(MAIN, open);
  const [costly, setCostly] = useState<ModelChoice | null>(null);
  const [picked, setPicked] = useState<ModelChoice | null>(null);

  const close = (next: boolean) => {
    if (!next) {
      setCostly(null);
      setPicked(null);
    }
    onOpenChange(next);
  };

  const save = useMutation(
    orpc.accounts.setDefault.mutationOptions({
      onSuccess: async (result, input) => {
        if (result.outcome === "costly") {
          setCostly({ service: input.service, model: input.model });
          return;
        }
        await queryClient.invalidateQueries({ queryKey: orpc.accounts.key() });
        await queryClient.invalidateQueries({ queryKey: orpc.bots.key() });
        await queryClient.invalidateQueries({ queryKey: orpc.models.options.key() });
        toast.success(t("accounts.saved", { model: prettyModel(input.model) }));
        close(false);
      },
      onError: () => toast.error(t("accounts.saveFailed")),
    }),
  );

  const helper = useMutation(
    orpc.accounts.setHelper.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: orpc.accounts.helpers.key() });
        toast.success(t("accounts.helpers.saved"));
        close(false);
      },
      onError: () => toast.error(t("accounts.saveFailed")),
    }),
  );

  const pick = (choice: ModelChoice) => {
    if (samePick(current, choice) && !onPick) {
      close(false);
    } else if (onPick) {
      setPicked(choice);
      onPick(choice);
    } else if (task) {
      helper.mutate({ task, choice });
    } else {
      setCostly(null);
      save.mutate({ ...choice, confirmCostly: false });
    }
  };

  // The model being saved, or "lead" while Automatic saves.
  const saving: string | null = onPick
    ? pickingOutside && picked
      ? pinKey(picked)
      : null
    : task
      ? helper.isPending
        ? helper.variables?.choice
          ? pinKey(helper.variables.choice)
          : "lead"
        : null
      : save.isPending && save.variables
        ? pinKey(save.variables)
        : null;

  return (
    <Sheet
      open={open}
      onOpenChange={close}
      title={title ?? (task ? t(`accounts.helpers.${task}`) : t("accounts.pickTitle"))}
    >
      {options.isPending ? (
        <ListSkeleton label={t("models.loading")} rows={4} />
      ) : !options.data ? (
        <LoadError message={t("models.loadError")} onRetry={() => void options.refetch()} />
      ) : (
        <div className="space-y-6 pt-1">
          {costly ? (
            <CostlyNotice
              model={costly.model}
              busy={save.isPending}
              onConfirm={() => save.mutate({ ...costly, confirmCostly: true })}
            />
          ) : null}
          <ModelList
            botId={MAIN}
            options={options.data}
            current={current}
            saving={saving}
            onPick={pick}
            exclude={exclude}
            lead={
              task
                ? {
                    label: t("accounts.helpers.auto"),
                    hint: t("accounts.helpers.autoHint"),
                    selected: current === null,
                    busy: saving === "lead",
                    onPick: () =>
                      current === null ? close(false) : helper.mutate({ task, choice: null }),
                  }
                : undefined
            }
          />
        </div>
      )}
    </Sheet>
  );
}
