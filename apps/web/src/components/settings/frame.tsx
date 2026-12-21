import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { useCompanyName } from "@/components/company/appearance";
import { useMemberTitle } from "@/components/company/headcount";
import { Page } from "@/components/page";
import { useShownPath } from "@/components/shell/shown-path";
import { authClient } from "@/lib/auth-client";
import { orpc } from "@/utils/orpc";

import { modelSearch } from "./model-home";
import { SETTINGS_SECTIONS, settingsSectionAt, type SettingsSection } from "./sections";
import { SettingsFrame } from "./settings-page";

/**
 * Settings in the wide frame: the title over who is looking, then the sections nav card beside the
 * open section, which the routed page draws as a part of the frame (`SettingsPage`).
 */
export function SettingsWideFrame({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <Page title={t("settings.title")} intro={<WhoLine />} width="wide">
      <div className="flex items-start gap-6">
        <SettingsNav />
        <div className="@container min-w-0 flex-1">
          <SettingsFrame.Provider value>{children}</SettingsFrame.Provider>
        </div>
      </div>
    </Page>
  );
}

/**
 * "Company · Name, Title": the company's name where the app knows it (a browser has none), then
 * the signed-in person with what the company calls them.
 */
function WhoLine() {
  const { t } = useTranslation();
  const session = authClient.useSession();
  const user = session.data?.user;
  const title = useMemberTitle(user?.id);
  const company = useCompanyName();
  const name = user ? user.name || user.email : null;
  if (!name) return null;
  const person = title ? t("settings.frame.person", { name, title }) : name;
  return <>{company ? t("settings.frame.line", { company, person }) : person}</>;
}

/** The sections, the open one in the ink, the server's with a dot of how it is doing. */
function SettingsNav() {
  const { t } = useTranslation();
  const path = useShownPath();
  const open = settingsSectionAt(path);
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  return (
    <nav
      aria-label={t("settings.sections.label")}
      className="flex w-58 shrink-0 flex-col gap-0.5 card p-2"
    >
      {SETTINGS_SECTIONS.filter((section) => owner || !section.owner).map((section) => (
        <NavRow key={section.id} section={section} current={open?.id === section.id} />
      ))}
    </nav>
  );
}

function NavRow({ section, current }: { section: SettingsSection; current: boolean }) {
  const { t } = useTranslation();
  const Icon = section.icon;
  return (
    <Link
      to={section.to}
      search={current && section.id === "models" ? modelSearch : undefined}
      aria-current={current ? "page" : undefined}
      data-settings-section={section.id}
      className={cn(
        "pressable flex h-10 items-center gap-3 rounded-full px-3 text-start text-body select-none",
        current ? "bg-accent font-medium text-accent-ink" : "text-ink hover:bg-fill-2",
      )}
    >
      <Icon
        aria-hidden
        strokeWidth={1.8}
        className={cn("size-4.5 shrink-0", current ? "text-accent-ink" : "text-ink-2")}
      />
      <span className="min-w-0 flex-1 truncate">{t(`settings.sections.${section.id}`)}</span>
      {section.id === "server" ? <ServerDot /> : null}
    </Link>
  );
}

/**
 * How the server is doing, in words and the dot's colour: green while it runs well, amber when
 * something needs a look, red while Hermes is out of reach; null until it answers.
 */
export function useServerHealth(): { tone: string; words: string } | null {
  const { t } = useTranslation();
  const server = useQuery({
    ...orpc.settings.server.queryOptions(),
    retry: 1,
    meta: { ownErrorState: true },
  });
  if (server.isError) return { tone: "bg-danger", words: t("settings.index.serverUnreachable") };
  if (!server.data) return null;
  return server.data.healthy
    ? { tone: "bg-success", words: t("settings.index.serverHealthy") }
    : { tone: "bg-warning", words: t("settings.index.serverDegraded") };
}

/** A 7 px status dot in a tone from `useServerHealth`. */
export function StatusDot({ tone }: { tone: string }) {
  return <span aria-hidden className={cn("size-1.75 shrink-0 rounded-full", tone)} />;
}

function ServerDot() {
  const health = useServerHealth();
  if (!health) return null;
  return (
    <>
      <StatusDot tone={health.tone} />
      <span className="sr-only">{health.words}</span>
    </>
  );
}
