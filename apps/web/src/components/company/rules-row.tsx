import type { RuleView } from "@novogent/api/schemas/rules";
import { useBotRules, useRuleLine } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { NotebookPen } from "lucide-react";

import { ButtonRow, LinkRow, Tile } from "@/components/settings/list";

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
  const line = useRuleLine();
  return (
    <ButtonRow
      id={rule.id}
      chevron
      title={rule.title}
      {...line(rule, source)}
      onClick={() => onOpen(rule)}
    />
  );
}

/** The row on a Bot's page that opens the working rules it follows. */
export function RulesRow({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const list = useBotRules(botId);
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
