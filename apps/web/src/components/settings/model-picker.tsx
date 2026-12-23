import type { HelperTask, ModelChoice } from "@novogent/api/schemas/accounts";
import type { ModelWarning } from "@novogent/api/schemas/models";
import { pinKey, prettyModel, samePick } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { ModelList, ModelWarnings } from "@/components/model/model-list";
import { usePickerOptions } from "@/components/model/use-picker-options";
import { useShell } from "@/components/shell/shell-context";
import { ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

import { useModelBot, useModelHome } from "./model-home";

/** A cached roster can name a Bot while offline. Only a fresh one can direct a model choice. */
export function MainBotModels({
  rows,
  children,
}: {
  rows: number;
  children: (botId: string) => ReactNode;
}) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const main = useModelBot();
  if (roster.status === "loading") return <ListSkeleton label={t("models.loading")} rows={rows} />;
  if (roster.status !== "ready" || !main || (main.machine && main.machine.state !== "online"))
    return <LoadError message={t("models.loadError")} onRetry={roster.retry} />;
  return children(main.id);
}

interface PickerProps {
  onOpenChange: (open: boolean) => void;
  current: ModelChoice | null;
  task?: HelperTask;
  onPick?: (choice: ModelChoice) => void;
  /** The caller is saving the choice `onPick` got. */
  picking?: boolean;
  exclude?: readonly ModelChoice[];
}

/**
 * The main Bot's model, picked from every connected service's models; with `task`, the model of
 * one helper job instead, with Automatic first. With `onPick` the caller saves the choice (a
 * backup model), and the models in `exclude` are not offered.
 */
export function ModelPicker({
  open,
  title,
  ...props
}: PickerProps & { open: boolean; title?: string }) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onOpenChange={props.onOpenChange}
      title={title ?? (props.task ? t(`accounts.helpers.${props.task}`) : t("accounts.pickTitle"))}
    >
      <MainBotModels rows={4}>
        {(botId) => <Picker key={botId} botId={botId} {...props} />}
      </MainBotModels>
    </Sheet>
  );
}

function Picker({
  botId,
  onOpenChange,
  current,
  task,
  onPick,
  picking: pickingOutside = false,
  exclude = [],
}: PickerProps & { botId: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { home, toast } = useModelHome();
  const options = usePickerOptions(botId);
  const [asking, setAsking] = useState<{ choice: ModelChoice; warnings: ModelWarning[] } | null>(
    null,
  );
  const [picked, setPicked] = useState<ModelChoice | null>(null);

  const save = useMutation(
    orpc.accounts.setDefault.mutationOptions({
      onSuccess: async (result, input) => {
        if (result.outcome === "confirm") {
          const choice = { service: input.service, model: input.model };
          setAsking({ choice, warnings: result.warnings });
          return;
        }
        await queryClient.invalidateQueries({ queryKey: orpc.accounts.key({ input: { home } }) });
        await queryClient.invalidateQueries({ queryKey: orpc.bots.key() });
        await queryClient.invalidateQueries({
          queryKey: orpc.models.options.key({ input: { botId } }),
        });
        toast.success(t("accounts.saved", { model: prettyModel(input.model) }));
        onOpenChange(false);
      },
      onError: () => toast.error(t("accounts.saveFailed")),
    }),
  );

  const helper = useMutation(
    orpc.accounts.setHelper.mutationOptions({
      onSuccess: async (result, input) => {
        if (result.outcome === "confirm" && input.choice) {
          setAsking({ choice: input.choice, warnings: result.warnings });
          return;
        }
        await queryClient.invalidateQueries({
          queryKey: orpc.accounts.helpers.key({ input: { home } }),
        });
        toast.success(t("accounts.helpers.saved"));
        onOpenChange(false);
      },
      onError: () => toast.error(t("accounts.saveFailed")),
    }),
  );

  const send = (choice: ModelChoice, confirmed: boolean) =>
    task
      ? helper.mutate({ home, task, choice, confirmed })
      : save.mutate({ home, ...choice, confirmed });

  const pick = (choice: ModelChoice) => {
    if (samePick(current, choice) && !onPick) {
      onOpenChange(false);
    } else if (onPick) {
      setPicked(choice);
      onPick(choice);
    } else {
      setAsking(null);
      send(choice, false);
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

  if (options.isPending) return <ListSkeleton label={t("models.loading")} rows={4} />;
  if (!options.data)
    return <LoadError message={t("models.loadError")} onRetry={() => void options.refetch()} />;
  return (
    <div className="space-y-6 pt-1">
      {asking ? (
        <ModelWarnings
          model={asking.choice.model}
          warnings={asking.warnings}
          busy={save.isPending || helper.isPending}
          onConfirm={() => send(asking.choice, true)}
        />
      ) : null}
      <ModelList
        botId={botId}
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
                  current === null
                    ? onOpenChange(false)
                    : helper.mutate({ home, task, choice: null }),
              }
            : undefined
        }
      />
    </div>
  );
}
