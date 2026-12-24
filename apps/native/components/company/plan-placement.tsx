import type { PlanView } from "@novogent/api/schemas/plans";
import type { PlanPlacementState, PlanRole } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup } from "@novogent/ui-native/components/list";
import { LoadError, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { CircleAlert } from "lucide-react-native";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { HomeChoice, useHomeChoice } from "@/components/roster/home-choice";
import { useShell } from "@/components/shell/shell-context";

function RolePlacement({
  role,
  name,
  multiple,
  disabled,
  choose,
}: {
  role: PlanRole;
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
    <View testID={`plan-role-${role.id}`} className="gap-3 px-4 py-3">
      {role.locked || !multiple ? (
        <View className="flex-row items-center gap-3">
          {existing ? <BotFace botId={existing.id} size={44} /> : null}
          <View className="flex-1">
            <Text strong>{name}</Text>
            {existing ? (
              <Text size="subhead">{t("plan.placement.existing", { bot: existing.name })}</Text>
            ) : null}
            {multiple && choice.selected ? (
              <Text size="footnote" tone="ink-2">
                {choice.selected.label}
              </Text>
            ) : null}
          </View>
        </View>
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
        <Notice tone="warning" icon={CircleAlert}>
          {t(`plan.placement.issue.${role.issue}`)}
        </Notice>
      ) : null}
    </View>
  );
}

/** Which computer each Bot that starts goes to, and what keeps one from it. */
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
  if (visible.length === 0) return null;
  return (
    <ListGroup
      title={t(multiple ? "plan.placement.title" : "plan.placement.before")}
      aside={
        blocked ? (
          <Button size="sm" disabled={disabled || checking} onPress={retry}>
            {t("common.retry")}
          </Button>
        ) : undefined
      }
    >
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
    </ListGroup>
  );
}
