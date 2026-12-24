import { currentRelease, useAbout, useAccessStatus, useDiagnostics } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { ComputerSettings } from "@/components/settings/computer";
import { StatusDot } from "@/components/settings/frame";
import { ButtonRow, LinkRow, ListGroup, NoteRow, Row } from "@/components/settings/list";
import { SettingsPage } from "@/components/settings/settings-page";
import { WhatsNewSheet } from "@/components/settings/whats-new";
import { saveFile } from "@/lib/save-file";
import { client } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/settings/about")({
  component: AboutScreen,
});

function AboutScreen() {
  const { t } = useTranslation();
  const { novogent, hermes, checking, connected } = useAbout();
  const { owner } = useAccessStatus();
  const { preparing, run } = useDiagnostics(async () => {
    const { file } = await client.settings.diagnostics();
    saveFile(file, file.name);
  });
  const [notes, setNotes] = useState(false);
  const release = novogent ? currentRelease(novogent) : [];

  return (
    <SettingsPage title={t("settings.about.title")} intro={t("app.tagline")}>
      <ListGroup>
        <Row
          title={t("settings.about.versionRow")}
          detail={<span className="tabular-nums">{novogent ?? "–"}</span>}
        />
        <Row
          title={t("settings.about.hermes")}
          detail={<span className="tabular-nums">{hermes ?? "–"}</span>}
        />
        <Row
          title={t("settings.about.connection")}
          detail={
            checking ? (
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
            onClick={() => void run()}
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
