import type { PlanPlacement, PlanView } from "@novogent/api/schemas/plans";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import { useState } from "react";

import { BotFace } from "@/components/bot-face";
import { Section } from "@/components/page";
import { HomeChoice, useHomeChoice } from "@/components/roster/home-choice";
import { useShell } from "@/components/shell/shell-context";
import { LoadError, Notice } from "@/components/states";
import { orpc } from "@/utils/orpc";

type Role = PlanPlacement["roles"][number];

/** Leave unchosen roles to the server, which knows where a previous run put each Bot. */
export function usePlanPlacement(view: PlanView, enabled: boolean) {
  const { roster } = useShell();
  const { options } = useHomeChoice("primary");
  const [picked, setPicked] = useState<Record<string, string>>({});
  const starting = view.bots.filter((bot) => bot.start === "now");
  const homes = Object.fromEntries(
    Object.entries(picked).filter(([id]) => starting.some((bot) => bot.id === id && !bot.botId)),
  );
  const input = { homes };
  const query = useQuery({
    ...orpc.plans.placement.queryOptions({
      input,
      queryKey: [
        ...orpc.plans.placement.queryKey({ input }),
        view.id,
        view.version,
        starting.map(({ id, role, botId, skills }) => [id, role, botId, skills]),
        roster.rows.map(({ bot }) => `${bot.id}:${bot.machine?.state ?? ""}`).sort(),
      ],
    }),
    enabled: enabled && roster.status === "ready",
    placeholderData: keepPreviousData,
    retry: 1,
    meta: { ownErrorState: true },
  });
  const roles = (query.data?.roles ?? []).map((role): Role => {
    if (query.isPlaceholderData && Object.hasOwn(homes, role.id)) {
      return { ...role, home: homes[role.id] ?? role.home, issue: null };
    }
    const option = options.get(role.home);
    if (!role.issue && (!option || option.disabled)) return { ...role, issue: "offline" };
    return role;
  });
  const failed =
    query.isError ||
    query.isPaused ||
    (roster.status !== "ready" && roster.status !== "loading") ||
    (query.isSuccess &&
      !query.isPlaceholderData &&
      starting.some((bot) => !roles.some((role) => role.id === bot.id)));
  const checking =
    enabled && !failed && (roster.status === "loading" || query.isFetching || query.isPending);
  const blocked = failed || roles.some((role) => role.issue !== null);
  return {
    homes,
    enabled,
    failed,
    checking,
    blocked,
    roles,
    multiple: options.size > 1,
    choose: (id: string, home: string) => setPicked((old) => ({ ...old, [id]: home })),
    retry: () => (roster.status === "ready" ? void query.refetch() : roster.retry()),
  };
}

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
  placement: ReturnType<typeof usePlanPlacement>;
  view: PlanView;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const { enabled, failed, checking, blocked, roles, multiple, choose, retry } = placement;
  if (!enabled) return null;
  if (failed) return <LoadError message={t("plan.placement.failed")} onRetry={retry} />;
  const visible = roles.filter((role) => multiple || role.issue || (role.botId && !role.locked));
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
