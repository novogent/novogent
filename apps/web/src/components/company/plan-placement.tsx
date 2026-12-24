import type { PlanView } from "@novogent/api/schemas/plans";
import type { PlanPlacementState, PlanRole as Role } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { CircleAlert } from "lucide-react";

import { BotFace } from "@/components/bot-face";
import { Section } from "@/components/page";
import { HomeChoice, useHomeChoice } from "@/components/roster/home-choice";
import { useShell } from "@/components/shell/shell-context";
import { LoadError, Notice } from "@/components/states";

function RolePlacement({
  role,
  name,
  multiple,
  disabled,
  choose,
}: {
  role: Role;
  name: string;
  multiple: boolean;
  disabled: boolean;
  choose: (id: string, home: string) => void;
}) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const choice = useHomeChoice(role.home);
  const existing = roster.rows.find(({ id }) => id === role.botId)?.bot;
  const selectable = !role.locked && (multiple || !choice.selected);
  return (
    <li data-plan-role={role.id} className="min-w-0 space-y-3 px-4 py-3 not-first:separator-t">
      {role.locked || !multiple ? (
        <div className="flex items-center gap-3">
          {existing ? <BotFace botId={existing.id} size={44} /> : null}
          <div className="min-w-0 break-words">
            <p className="text-body font-medium">{name}</p>
            {existing ? (
              <p className="text-subhead">{t("plan.placement.existing", { bot: existing.name })}</p>
            ) : null}
            {multiple ? <p className="text-footnote text-ink-2">{choice.selected?.label}</p> : null}
          </div>
        </div>
      ) : null}
      {selectable ? (
        <HomeChoice
          id={`plan-home-${role.id}`}
          choice={choice}
          label={t("plan.placement.home", { bot: name })}
          disabled={disabled}
          onChange={(home) => choose(role.id, home)}
        />
      ) : null}
      {role.issue && !(selectable && role.issue === "offline" && choice.selected?.detail) ? (
        <Notice tone="warning" icon={<CircleAlert />}>
          {t(`plan.placement.issue.${role.issue}`)}
        </Notice>
      ) : null}
    </li>
  );
}

export function PlacementReview({
  placement,
  view,
  disabled,
}: {
  placement: PlanPlacementState;
  view: PlanView;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const { enabled, failed, checking, blocked, visible, multiple, choose, retry } = placement;
  if (!enabled) return null;
  if (failed) return <LoadError message={t("plan.placement.failed")} onRetry={retry} />;
  if (!visible.length) return null;
  return (
    <Section
      title={t(multiple ? "plan.placement.title" : "plan.placement.before")}
      aside={
        blocked ? (
          <Button size="sm" onClick={retry} disabled={disabled || checking}>
            {t("common.retry")}
          </Button>
        ) : null
      }
    >
      <ul className="card py-1">
        {visible.map((role) => (
          <RolePlacement
            key={role.id}
            role={role}
            name={view.bots.find((bot) => bot.id === role.id)?.name ?? role.id}
            multiple={multiple}
            disabled={disabled || checking}
            choose={choose}
          />
        ))}
      </ul>
    </Section>
  );
}
