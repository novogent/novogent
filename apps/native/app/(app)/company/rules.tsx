import type { Rules, RuleView } from "@novogent/api/schemas/rules";
import { useApi, useRuleGroups } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton, MainAction } from "@novogent/ui-native/components/button";
import { ListGroup } from "@novogent/ui-native/components/list";
import { Page } from "@novogent/ui-native/components/page";
import { EmptyState, Loaded } from "@novogent/ui-native/components/states";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react-native";
import { useState } from "react";

import { useRulePlace } from "@/components/company/rule-change";
import { RuleSheet } from "@/components/company/rule-sheet";
import { RuleRow } from "@/components/company/rules-row";
import { useShell } from "@/components/shell/shell-context";
import { back } from "@/lib/go";

/**
 * How people want their Bots to work (ADR-030): the person's own rules, those of the Bots they
 * manage, their teams' and the ones for everyone, each opening in a sheet to change or take away.
 */
export default function RulesRoute() {
  const { t } = useTranslation();
  const { wide } = useShell();
  const { orpc } = useApi();
  const list = useQuery({ ...orpc.rules.list.queryOptions(), meta: { ownErrorState: true } });
  const [open, setOpen] = useState(false);
  const [rule, setRule] = useState<RuleView | null>(null);
  const show = (next: RuleView | null) => {
    setRule(next);
    setOpen(true);
  };
  const add = () => show(null);
  const none = list.data?.rules.length === 0;
  const some = list.data !== undefined && !none;
  return (
    <Page
      title={t("rules.title")}
      intro={t("rules.intro")}
      onBack={() => back("/company")}
      actions={
        some && !wide ? (
          <IconButton
            testID="add-rule"
            icon={Plus}
            variant="primary"
            label={t("rules.add")}
            onPress={add}
          />
        ) : undefined
      }
      action={
        some && wide ? (
          <MainAction testID="add-rule" icon={Plus} onPress={add}>
            {t("rules.add")}
          </MainAction>
        ) : undefined
      }
    >
      <Loaded query={list} failed={t("rules.loadError")}>
        {(data) => (
          <>
            {none ? (
              <EmptyState
                title={t("rules.empty")}
                body={t("rules.emptyDetail")}
                action={
                  <Button testID="add-rule" variant="primary" icon={Plus} onPress={add}>
                    {t("rules.add")}
                  </Button>
                }
              />
            ) : (
              <RuleGroups data={data} onOpen={show} />
            )}
            <RuleSheet rule={rule} rules={data} open={open} onOpenChange={setOpen} />
          </>
        )}
      </Loaded>
    </Page>
  );
}

function RuleGroups({ data, onOpen }: { data: Rules; onOpen: (rule: RuleView) => void }) {
  return useRuleGroups(data, useRulePlace()).map(({ key, title, footer, rules }) => (
    <ListGroup key={key} title={title} footer={footer}>
      {rules.map((rule) => (
        <RuleRow key={rule.id} rule={rule} onOpen={onOpen} />
      ))}
    </ListGroup>
  ));
}
