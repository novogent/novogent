import type { RuleView } from "@novogent/api/schemas/rules";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { NotebookPen } from "lucide-react";

import { ButtonRow, LinkRow, Tile } from "@/components/settings/list";
import { orpc } from "@/utils/orpc";

/** One rule in a list: its title, what it says or when it is read, and what sets it apart. */
export function RuleRow({
  rule,
  source,
  onOpen,
}: {
  rule: RuleView;
  /** Whom it is for, in a list that mixes them. */
  source?: string;
  onOpen: (rule: RuleView) => void;
}) {
  const { t } = useTranslation();
  const says = rule.readWhen ? t("rules.readWhen", { when: rule.readWhen }) : rule.text;
  return (
    <ButtonRow
      id={rule.id}
      chevron
      title={rule.title}
      subtitle={[source, says].filter(Boolean).join(" · ")}
      detail={
        rule.waiting
          ? t(rule.waiting.removal ? "rules.waitingRemoval" : "rules.waiting")
          : rule.binding
            ? t("rules.binding")
            : undefined
      }
      onClick={() => onOpen(rule)}
    />
  );
}

/** The row on a Bot's page that opens the working rules it follows. */
export function RulesRow({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const list = useQuery({
    ...orpc.rules.list.queryOptions({ input: { bot: botId } }),
    meta: { ownErrorState: true },
  });
  return (
    <LinkRow
      id="bot-rules"
      to="/bots/$botId/rules"
      params={{ botId }}
      icon={
        <Tile>
          <NotebookPen />
        </Tile>
      }
      title={t("rules.bot.row", { name })}
      detail={list.data ? t("rules.count", { count: list.data.rules.length }) : undefined}
    />
  );
}
