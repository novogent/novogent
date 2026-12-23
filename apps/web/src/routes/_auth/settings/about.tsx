import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { ComputerSettings } from "@/components/settings/computer";
import { StatusDot } from "@/components/settings/frame";
import { ButtonRow, LinkRow, ListGroup, NoteRow, Row } from "@/components/settings/list";
import { SettingsPage } from "@/components/settings/settings-page";
import { currentRelease, WhatsNewSheet } from "@/components/settings/whats-new";
import { saveFile } from "@/lib/save-file";
import { client, orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/settings/about")({
  component: AboutScreen,
});

function AboutScreen() {
  const { t } = useTranslation();
  const about = useQuery({ ...orpc.settings.about.queryOptions(), meta: { ownErrorState: true } });
  const server = useQuery({
    ...orpc.settings.server.queryOptions(),
    retry: 1,
    meta: { ownErrorState: true },
  });
  const connected = server.isSuccess;
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  const [preparing, setPreparing] = useState(false);
  const [notes, setNotes] = useState(false);
  const release = about.data ? currentRelease(about.data.novogentVersion) : [];

  const diagnostics = async () => {
    setPreparing(true);
    try {
      const { file } = await client.settings.diagnostics();
      saveFile(file, file.name);
    } catch {
      toast.error(t("settings.about.diagnosticsFailed"));
    } finally {
      setPreparing(false);
    }
  };

  return (
    <SettingsPage title={t("settings.about.title")} intro={t("app.tagline")}>
      <ListGroup>
        <Row
          title={t("settings.about.versionRow")}
          detail={<span className="tabular-nums">{about.data?.novogentVersion ?? "–"}</span>}
        />
        <Row
          title={t("settings.about.hermes")}
          detail={<span className="tabular-nums">{server.data?.hermesVersion ?? "–"}</span>}
        />
        <Row
          title={t("settings.about.connection")}
          detail={
            server.isPending ? (
              t("common.loading")
            ) : (
              <span className="flex items-center gap-2">
                <StatusDot tone={connected ? "bg-success" : "bg-danger"} />
                {connected ? t("settings.about.connected") : t("settings.about.notConnected")}
              </span>
            )
          }
        />
        {release.length > 0 ? (
          <ButtonRow
            id="about-whats-new"
            title={t("settings.whatsNew.row")}
            subtitle={t("settings.whatsNew.rowHint")}
            chevron
            onClick={() => setNotes(true)}
          />
        ) : null}
      </ListGroup>
      <WhatsNewSheet open={notes} onOpenChange={setNotes} releases={release} />

      <ComputerSettings />

      <ListGroup footer={owner ? t("settings.about.diagnosticsFooter") : undefined}>
        {owner ? <LinkRow to="/settings/changes" title={t("settings.rows.changes")} /> : null}
        {owner ? (
          <ButtonRow
            title={
              preparing ? t("settings.about.diagnosticsPreparing") : t("settings.about.diagnostics")
            }
            disabled={preparing || !connected}
            onClick={() => void diagnostics()}
          />
        ) : null}
      </ListGroup>

      <ListGroup>
        <NoteRow title={t("settings.about.chats")}>{t("settings.about.chatsLine")}</NoteRow>
        <NoteRow title={t("settings.about.license")}>{t("settings.about.licenseLine")}</NoteRow>
      </ListGroup>
    </SettingsPage>
  );
}
