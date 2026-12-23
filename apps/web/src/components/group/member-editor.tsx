import type { Bot } from "@novogent/api/schemas/bots";
import {
  GROUP_MAX_MEMBERS,
  GROUP_MIN_MEMBERS,
  GROUP_NEWCOMER_READS,
  type GroupSettings,
} from "@novogent/api/schemas/groups";
import type { Audience } from "@novogent/api/schemas/shared";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { ORPCError } from "@orpc/client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { useBotMachines } from "@/components/roster/machines";
import { useShell } from "@/components/shell/shell-context";
import { LoadError, Notice } from "@/components/states";
import { authClient } from "@/lib/auth-client";
import { orpc } from "@/utils/orpc";

import { BotCheckRow } from "./bot-check-row";
import type { MemberView } from "./members";

const PROBLEMS = [
  "GROUP_BUSY",
  "GROUP_CHANGED",
  "GROUP_LEAD",
  "GROUP_ELSEWHERE",
  "GROUP_FILES",
  "PERSON_NOT_ALLOWED",
] as const;

/** Why Novogent refused the change, when it said so. */
const problemOf = (error: unknown) =>
  error instanceof ORPCError ? PROBLEMS.find((code) => code === error.code) : undefined;

/**
 * Changes a group's Bots, picked as in a new group: what a Bot that joins gets to read stands
 * before the list, and one that cannot join or leave says why. A saved change offers its undo.
 */
export function MemberEditor({
  members,
  audience,
  settings,
  onBots,
  onSaved,
  onClose,
}: {
  members: readonly MemberView[];
  audience: Audience | null;
  settings: GroupSettings | null;
  onBots: (botIds: string[]) => Promise<void>;
  /** Closes the whole sheet, because nothing behind it, Undo included, can be pressed while it is open. */
  onSaved: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const machines = useBotMachines();
  const me = authClient.useSession().data?.user.id;
  const held = members.map((member) => member.id);
  const [picked, setPicked] = useState<readonly string[]>(held);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const readers = (audience?.people ?? []).flatMap(({ id }) => (id === me ? [] : [id]));
  const joining = picked.filter((id) => !held.includes(id));
  const allowed = useQuery({
    ...orpc.shared.people.queryOptions({ input: { botIds: [...joining].sort() } }),
    enabled: joining.length > 0 && readers.length > 0,
    placeholderData: keepPreviousData,
    meta: { ownErrorState: true },
  });
  const checks = joining.length > 0 && readers.length > 0;
  const shut =
    checks &&
    allowed.isSuccess &&
    !allowed.isPlaceholderData &&
    readers.some((id) => !allowed.data.some((person) => person.id === id));

  const rows = new Map<string, Bot>(roster.rows.map(({ id, bot }) => [id, bot]));
  for (const { id, bot } of members) if (bot && !rows.has(id)) rows.set(id, bot);
  const list = [...rows.values()].sort(
    (a, b) => Number(held.includes(b.id)) - Number(held.includes(a.id)),
  );
  const full = picked.length >= GROUP_MAX_MEMBERS;
  const few = picked.length < GROUP_MIN_MEMBERS;
  const changed = joining.length > 0 || held.some((id) => !picked.includes(id));

  const reasonOf = (bot: Bot): string | null => {
    if (held.includes(bot.id)) {
      if (members.some((member) => member.id === bot.id && member.elsewhere))
        return t("groups.sheet.lockedElsewhere");
      if (settings?.answers === "lead" && settings.lead === bot.id)
        return t("groups.sheet.lockedLead");
      return null;
    }
    if (bot.machine && !bot.machine.primary) return t("groups.sheet.cannotJoinElsewhere");
    return null;
  };

  const say = (error: unknown) => {
    const problem = problemOf(error);
    return problem
      ? t(`groups.sheet.problem.${problem}`, { count: GROUP_NEWCOMER_READS })
      : t("groups.sheet.botsFailed");
  };

  const save = async () => {
    setBusy(true);
    setFailure(null);
    try {
      await onBots([...picked]);
      toast(t("groups.sheet.botsChanged"), {
        action: {
          label: t("groups.sheet.undo"),
          onClick: () => void onBots(held).catch((error: unknown) => toast.error(say(error))),
        },
      });
      onSaved();
    } catch (error) {
      setFailure(say(error));
      setBusy(false);
    }
  };

  return (
    <fieldset id="group-bots" disabled={busy} className="flex min-w-0 flex-col gap-3">
      <legend className="flex w-full items-baseline justify-between px-1 pb-1.5 text-footnote font-medium text-ink-2">
        <span>{t("groups.sheet.members")}</span>
        <span className="font-normal tabular-nums" aria-live="polite">
          {t("groups.picked", { count: picked.length, max: GROUP_MAX_MEMBERS })}
        </span>
      </legend>
      <p className="px-1 text-footnote text-pretty text-ink-2">
        {t("groups.sheet.changeBotsHint", { count: GROUP_NEWCOMER_READS })}
      </p>
      <ul className="card overflow-hidden">
        {list.map((bot, index) => {
          const on = picked.includes(bot.id);
          const reason = reasonOf(bot);
          return (
            <BotCheckRow
              key={bot.id}
              bot={bot}
              machine={machines.get(bot.id)}
              on={on}
              locked={!!reason || (!on && full)}
              reason={reason}
              last={index === list.length - 1}
              onToggle={() => {
                setFailure(null);
                setPicked(on ? picked.filter((id) => id !== bot.id) : [...picked, bot.id]);
              }}
            />
          );
        })}
      </ul>
      {allowed.isError && checks ? (
        <LoadError
          message={t("groups.sheet.checkReadersFailed")}
          onRetry={() => void allowed.refetch()}
        />
      ) : null}
      {failure ? (
        <Notice tone="danger">{failure}</Notice>
      ) : shut ? (
        <Notice tone="warning">{t("groups.sheet.problem.PERSON_NOT_ALLOWED")}</Notice>
      ) : full ? (
        <p className="px-1 text-footnote text-ink-2">
          {t("groups.full", { max: GROUP_MAX_MEMBERS })}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>{t("groups.sheet.cancel")}</Button>
        <Button
          id="group-bots-save"
          variant="primary"
          disabled={
            !changed || few || shut || (checks && (!allowed.isSuccess || allowed.isPlaceholderData))
          }
          busy={busy}
          onClick={() => void save()}
        >
          {few
            ? t("groups.pickMore", { count: GROUP_MIN_MEMBERS - picked.length })
            : t("groups.sheet.saveBots")}
        </Button>
      </div>
    </fieldset>
  );
}
