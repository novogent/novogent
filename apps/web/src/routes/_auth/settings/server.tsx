import { type ServerHome, useAccessStatus, useDiagnosis } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Activity, Blocks, Database, HardDrive, MemoryStick, MessageCircle } from "lucide-react";

import { OwnComputerNotice } from "@/components/company/work-place";
import { HomeChoice } from "@/components/roster/home-choice";
import { HermesMachines } from "@/components/settings/hermes-machines";
import { HermesOffline } from "@/components/settings/hermes-offline";
import { HermesUpdatePanel } from "@/components/settings/hermes-update";
import { KeepAwake } from "@/components/settings/keep-awake";
import { ListGroup, NoteRow, Row, Tile } from "@/components/settings/list";
import { homeSearch, modelSearch } from "@/components/settings/model-home";
import { NovogentUpdatePanel } from "@/components/settings/novogent-update";
import { AccessUnread } from "@/components/settings/owner-only";
import { ServerHealth, useServerHome } from "@/components/settings/server-health";
import { SettingsPage } from "@/components/settings/settings-page";
import { Workspaces } from "@/components/settings/workspaces";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";

export const Route = createFileRoute("/_auth/settings/server")({
  validateSearch: modelSearch,
  component: ServerScreen,
});

function Dot({ tone }: { tone: "ok" | "warn" | "bad" }) {
  const color = tone === "ok" ? "bg-success" : tone === "warn" ? "bg-warning" : "bg-danger";
  return <span aria-hidden className={`inline-block size-2 shrink-0 rounded-full ${color}`} />;
}

/** Memory or disk: what is free, with a note when Hermes reports pressure. */
function PressureRow({
  icon,
  title,
  room: { known, tone, words, note },
}: {
  icon: ReactNode;
  title: string;
  room: ReturnType<ReturnType<typeof useDiagnosis>["room"]>;
}) {
  return (
    <Row
      icon={<Tile>{icon}</Tile>}
      title={title}
      wrap
      subtitle={
        <>
          <span className="flex items-center gap-1.5">
            {known ? (
              <Dot tone={tone === "danger" ? "bad" : tone === "warning" ? "warn" : "ok"} />
            ) : null}
            {words}
          </span>
          {note ? <span className="block">{note}</span> : null}
        </>
      }
    />
  );
}

