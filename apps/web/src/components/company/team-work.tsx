import type { BudgetState } from "@novogent/api/schemas/budget";
import type { OrgMember } from "@novogent/api/schemas/organization";
import {
  LEAD_CHOICE,
  usePickerOptions,
  useTeamModel,
  useTeamModelChoice,
  useTeamPause,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { ChevronDown } from "lucide-react";
import { useId } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { ModelList, ModelWarnings } from "@/components/model/model-list";
import { MainBotModels } from "@/components/settings/model-picker";
import { useShell } from "@/components/shell/shell-context";
import { ListSkeleton, LoadError } from "@/components/states";

/** The model a lead's team works with, and its pause, for an owner. */
export function TeamWork({
  member,
  budget,
  onModel,
}: {
  member: OrgMember;
  budget: BudgetState | undefined;
  onModel: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const model = useTeamModel(member.key);
  const pause = useTeamPause(member.key, member.name, budget);
  return (
    <div className="flex flex-col gap-4.5" data-team-paused={pause.paused || undefined}>
      <div>
        <p id={`${id}-model`} className="mb-1.5 text-subhead font-medium">
          {t("models.team.title")}
        </p>
        <Button
          data-action="team-model"
          onClick={onModel}
          aria-labelledby={`${id}-model ${id}-value`}
          aria-describedby={`${id}-hint`}
          className="w-full justify-between"
        >
          <span id={`${id}-value`} className="min-w-0 truncate">
            {model.label ?? t(model.read.isError ? "models.team.unread" : "models.loading")}
          </span>
          <ChevronDown aria-hidden className="size-4 shrink-0 text-ink-2" strokeWidth={2} />
        </Button>
        <p id={`${id}-hint`} className="mt-1.5 text-footnote text-pretty text-ink-2">
          {t("models.team.hint")}
        </p>
      </div>
      <div>
        <Button
          data-action={pause.paused ? "resume-team" : "pause-team"}
          variant={pause.paused ? "primary" : undefined}
          onClick={() => pause.set(!pause.paused)}
          disabled={!pause.ready}
          busy={pause.busy}
          aria-describedby={`${id}-pause`}
          className="w-full"
        >
          {t(pause.paused ? "company.teamPause.resume" : "company.teamPause.pause")}
        </Button>
        <p id={`${id}-pause`} className="mt-1.5 text-footnote text-pretty text-ink-2">
          {t(pause.paused ? "company.teamPause.pausedHint" : "company.teamPause.hint")}
        </p>
      </div>
    </div>
  );
}

/** The choice of a team's model from the main Bot's list, with following the one above it first. */
export function TeamModelSheet({
  member,
  onOpenChange,
}: {
  member: OrgMember;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open
      onOpenChange={onOpenChange}
      title={t("models.team.title")}
      description={t("company.autonomy.teamOf", { name: member.name })}
    >
      <MainBotModels rows={4}>
        {(botId) => (
          <TeamModelPicker botId={botId} member={member} onDone={() => onOpenChange(false)} />
        )}
      </MainBotModels>
    </Sheet>
  );
}

function TeamModelPicker({
  botId,
  member,
  onDone,
}: {
  botId: string;
  member: OrgMember;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const options = usePickerOptions(botId);
  const { read, own, inherited } = useTeamModel(member.key);
  const nameOf = (id: string | null) =>
    roster.rows.find((row) => row.id === id)?.bot.name ?? id ?? "";
  const choice = useTeamModelChoice(member.key, member.name, own, nameOf, onDone);

  if (options.isPending || read.isPending)
    return <ListSkeleton label={t("models.loading")} rows={4} />;
  if (!options.data || !read.data)
    return (
      <LoadError
        message={t("models.loadError")}
        onRetry={() => {
          void options.refetch();
          void read.refetch();
        }}
      />
    );
  const { asking } = choice;
  return (
    <div className="space-y-6 pt-1">
      {asking ? (
        <ModelWarnings
          model={asking.pick.model}
          warnings={asking.warnings}
          busy={choice.saving !== null}
          onConfirm={() => choice.choose(asking.pick, true)}
        />
      ) : null}
      <ModelList
        botId={botId}
        options={options.data}
        current={own}
        saving={choice.saving}
        onPick={(pick) => choice.choose(pick)}
        lead={
          inherited
            ? {
                label: inherited,
                selected: own === null,
                busy: choice.saving === LEAD_CHOICE,
                onPick: () => choice.choose(null),
              }
            : undefined
        }
      />
    </div>
  );
}
