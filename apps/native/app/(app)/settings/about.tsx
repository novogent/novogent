import { dayKey } from "@novogent/core";
import { currentRelease, useAbout, useAccessStatus, useDiagnostics } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { useState } from "react";

import { StatusDot } from "@/components/settings/frame";
import { SettingsPage } from "@/components/settings/settings-page";
import { useShareAnswer } from "@/components/settings/share-file";
import { WhatsNewSheet } from "@/components/settings/whats-new";
import { go } from "@/lib/go";

/** What runs here, what is new in it, and what an owner sends when something is wrong. */
export default function AboutScreen() {
  const { t } = useTranslation();
  const { novogent, hermes, checking, connected } = useAbout();
  const { owner } = useAccessStatus();
  const share = useShareAnswer();
  const { preparing, run } = useDiagnostics(() =>
    share(`novogent-diagnostics-${dayKey(Date.now())}.txt`, { path: "/settings/diagnostics" }),
  );
  const [notes, setNotes] = useState(false);
  const release = novogent ? currentRelease(novogent) : [];

  return (
    <SettingsPage title={t("settings.about.title")} intro={t("app.tagline")}>
      <ListGroup>
        <Row title={t("settings.about.versionRow")} detail={novogent ?? "–"} />
        <Row title={t("settings.about.hermes")} detail={hermes ?? "–"} />
        <Row
          title={t("settings.about.connection")}
          detail={
            checking
              ? t("common.loading")
              : t(connected ? "settings.about.connected" : "settings.about.notConnected")
          }
          trailing={checking ? undefined : <StatusDot tone={connected ? "success" : "danger"} />}
        />
        {release.length > 0 ? (
          <Row
            testID="about-whats-new"
            title={t("settings.whatsNew.row")}
            subtitle={t("settings.whatsNew.rowHint")}
            opens
            onPress={() => setNotes(true)}
          />
        ) : null}
      </ListGroup>
      <WhatsNewSheet open={notes} onOpenChange={setNotes} releases={release} />

      {owner ? (
        <ListGroup footer={t("settings.about.diagnosticsFooter")}>
          <Row
            testID="settings-changes"
            title={t("settings.rows.changes")}
            opens
            onPress={() => go("/settings/changes")}
          />
          <Row
            testID="diagnostics"
            title={t(
              preparing ? "settings.about.diagnosticsPreparing" : "settings.about.diagnostics",
            )}
            disabled={preparing || !connected}
            onPress={() => void run()}
          />
        </ListGroup>
      ) : null}

      <ListGroup>
        <Row title={t("settings.about.chats")} subtitle={t("settings.about.chatsLine")} />
        <Row title={t("settings.about.license")} subtitle={t("settings.about.licenseLine")} />
      </ListGroup>
    </SettingsPage>
  );
}
