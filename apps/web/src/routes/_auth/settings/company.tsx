import { useAccessStatus, useCompanyContents, useCompanySpending } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeftRight, Bot as BotIcon, ChartPie, Network, Users, Wallet } from "lucide-react";

import { CompanyColour, CompanyLogo, CompanyName } from "@/components/company/appearance";
import { useMoney } from "@/components/company/budget";
import { LinkRow, ListGroup, Tile } from "@/components/settings/list";
import { SettingsPage } from "@/components/settings/settings-page";
import { CompanyTimeZone } from "@/components/settings/time-zone";

export const Route = createFileRoute("/_auth/settings/company")({
  component: CompanySettingsScreen,
});

/**
 * The company as everyone in it sees it: its name, colour and logo, which the owner picks, who and
 * what is in it, its budget this month, and moving it to another Novogent.
 */
function CompanySettingsScreen() {
  const { t } = useTranslation();
  const { owner, may } = useAccessStatus();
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
      <Contents invites={may("invite")} />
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

/** What a row adds once it is known: a number at its end and the names under its title. */
const said = ({ count, names }: { count: number | undefined; names?: string | undefined }) => ({
  ...(names ? { subtitle: names } : {}),
  ...(count === undefined ? {} : { detail: <span className="tabular-nums">{count}</span> }),
});

/** The Bots, the people and the teams, each counted and opening its page. */
function Contents({ invites }: { invites: boolean }) {
  const { t } = useTranslation();
  const { bots, people, teams } = useCompanyContents();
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
        {...said(bots)}
      />
      {invites ? (
        <LinkRow
          to="/people"
          icon={
            <Tile>
              <Users />
            </Tile>
          }
          title={t("settings.rows.people")}
          {...said(people)}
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
        {...said(teams)}
      />
    </ListGroup>
  );
}

/** This month's spend against the company's monthly limit, opening the Budget page. */
function Budget() {
  const { t } = useTranslation();
  const { limit, spent } = useCompanySpending(useMoney());
  const shown = (words: string | undefined) =>
    words === undefined ? {} : { detail: <span className="tabular-nums">{words}</span> };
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
        {...shown(limit)}
      />
      <LinkRow
        to="/company/budget"
        icon={
          <Tile>
            <ChartPie />
          </Tile>
        }
        title={t("settings.company.spent")}
        {...shown(spent)}
      />
    </ListGroup>
  );
}
