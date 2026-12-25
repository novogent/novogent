import { prettyModel } from "@novogent/core";
import {
  LEAD_CHOICE,
  useHelpersCarryOn,
  useHelpersChoice,
  useHelpersModel,
  usePickerOptions,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Switch } from "@novogent/ui/components/switch";

import { Sheet } from "@/components/bot-page/sheet";
import { ModelList } from "@/components/model/model-list";
import { ButtonRow, LinkRow, ListGroup, Row } from "@/components/settings/list";
import { ListSkeleton, LoadError } from "@/components/states";

interface HelpersBot {
  id: string;
  name: string;
}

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
  const options = usePickerOptions(bot.id);
  const helpers = useHelpersModel(bot.id);
  const current = helpers.data?.pick ?? null;
  const { choose, saving } = useHelpersChoice(bot.id, current, onDone);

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

  return (
    <div className="space-y-6 pt-1">
      <ModelList
        botId={bot.id}
        options={options.data}
        current={current}
        saving={saving}
        onPick={choose}
        lead={{
          label: t("models.botsOwn", { name: bot.name }),
          selected: current === null,
          busy: saving === LEAD_CHOICE,
          onPick: () => choose(null),
        }}
      />
      <p className="px-1 text-footnote text-pretty text-ink-2">{t("models.helpers.note")}</p>
      <CarryOnRow bot={bot} />
    </div>
  );
}

/** Lets helpers go on by themselves after a limit or a restart; a Bot without a budget gets the way to one. */
function CarryOnRow({ bot }: { bot: HelpersBot }) {
  const { t } = useTranslation();
  const { on, budgeted, busy, set } = useHelpersCarryOn(bot.id);
  const title = t("models.helpers.carryOn");
  return (
    <ListGroup>
      <Row
        id="helpers-carry-on"
        title={title}
        subtitle={t("models.helpers.carryOnHint")}
        wrap
        trailing={
          <Switch
            checked={on}
            onCheckedChange={set}
            label={title}
            busy={busy}
            disabled={!on && !budgeted}
          />
        }
      />
      {budgeted ? null : (
        <LinkRow
          to="/company/budget"
          title={t("models.helpers.setBudget")}
          subtitle={t("models.helpers.needsBudget", { name: bot.name })}
          wrap
        />
      )}
    </ListGroup>
  );
}
