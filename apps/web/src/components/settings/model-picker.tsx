import type { HelperTask, ModelChoice } from "@novogent/api/schemas/accounts";
import { useModelPick, usePickerOptions } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import type { ReactNode } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { ModelList, ModelWarnings } from "@/components/model/model-list";
import { useShell } from "@/components/shell/shell-context";
import { ListSkeleton, LoadError } from "@/components/states";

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
  picking,
  exclude = [],
}: PickerProps & { botId: string }) {
  const { t } = useTranslation();
  const scope = useModelHome();
  const options = usePickerOptions(botId);
  const { asking, confirm, confirming, saving, pick, lead } = useModelPick({
    scope,
    botId,
    current,
    task,
    onPick,
    picking,
    onDone: () => onOpenChange(false),
  });

  if (options.isPending) return <ListSkeleton label={t("models.loading")} rows={4} />;
  if (!options.data)
    return <LoadError message={t("models.loadError")} onRetry={() => void options.refetch()} />;
  return (
    <div className="space-y-6 pt-1">
      {asking ? (
        <ModelWarnings
          model={asking.choice.model}
          warnings={asking.warnings}
          busy={confirming}
          onConfirm={confirm}
        />
      ) : null}
      <ModelList
        botId={botId}
        options={options.data}
        current={current}
        saving={saving}
        onPick={pick}
        exclude={exclude}
        lead={lead}
      />
    </div>
  );
}
