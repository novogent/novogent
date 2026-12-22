import type { Rules, RuleView } from "@novogent/api/schemas/rules";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";

import { BotGate } from "@/components/bot-page/rights";
import { useRulePlace } from "@/components/company/rule-change";
import { RuleSheet } from "@/components/company/rule-sheet";
import { RuleRow } from "@/components/company/rules-row";
import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { ListGroup, NoteRow } from "@/components/settings/list";
import { Loaded } from "@/components/states";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/bots/$botId/rules")({ component: BotRulesRoute });

function BotRulesRoute() {
  const { botId } = Route.useParams();
  const { t } = useTranslation();
  const { name } = useBotOf(botId);
  const title = t("rules.bot.row", { name });
  return (
    <BotGate botId={botId} need="manage" title={title}>
      <BotRulesScreen key={botId} botId={botId} name={name} title={title} />
    </BotGate>
  );
}

/**
 * What one Bot follows whoever it works for (ADR-030): the rules of its own, written here by whoever
 * manages it, and those its teams and everyone gave it, in the order they hold.
 */
function BotRulesScreen({ botId, name, title }: { botId: string; name: string; title: string }) {
  const { t } = useTranslation();
  const list = useQuery({
    ...orpc.rules.list.queryOptions({ input: { bot: botId } }),
    meta: { ownErrorState: true },
  });
  const [open, setOpen] = useState(false);
  const [rule, setRule] = useState<RuleView | null>(null);
  const show = (next: RuleView | null) => {
    setRule(next);
    setOpen(true);
  };
  return (
    <BotSubpage botId={botId} title={title} intro={t("rules.bot.intro", { name })}>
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
          <NoteRow title={t("rules.bot.ownEmpty")}>{t("rules.scope.botHint")}</NoteRow>
        )}
      </ListGroup>
      <Button
        data-action="add-rule"
        className="self-start"
        icon={<Plus aria-hidden strokeWidth={2} />}
        onClick={() => onOpen(null)}
      >
        {t("rules.add")}
      </Button>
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