function ServerScreen() {
  const { t } = useTranslation();
  const { home = "primary" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const selection = useServerHome(home);
  const { choice, primary } = selection;
  const access = useAccessStatus();
  const { owner } = access;
  return (
    <SettingsPage title={t("settings.server.title")} intro={t("settings.server.intro")}>
      {access.unread ? <AccessUnread retry={access.retry} /> : null}
      {owner ? <Workspaces /> : null}
      <OwnComputerNotice />
      {owner ? <NovogentUpdatePanel /> : null}
      {owner ? (
        <HomeChoice
          id="server-home"
          choice={choice}
          className="max-w-80"
          onChange={(next) => void navigate({ search: homeSearch(next), replace: true })}
        />
      ) : null}
      {!primary && !owner ? (
        access.isPending ? (
          <ListSkeleton />
        ) : access.unread ? null : (
          <EmptyState>{t("common.ownerOnly")}</EmptyState>
        )
      ) : primary || choice.available ? (
        <Diagnostics key={home} selection={selection} owner={owner} />
      ) : null}
      {owner ? <HermesMachines /> : null}
    </SettingsPage>
  );
}

function Diagnostics({ selection, owner }: { selection: ServerHome; owner: boolean }) {
  const { t } = useTranslation();
  const {
    primary,
    bots,
    choice: { home },
  } = selection;
  const { status, capabilities, failed, offline, retry, mainName, room } = useDiagnosis(selection);

  if (failed || status.isError)
    return offline ? (
      <HermesOffline onRetry={retry} />
    ) : (
      <LoadError message={t("settings.hermesOffline")} onRetry={retry} />
    );
  // Plugin capabilities can answer while Hermes is still collecting host diagnostics.
  const overview = (
    <>
      <Row
        icon={
          <Tile>
            <Activity />
          </Tile>
        }
        title={t("settings.server.hermes")}
        subtitle={
          status.isPending ? (
            t("settings.server.checking")
          ) : (
            <span className="flex items-center gap-1.5">
              <Dot tone={status.data.healthy ? "ok" : "warn"} />
              {status.data.healthy ? t("settings.server.healthy") : t("settings.server.degraded")}
            </span>
          )
        }
        detail={<span className="tabular-nums">{status.data?.hermesVersion}</span>}
      />
      <Row
        id="novogent-plugin"
        icon={
          <Tile>
            <Blocks />
          </Tile>
        }
        title={t("settings.server.plugin")}
        detail={
          capabilities.isPending ? (
            t("settings.server.checking")
          ) : capabilities.isError ? (
            t("settings.server.unknown")
          ) : capabilities.data.plugin ? (
            <span className="flex items-center gap-1.5">
              <Dot tone="ok" />
              <span data-plugin-version className="tabular-nums">
                {capabilities.data.plugin.version}
              </span>
            </span>
          ) : (
            <span className="flex items-center gap-1.5">
              <Dot tone="warn" />
              {t("settings.server.pluginOff")}
            </span>
          )
        }
      />
    </>
  );
  if (status.isPending)
    return (
      <>
        <ListGroup title={t("settings.server.status")}>{overview}</ListGroup>
        <ListSkeleton rows={3} />
      </>
    );
  return (
    <>
      <ListGroup title={t("settings.server.status")}>
        {overview}
        <Row
          icon={
            <Tile>
              <MessageCircle />
            </Tile>
          }
          title={t("settings.server.background")}
          detail={
            <span className="flex items-center gap-1.5">
              <Dot tone={status.data.background.running ? "ok" : "bad"} />
              {status.data.background.running
                ? t("settings.server.running")
                : t("settings.server.stopped")}
            </span>
          }
        />
        {status.data.apps ? (
          <Row
            title={t("settings.server.apps")}
            subtitle={t("settings.server.appsCount", status.data.apps)}
          />
        ) : null}
        <Row
          icon={
            <Tile>
              <Database />
            </Tile>
          }
          title={t("settings.server.storage")}
          detail={
            status.data.storage === "ok"
              ? t("settings.server.storageOk")
              : status.data.storage === "degraded"
                ? t("settings.server.storageDegraded")
                : t("settings.server.unknown")
          }
        />
      </ListGroup>
      {!status.data.background.running ? (
        <p role="status" className="-mt-6 px-1 text-footnote text-pretty text-ink-2">
          {t("settings.server.backgroundStopped", { name: mainName })}
        </p>
      ) : null}
      {capabilities.isSuccess && !capabilities.data.plugin ? (
        <p role="status" className="-mt-6 px-1 text-footnote text-pretty text-ink-2">
          {t("settings.server.pluginStopped", { name: mainName })}
        </p>
      ) : null}

      <ListGroup>
        <PressureRow
          icon={<MemoryStick />}
          title={t("settings.server.memory")}
          room={room("memory", status.data.memory)}
        />
        <PressureRow
          icon={<HardDrive />}
          title={t("settings.server.disk")}
          room={room("disk", status.data.disk)}
        />
      </ListGroup>

      <ListGroup>
        <NoteRow title={t("settings.server.data")}>
          <p>{t("settings.server.dataLine")}</p>
          {status.data.dataFolder ? (
            <p className="mt-1 font-mono text-caption break-all text-ink-2 select-text">
              {status.data.dataFolder}
            </p>
          ) : null}
        </NoteRow>
      </ListGroup>

      {owner ? (
        <>
          <KeepAwake home={home} />
          <ServerHealth home={home} bots={bots} />
          {primary ? <HermesUpdatePanel /> : null}
        </>
      ) : null}
    </>
  );
}
