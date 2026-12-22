import type { Rules, RuleView } from "@novogent/api/schemas/rules";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton, MainAction } from "@novogent/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { NotebookPen, Plus } from "lucide-react";
import { useState } from "react";

import { useTeamName } from "@/components/company/rule-change";
import { RuleSheet } from "@/components/company/rule-sheet";
import { IconDisc } from "@/components/icon-disc";
import { Page } from "@/components/page";
import { ButtonRow, ListGroup } from "@/components/settings/list";
import { useWide } from "@/components/shell/browser";
import { EmptyState, Loaded } from "@/components/states";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/company/rules")({ component: RulesScreen });

/**
 * How people want their Bots to work (ADR-030): the person's own rules, their teams' and the ones
 * for everyone, each opening in a sheet to change or take away.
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
  const { t } = useTranslation();
  const teamName = useTeamName();
  const of = (scope: RuleView["scope"], team: string | null = null) =>
    data.rules.filter((rule) => rule.scope === scope && rule.team === team);
  const teams = [...new Set(data.rules.flatMap(({ team }) => team ?? []))];
  const groups = [
    { key: "person", title: t("rules.groups.person"), rules: of("person") },
    ...teams.map((team) => ({ key: team, title: teamName(team), rules: of("team", team) })),
    { key: "company", title: t("rules.groups.company"), rules: of("company") },
  ].filter(({ rules }) => rules.length > 0);
  return groups.map(({ key, title, rules }) => (
    <ListGroup
      key={key}
      title={title}
      footer={key === "person" ? t("rules.groups.personFooter") : undefined}
    >
      {rules.map((rule) => (
        <ButtonRow
          key={rule.id}
          id={rule.id}
          chevron
          title={rule.title}
          subtitle={
            rule.readWhen ? t("rules.readWhen", { when: rule.readWhen }) : (rule.text ?? undefined)
          }
          detail={
            rule.waiting
              ? t(rule.waiting.removal ? "rules.waitingRemoval" : "rules.waiting")
              : rule.binding
                ? t("rules.binding")
                : undefined
          }
          onClick={() => onOpen(rule)}
        />
      ))}
    </ListGroup>
  ));
}
