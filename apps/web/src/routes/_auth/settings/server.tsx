import type { Pressure, ServerStatus } from "@novogent/api/schemas/settings";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Activity, Blocks, Database, HardDrive, MemoryStick, MessageCircle } from "lucide-react";

import { useFormat } from "@/components/settings/format";
import { HermesMachines } from "@/components/settings/hermes-machines";
import { HermesOffline, useHermesReach } from "@/components/settings/hermes-offline";
import { HermesUpdatePanel } from "@/components/settings/hermes-update";
import { KeepAwake } from "@/components/settings/keep-awake";
import { ServerHealth } from "@/components/settings/server-health";
import { ListGroup, NoteRow, Row, Tile } from "@/components/settings/list";
import { SettingsPage } from "@/components/settings/settings-page";
import { ListSkeleton } from "@/components/states";
import { useMainBot } from "@/lib/use-main-bot";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/settings/server")({
  component: ServerScreen,
});

function Dot({ tone }: { tone: "ok" | "warn" | "bad" }) {
  const color = tone === "ok" ? "bg-success" : tone === "warn" ? "bg-warning" : "bg-danger";
  return <span aria-hidden className={`inline-block size-2 shrink-0 rounded-full ${color}`} />;
}

const toneOf = (pressure: Pressure) =>
  pressure === "critical" ? "bad" : pressure === "elevated" ? "warn" : "ok";

/** Memory or disk: what is free, with a note when Hermes reports pressure. */
function PressureRow({
  icon,
  title,
  usage,
  note,
}: {
  icon: ReactNode;
  title: string;
  usage: ServerStatus["memory"];
  note: string | null;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  return (
    <Row
      icon={<Tile>{icon}</Tile>}
      title={title}
      wrap
      subtitle={
        <>
          <span className="flex items-center gap-1.5">
            <Dot tone={toneOf(usage.pressure)} />
            {usage.freeMb !== null && usage.totalMb !== null
              ? t("settings.server.free", {
                  free: format.megabytes(usage.freeMb),
                  total: format.megabytes(usage.totalMb),
                })
              : t("settings.server.unknown")}
          </span>
          {note ? <span className="block">{note}</span> : null}
        </>
      }
    />
  );
}

function ServerScreen() {
  const { t } = useTranslation();
  const status = useQuery({
    ...orpc.settings.server.queryOptions(),
    retry: 1,
    meta: { ownErrorState: true },
  });
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const capabilities = useQuery({
    ...orpc.capabilities.read.queryOptions({ input: { home: "primary" } }),
    retry: 1,
    meta: { ownErrorState: true },
  });
  const mainName = useMainBot()?.name ?? t("settings.mainBot.fallback");
  // Hermes can answer its status while the server can't attach to it; the owner sees the repair then.
  const reach = useHermesReach();

  const pressureNote = (kind: "memory" | "disk", pressure: Pressure) =>
    pressure === "critical"
      ? t(`settings.server.${kind}Critical`)
      : pressure === "elevated"
        ? t(`settings.server.${kind}Elevated`)
        : null;

  return (
    <SettingsPage title={t("settings.server.title")} intro={t("settings.server.intro")}>
      {status.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={4} />
      ) : status.isError || reach.data?.reachable === false ? (
        <HermesOffline
          onRetry={() => {
            void status.refetch();
            void reach.refetch();
          }}
        />
      ) : (
        <>
          <ListGroup title={t("settings.server.status")}>
            <Row
              icon={
                <Tile>
                  <Activity />
                </Tile>
              }
              title={t("settings.server.hermes")}
              subtitle={
                <span className="flex items-center gap-1.5">
                  <Dot tone={status.data.healthy ? "ok" : "warn"} />
                  {status.data.healthy
                    ? t("settings.server.healthy")
                    : t("settings.server.degraded")}
                </span>
              }
              detail={<span className="tabular-nums">{status.data.hermesVersion}</span>}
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
                detail={t("settings.server.appsCount", status.data.apps)}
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
            <p role="status" className="-mt-6 px-4 text-footnote text-pretty text-ink-2">
              {t("settings.server.backgroundStopped", { name: mainName })}
            </p>
          ) : null}
          {capabilities.data && !capabilities.data.plugin ? (
            <p role="status" className="-mt-6 px-4 text-footnote text-pretty text-ink-2">
              {t("settings.server.pluginStopped", { name: mainName })}
            </p>
          ) : null}

          <ListGroup>
            <PressureRow
              icon={<MemoryStick />}
              title={t("settings.server.memory")}
              usage={status.data.memory}
              note={pressureNote("memory", status.data.memory.pressure)}
            />
            <PressureRow
              icon={<HardDrive />}
              title={t("settings.server.disk")}
              usage={status.data.disk}
              note={pressureNote("disk", status.data.disk.pressure)}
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

          {access.data?.superadmin ? (
            <>
              <KeepAwake />
              <ServerHealth />
              <HermesUpdatePanel />
            </>
          ) : null}
        </>
      )}
      {access.data?.superadmin ? <HermesMachines /> : null}
    </SettingsPage>
  );
}
