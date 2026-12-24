import type { Rules, RuleView } from "@novogent/api/schemas/rules";
import { useBotRules } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Loaded } from "@novogent/ui-native/components/states";
import { useLocalSearchParams } from "expo-router";
import { Plus } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { BotGate } from "@/components/bot-page/rights";
import { useRulePlace } from "@/components/company/rule-change";
import { RuleSheet } from "@/components/company/rule-sheet";
import { RuleRow } from "@/components/company/rules-row";
import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";

/** The working rules of one Bot, for whoever may manage it. */
export default function BotRulesRoute() {
  const { botId } = useLocalSearchParams<{ botId: string }>();
  return (
    <BotGate botId={botId} need="manage">
      <BotRulesScreen key={botId} botId={botId} />
    </BotGate>
  );
}

/**
 * What one Bot follows whoever it works for (ADR-030): the rules of its own, written here by whoever
 * manages it, and those its teams and everyone gave it, in the order they hold.
 */
function BotRulesScreen({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { name } = useBotOf(botId);
  const list = useBotRules(botId);
  const [open, setOpen] = useState(false);
  const [rule, setRule] = useState<RuleView | null>(null);
  const show = (next: RuleView | null) => {
    setRule(next);
    setOpen(true);
  };
  return (
    <BotSubpage
      botId={botId}
      title={t("rules.bot.row", { name })}
      intro={t("rules.bot.intro", { name })}
    >
      <Loaded query={list} failed={t("rules.loadError")}>
        {(data) => (
          <>
            <BotRules data={data} name={name} onOpen={show} />
            <RuleSheet rule={rule} rules={data} bot={botId} open={open} onOpenChange={setOpen} />
          </>
        )}
      </Loaded>
    </BotSubpage>
  );
}

function BotRules({
  data,
  name,
  onOpen,
}: {
  data: Rules;
  name: string;
  onOpen: (rule: RuleView | null) => void;
}) {
  const { t } = useTranslation();
  const placeOf = useRulePlace();
  const own = data.rules.filter(({ scope }) => scope === "bot");
  const above = data.rules.filter(({ scope }) => scope !== "bot");
  return (
    <>
      <ListGroup title={t("rules.bot.own", { name })}>
        {own.length > 0 ? (
          own.map((rule) => <RuleRow key={rule.id} rule={rule} onOpen={onOpen} />)
        ) : (
          <Row title={t("rules.bot.ownEmpty")} subtitle={t("rules.scope.botHint")} />
        )}
      </ListGroup>
      <View className="items-start">
        <Button testID="add-rule" icon={Plus} onPress={() => onOpen(null)}>
          {t("rules.add")}
        </Button>
      </View>
      {above.length > 0 ? (
        <ListGroup title={t("rules.bot.above")} footer={t("rules.bot.aboveFooter")}>
          {above.map((rule) => (
            <RuleRow key={rule.id} rule={rule} source={placeOf(rule)} onOpen={onOpen} />
          ))}
        </ListGroup>
      ) : null}
    </>
  );
}
