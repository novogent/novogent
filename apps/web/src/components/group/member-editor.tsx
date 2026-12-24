import {
  GROUP_MAX_MEMBERS,
  GROUP_NEWCOMER_READS,
  type GroupSettings,
} from "@novogent/api/schemas/groups";
import type { Audience } from "@novogent/api/schemas/shared";
import { useGroupBots, type MemberView } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";

import { useBotMachines } from "@/components/roster/machines";
import { useShell } from "@/components/shell/shell-context";
import { LoadError, Notice } from "@/components/states";
import { authClient } from "@/lib/auth-client";

import { BotCheckRow } from "./bot-check-row";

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
  const editor = useGroupBots({
    members,
    audience,
    settings,
    roster,
    machines,
    me,
    onBots,
    onSaved,
  });

  return (
    <fieldset id="group-bots" disabled={editor.busy} className="flex min-w-0 flex-col gap-3">
      <legend className="flex w-full items-baseline justify-between px-1 pb-1.5 text-footnote font-medium text-ink-2">
        <span>{t("groups.sheet.members")}</span>
        <span className="font-normal tabular-nums" aria-live="polite">
          {t("groups.picked", { count: editor.count, max: GROUP_MAX_MEMBERS })}
        </span>
      </legend>
      <p className="px-1 text-footnote text-pretty text-ink-2">
        {t("groups.sheet.changeBotsHint", { count: GROUP_NEWCOMER_READS })}
      </p>
      <ul className="card overflow-hidden">
        {editor.choices.map((choice, index) => (
          <BotCheckRow
            key={choice.bot.id}
            {...choice}
            last={index === editor.choices.length - 1}
            onToggle={() => editor.toggle(choice.bot)}
          />
        ))}
      </ul>
      {editor.checkFailed ? (
        <LoadError message={t("groups.sheet.checkReadersFailed")} onRetry={editor.checkAgain} />
      ) : null}
      {editor.failure ? (
        <Notice tone="danger">{editor.failure}</Notice>
      ) : editor.shut ? (
        <Notice tone="warning">{t("groups.sheet.problem.PERSON_NOT_ALLOWED")}</Notice>
      ) : editor.full ? (
        <p className="px-1 text-footnote text-ink-2">
          {t("groups.full", { max: GROUP_MAX_MEMBERS })}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>{t("groups.sheet.cancel")}</Button>
        <Button
          id="group-bots-save"
          variant="primary"
          disabled={!editor.ready}
          busy={editor.busy}
          onClick={() => void editor.save()}
        >
          {editor.action}
        </Button>
      </div>
    </fieldset>
  );
}
