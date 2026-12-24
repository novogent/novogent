import { useAccessStatus, useCompanyContents, useCompanySpending } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import {
  ArrowLeftRight,
  Bot as BotIcon,
  ChartPie,
  type LucideIcon,
  Network,
  Users,
  Wallet,
} from "lucide-react-native";

import { CompanyColour, CompanyLogo, CompanyName } from "@/components/company/appearance";
import { useMoney } from "@/components/company/budget";
import { SettingsPage } from "@/components/settings/settings-page";
import { CompanyTimeZone } from "@/components/settings/time-zone";
import { go, type Path } from "@/lib/go";

/**
 * The company as everyone in it sees it: its name, colour and logo, which the owner picks, who and
 * what is in it, its budget this month, and moving it to another Novogent.
 */
export default function CompanySettingsScreen() {
  const { t } = useTranslation();
  const { owner } = useAccessStatus();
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
        <PageRow
          to="/settings/transfer"
          icon={ArrowLeftRight}
          title={t("settings.rows.transfer")}
        />
      </ListGroup>
    </SettingsPage>
  );
}

function PageRow({
  to,
  icon,
  title,
  names,
  detail,
}: {
  to: Path;
  icon: LucideIcon;
  title: string;
  names?: string | undefined;
  detail?: string | undefined;
}) {
  return (
    <Row
      leading={<Tile icon={icon} />}
      title={title}
      subtitle={names || undefined}
      detail={detail}
      opens
      onPress={() => go(to)}
    />
  );
}

/** What a row adds once it is known: a number at its end and the names under its title. */
const said = ({ count, names }: { count: number | undefined; names?: string | undefined }) => ({
  names,
  detail: count === undefined ? undefined : String(count),
});

/** The Bots, the people and the teams, each counted and opening its page. */
function Contents({ owner }: { owner: boolean }) {
  const { t } = useTranslation();
  const { bots, people, teams } = useCompanyContents();
  return (
    <ListGroup title={t("settings.company.contents")}>
      <PageRow to="/bots" icon={BotIcon} title={t("settings.rows.bots")} {...said(bots)} />
      {owner ? (
        <PageRow
          to="/invitations"
          icon={Users}
          title={t("settings.rows.people")}
          {...said(people)}
        />
      ) : null}
      <PageRow
        to="/company/organization"
        icon={Network}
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
  return (
    <ListGroup title={t("settings.company.budget")}>
      <PageRow
        to="/company/budget"
        icon={Wallet}
        title={t("settings.company.monthlyLimit")}
        detail={limit}
      />
      <PageRow
        to="/company/budget"
        icon={ChartPie}
        title={t("settings.company.spent")}
        detail={spent}
      />
    </ListGroup>
  );
}
