import { joinList, useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeftRight, Bot as BotIcon, ChartPie, Network, Users, Wallet } from "lucide-react";

import { CompanyColour, CompanyLogo, CompanyName } from "@/components/company/appearance";
import { useMoney } from "@/components/company/budget";
import { LinkRow, ListGroup, Tile } from "@/components/settings/list";
import { SettingsPage } from "@/components/settings/settings-page";
import { CompanyTimeZone } from "@/components/settings/time-zone";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/settings/company")({
  component: CompanySettingsScreen,
});

/**
 * The company as everyone in it sees it: its name, colour and logo, which the owner picks, who and
 * what is in it, its budget this month, and moving it to another Novogent.
 */
function CompanySettingsScreen() {
  const { t } = useTranslation();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  return (
    <SettingsPage title={t("settings.company.title")} intro={t("settings.company.intro")}>
      {owner ? (
        <>
          <CompanyName />
          <CompanyColour />
          <CompanyLogo />
          <CompanyTimeZone />
        </>
      ) : null}
      <Contents owner={owner} />
      <Budget />
      <ListGroup>
        <LinkRow
          to="/settings/transfer"
          icon={
            <Tile>
              <ArrowLeftRight />
            </Tile>
          }
          title={t("settings.rows.transfer")}
        />
      </ListGroup>
    </SettingsPage>
  );
}

/**
 * The Bots, the people and the teams, each counted and opening its page; the people and the teams
 * (each named by who leads it) are named under their rows.
 */
function Contents({ owner }: { owner: boolean }) {
  const { t, i18n } = useTranslation();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    meta: { ownErrorState: true },
  });
  const members = chart.data?.members ?? [];
  const named = (names: string[]) =>
    names.length > 0 ? { subtitle: joinList(names, i18n.language) } : {};
  const people = members.filter((member) => member.kind === "person");
  const leads = (chart.data?.teams ?? []).flatMap((key) =>
    members.filter((member) => member.key === key).map((member) => member.name),
  );
  const count = (value: number | undefined) =>
    value === undefined ? {} : { detail: <span className="tabular-nums">{value}</span> };
  return (
    <ListGroup title={t("settings.company.contents")}>
      <LinkRow
        to="/bots"
        icon={
          <Tile>
            <BotIcon />
          </Tile>
        }
        title={t("settings.rows.bots")}
        {...count(bots.data?.length)}
      />
      {owner ? (
        <LinkRow
          to="/invitations"
          icon={
            <Tile>
              <Users />
            </Tile>
          }
          title={t("settings.rows.people")}
          {...named(people.map((member) => member.name))}
          {...count(chart.data ? people.length : undefined)}
        />
      ) : null}
      <LinkRow
        to="/company/organization"
        icon={
          <Tile>
            <Network />
          </Tile>
        }
        title={t("settings.company.teams")}
        {...named(leads)}
        {...count(chart.data?.teams.length)}
      />
    </ListGroup>
  );
}

/** This month's spend against the company's monthly limit, opening the Budget page. */
function Budget() {
  const { t } = useTranslation();
  const money = useMoney();
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  const rule = budget.data?.rules.find((each) => each.botId === null);
  const spentCents = budget.data ? Math.round(budget.data.spent * 100) : null;
  const share =
    rule && spentCents !== null && rule.limitCents > 0
      ? Math.round((spentCents / rule.limitCents) * 100)
      : null;
  return (
    <ListGroup title={t("settings.company.budget")}>
      <LinkRow
        to="/company/budget"
        icon={
          <Tile>
            <Wallet />
          </Tile>
        }
        title={t("settings.company.monthlyLimit")}
        {...(budget.data
          ? {
              detail: (
                <span className="tabular-nums">
                  {rule ? money(rule.limitCents) : t("settings.company.noLimit")}
                </span>
              ),
            }
          : {})}
      />
      <LinkRow
        to="/company/budget"
        icon={
          <Tile>
            <ChartPie />
          </Tile>
        }
        title={t("settings.company.spent")}
        {...(spentCents === null
          ? {}
          : {
              detail: (
                <span className="tabular-nums">
                  {share === null
                    ? money(spentCents)
                    : t("settings.company.spentShare", { spent: money(spentCents), share })}
                </span>
              ),
            })}
      />
    </ListGroup>
  );
}
