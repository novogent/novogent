import type { Rules, RuleView } from "@novogent/api/schemas/rules";
import { useRuleGroups } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton, MainAction } from "@novogent/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { NotebookPen, Plus } from "lucide-react";
import { useState } from "react";

import { useRulePlace } from "@/components/company/rule-change";
import { RuleSheet } from "@/components/company/rule-sheet";
import { IconDisc } from "@/components/icon-disc";
import { Page } from "@/components/page";
import { RuleRow } from "@/components/company/rules-row";
import { ListGroup } from "@/components/settings/list";
import { useWide } from "@/components/shell/browser";
import { EmptyState, Loaded } from "@/components/states";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/company/rules")({ component: RulesScreen });

/**
 * How people want their Bots to work (ADR-030): the person's own rules, those of the Bots they
 * manage, their teams' and the ones for everyone, each opening in a sheet to change or take away.
 */
function RulesScreen() {
  const { t } = useTranslation();
  const wide = useWide();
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
      back={{ to: "/company" }}
      actions={
        some && !wide ? (
          <IconButton variant="primary" label={t("rules.add")} data-action="add-rule" onClick={add}>
            <Plus aria-hidden strokeWidth={2} />
          </IconButton>
        ) : undefined
      }
      aside={
        some && wide ? (
          <MainAction data-action="add-rule" icon={<Plus aria-hidden />} onClick={add}>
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
                id="rules-empty"
                art={<IconDisc icon={NotebookPen} />}
                title={t("rules.empty")}
                action={
                  <Button
                    variant="primary"
                    data-action="add-rule"
                    icon={<Plus aria-hidden strokeWidth={2} />}
                    onClick={add}
                  >
                    {t("rules.add")}
                  </Button>
                }
              >
                {t("rules.emptyDetail")}
              </EmptyState>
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
