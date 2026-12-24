import {
  useAboutDetail,
  useAccessStatus,
  useBackupsDetail,
  useHeadcount,
  useMemberTitle,
  useModelsDetail,
  useQuietDetail,
  useRemoteAccessDetail,
  useServerHealth,
  useSetupDetail,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Page } from "@novogent/ui-native/components/page";
import {
  Archive,
  Bell,
  Building2,
  Contrast,
  Globe,
  Info,
  Lightbulb,
  ListChecks,
  type LucideIcon,
  Server,
  ShieldCheck,
  Sparkles,
} from "lucide-react-native";

import { useCompanyName } from "@/components/company/appearance";
import { PersonMark } from "@/components/marks";
import { useMemoryService } from "@/components/memory/use-memory-service";
import { useDevices } from "@/components/security/queries";
import { StatusDot, type StatusTone } from "@/components/settings/frame";
import { ThemeChoice } from "@/components/settings/look";
import { back, go, type Path } from "@/lib/go";
import { useSession } from "@/lib/session";

/**
 * Settings: the person's account with their theme, then each section as a row naming where it
 * stands.
 */
export default function SettingsScreen() {
  const { t } = useTranslation();
  const { owner } = useAccessStatus();
  return (
    <Page title={t("settings.title")} onBack={() => back("/")}>
      <AccountCard />
      <ListGroup>
        <SetupRow />
      </ListGroup>
      <ListGroup title={t("settings.index.companyAndBots")}>
        <CompanyRow />
        <ModelsRow />
        <NotificationsRow />
        <MemoryRow />
      </ListGroup>
      <ListGroup title={t("settings.index.access")}>
        <SecurityRow />
        {owner ? <RemoteAccessRow /> : null}
        {owner ? <BackupsRow /> : null}
        <ServerRow />
        <AboutRow />
      </ListGroup>
    </Page>
  );
}

/** The signed-in person, opening their account, and the theme they see Novogent in. */
function AccountCard() {
  const { t } = useTranslation();
  const { person, picture } = useSession();
  const title = useMemberTitle(person.id);
  const name = person.name || person.email;
  return (
    <ListGroup title={t("settings.account.title")}>
      <Row
        testID="settings-profile"
        leading={<PersonMark name={name} picture={picture} size={40} />}
        title={name}
        subtitle={
          title ? t("settings.index.titleEmail", { title, email: person.email }) : person.email
        }
        opens
        onPress={() => go("/settings/profile")}
      />
      <Row
        leading={<Tile icon={Contrast} />}
        title={t("settings.appearance.theme")}
        trailing={<ThemeChoice />}
      />
    </ListGroup>
  );
}

/** A section's row: its tile, its name and, once known, where it stands. */
function SectionRow({
  to,
  icon,
  title,
  detail,
  tone,
}: {
  to: Path;
  icon: LucideIcon;
  title: string;
  detail?: string | null;
  tone?: StatusTone;
}) {
  return (
    <Row
      testID={to.slice(1).replaceAll("/", "-")}
      leading={<Tile icon={icon} />}
      title={title}
      detail={detail ?? undefined}
      trailing={tone ? <StatusDot tone={tone} /> : undefined}
      opens
      onPress={() => go(to)}
    />
  );
}

function SetupRow() {
  const { t } = useTranslation();
  const detail = useSetupDetail();
  return (
    <SectionRow
      to="/settings/setup"
      icon={ListChecks}
      title={t("settings.sections.setup")}
      detail={detail}
    />
  );
}

function CompanyRow() {
  const { t } = useTranslation();
  const headcount = useHeadcount();
  const company = useCompanyName();
  return (
    <SectionRow
      to="/settings/company"
      icon={Building2}
      title={t("settings.sections.company")}
      detail={company ?? headcount}
    />
  );
}

function ModelsRow() {
  const { t } = useTranslation();
  const detail = useModelsDetail();
  return (
    <SectionRow
      to="/settings/models"
      icon={Sparkles}
      title={t("settings.sections.models")}
      detail={detail}
    />
  );
}

function NotificationsRow() {
  const { t } = useTranslation();
  const detail = useQuietDetail();
  return (
    <SectionRow
      to="/settings/notifications"
      icon={Bell}
      title={t("settings.sections.notifications")}
      detail={detail}
    />
  );
}

function MemoryRow() {
  const { t } = useTranslation();
  const memory = useMemoryService();
  return (
    <SectionRow
      to="/settings/memory"
      icon={Lightbulb}
      title={t("settings.sections.memory")}
      detail={
        memory.data ? t(memory.data.on ? "memory.setup.row.on" : "memory.setup.row.off") : null
      }
    />
  );
}

function SecurityRow() {
  const { t } = useTranslation();
  const devices = useDevices();
  return (
    <SectionRow
      to="/settings/security"
      icon={ShieldCheck}
      title={t("settings.rows.security")}
      detail={devices.data ? t("settings.index.devices", { count: devices.data.length }) : null}
    />
  );
}

function RemoteAccessRow() {
  const { t } = useTranslation();
  const detail = useRemoteAccessDetail();
  return (
    <SectionRow
      to="/settings/remote-access"
      icon={Globe}
      title={t("settings.sections.remoteAccess")}
      detail={detail}
    />
  );
}

function BackupsRow() {
  const { t } = useTranslation();
  const detail = useBackupsDetail();
  return (
    <SectionRow
      to="/settings/backups"
      icon={Archive}
      title={t("settings.sections.backups")}
      detail={detail}
    />
  );
}

function ServerRow() {
  const { t } = useTranslation();
  const health = useServerHealth();
  return (
    <SectionRow
      to="/settings/server"
      icon={Server}
      title={t("settings.sections.server")}
      detail={health?.words}
      tone={health?.tone}
    />
  );
}

function AboutRow() {
  const { t } = useTranslation();
  const version = useAboutDetail();
  return (
    <SectionRow
      to="/settings/about"
      icon={Info}
      title={t("settings.sections.about")}
      detail={version}
    />
  );
}
