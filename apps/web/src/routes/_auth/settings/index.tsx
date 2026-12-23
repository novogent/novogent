import { readinessGroups } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { Navigate, createFileRoute } from "@tanstack/react-router";
import {
  Archive,
  Bell,
  Building2,
  Contrast,
  Globe,
  Info,
  Lightbulb,
  ListChecks,
  Server,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { ReactNode } from "react";

import { useCompanyName } from "@/components/company/appearance";
import { useHeadcount, useMemberTitle } from "@/components/company/headcount";
import { useMemoryService } from "@/components/memory/use-memory-service";
import { Page } from "@/components/page";
import { PersonMark } from "@/components/person-mark";
import { useDevices } from "@/components/security/queries";
import { StatusDot, useServerHealth } from "@/components/settings/frame";
import { LinkRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { ThemeChoice } from "@/components/settings/look";
import { useWide } from "@/components/shell/browser";
import { authClient } from "@/lib/auth-client";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/settings/")({
  component: SettingsScreen,
});

/**
 * Settings on a phone: the person's account with their theme, then each section as a row naming
 * where it stands. The wide frame lists the sections beside the open one, so there it opens Models.
 */
function SettingsScreen() {
  const { t } = useTranslation();
  const wide = useWide();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  if (wide) return <Navigate to="/settings/models" replace />;
  return (
    <Page title={t("settings.title")} back={{ to: "/" }}>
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
  const session = authClient.useSession();
  const user = session.data?.user;
  const title = useMemberTitle(user?.id);
  return (
    <section aria-label={t("settings.account.title")}>
      <ListGroup>
        {user ? (
          <LinkRow
            to="/settings/profile"
            id="settings-profile"
            icon={
              <PersonMark
                name={user.name || user.email}
                picture={user.image ?? null}
                className="size-10 bg-accent text-subhead text-accent-ink"
              />
            }
            title={
              <>
                <span className="sr-only">{t("settings.account.title")}, </span>
                <span className="font-heading font-medium">{user.name || user.email}</span>
              </>
            }
            subtitle={
              title ? t("settings.index.titleEmail", { title, email: user.email }) : user.email
            }
          />
        ) : null}
        <Row
          icon={
            <Tile>
              <Contrast />
            </Tile>
          }
          title={t("settings.appearance.theme")}
          trailing={<ThemeChoice />}
          folds
        />
      </ListGroup>
    </section>
  );
}

/** A section's row: its tile, its name and, once known, where it stands. */
function SectionRow({
  to,
  icon,
  title,
  detail,
}: {
  to:
    | "/settings/setup"
    | "/settings/company"
    | "/settings/models"
    | "/settings/notifications"
    | "/settings/memory"
    | "/settings/security"
    | "/settings/remote-access"
    | "/settings/backups"
    | "/settings/server"
    | "/settings/about";
  icon: ReactNode;
  title: string;
  detail?: ReactNode;
}) {
  return (
    <LinkRow to={to} icon={<Tile>{icon}</Tile>} title={title} {...(detail ? { detail } : {})} />
  );
}

function SetupRow() {
  const { t } = useTranslation();
  const readiness = useQuery({
    ...orpc.setup.readiness.queryOptions(),
    meta: { ownErrorState: true },
  });
  const todo = readiness.data ? readinessGroups(readiness.data.items).todo.length : undefined;
  return (
    <SectionRow
      to="/settings/setup"
      icon={<ListChecks />}
      title={t("settings.sections.setup")}
      detail={
        todo === undefined
          ? null
          : todo === 0
            ? t("readiness.states.ready")
            : t("readiness.todo", { count: todo })
      }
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
      icon={<Building2 />}
      title={t("settings.sections.company")}
      detail={company ?? headcount}
    />
  );
}

function ModelsRow() {
  const { t } = useTranslation();
  const overview = useQuery({
    ...orpc.accounts.overview.queryOptions({ input: { home: "primary" } }),
    retry: false,
    meta: { ownErrorState: true },
  });
  const count = overview.data?.services.length;
  return (
    <SectionRow
      to="/settings/models"
      icon={<Sparkles />}
      title={t("settings.sections.models")}
      detail={
        count === undefined
          ? null
          : count === 0
            ? t("settings.rows.modelsNone")
            : t("settings.index.services", { count })
      }
    />
  );
}

function NotificationsRow() {
  const { t, i18n } = useTranslation();
  const overview = useQuery({
    ...orpc.notifications.overview.queryOptions({ input: {} }),
    meta: { ownErrorState: true },
  });
  const quiet = overview.data?.quietHours;
  const clock = new Intl.DateTimeFormat(i18n.language, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
  const show = (minutes: number) => clock.format(Date.UTC(2000, 0, 1, 0, minutes));
  return (
    <SectionRow
      to="/settings/notifications"
      icon={<Bell />}
      title={t("settings.sections.notifications")}
      detail={
        quiet ? t("settings.index.quiet", { start: show(quiet.start), end: show(quiet.end) }) : null
      }
    />
  );
}

function MemoryRow() {
  const { t } = useTranslation();
  const memory = useMemoryService();
  return (
    <SectionRow
      to="/settings/memory"
      icon={<Lightbulb />}
      title={t("settings.sections.memory")}
      detail={
        memory.data ? (memory.data.on ? t("memory.setup.row.on") : t("memory.setup.row.off")) : null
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
      icon={<ShieldCheck />}
      title={t("settings.rows.security")}
      detail={devices.data ? t("settings.index.devices", { count: devices.data.length }) : null}
    />
  );
}

function RemoteAccessRow() {
  const { t } = useTranslation();
  const status = useQuery({
    ...orpc.remoteAccess.status.queryOptions(),
    retry: false,
    meta: { ownErrorState: true },
  });
  const address = status.data
    ? status.data.installed
      ? status.data.url
      : status.data.addresses[0]
    : undefined;
  return (
    <SectionRow
      to="/settings/remote-access"
      icon={<Globe />}
      title={t("settings.sections.remoteAccess")}
      detail={address ? hostOf(address) : null}
    />
  );
}

/** An address as a person reads it: its host, without the scheme. */
function hostOf(address: string): string {
  try {
    return new URL(address).host || address;
  } catch {
    return address;
  }
}

function BackupsRow() {
  const { t } = useTranslation();
  const backups = useQuery({
    ...orpc.backups.status.queryOptions(),
    retry: false,
    meta: { ownErrorState: true },
  });
  return (
    <SectionRow
      to="/settings/backups"
      icon={<Archive />}
      title={t("settings.sections.backups")}
      detail={
        backups.data?.available
          ? backups.data.on
            ? t("settings.rows.backupsOn")
            : t("settings.rows.backupsOff")
          : null
      }
    />
  );
}

function ServerRow() {
  const { t } = useTranslation();
  const health = useServerHealth();
  return (
    <SectionRow
      to="/settings/server"
      icon={<Server />}
      title={t("settings.sections.server")}
      detail={
        health ? (
          <span className="flex items-center gap-2">
            <StatusDot tone={health.tone} />
            {health.words}
          </span>
        ) : null
      }
    />
  );
}

function AboutRow() {
  const { t } = useTranslation();
  const about = useQuery({ ...orpc.settings.about.queryOptions(), meta: { ownErrorState: true } });
  return (
    <SectionRow
      to="/settings/about"
      icon={<Info />}
      title={t("settings.sections.about")}
      detail={
        about.data ? (
          <span className="tabular-nums">
            {t("settings.index.version", { version: about.data.novogentVersion })}
          </span>
        ) : null
      }
    />
  );
}
