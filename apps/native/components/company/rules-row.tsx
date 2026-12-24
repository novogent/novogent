import type { RuleView } from "@novogent/api/schemas/rules";
import { useBotRules, useRuleLine } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Row, Tile } from "@novogent/ui-native/components/list";
import { NotebookPen } from "lucide-react-native";

import { go } from "@/lib/go";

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
  const { subtitle, detail } = useRuleLine()(rule, source);
  return (
    <Row
      testID={`rule-${rule.id}`}
      title={rule.title}
      subtitle={subtitle}
      detail={detail}
      opens
      onPress={() => onOpen(rule)}
    />
  );
}

/** The row on a Bot's page that opens the working rules it follows. */
export function RulesRow({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const list = useBotRules(botId);
  return (
    <Row
      testID="bot-rules"
      leading={<Tile icon={NotebookPen} />}
      title={t("rules.bot.row", { name })}
      detail={list.data ? t("rules.count", { count: list.data.rules.length }) : undefined}
      opens
      onPress={() => go(`/bots/${botId}/rules`)}
    />
  );
}
