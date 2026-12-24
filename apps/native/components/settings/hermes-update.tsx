import {
  type HermesEnding,
  type HermesProgress,
  useAheadWords,
  useHermesEndingWords,
  useHermesProgressWords,
  useHermesUpdatePanel,
  useRepair,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { RefreshCw } from "lucide-react-native";
import { View } from "react-native";

import { MaintenanceWarning, RepairProgress } from "./hermes-offline";
import { Block, Folded, NoteRow, Spinner } from "./server-parts";

/** Where a running update stands, with the choices it offers while it waits for the Bots' work. */
function UpdateProgress({
  progress,
  onChoose,
}: {
  progress: HermesProgress;
  onChoose: (choice: "stopWork" | "cancel") => void;
}) {
  const { t } = useTranslation();
  const { line, left } = useHermesProgressWords(progress);
  return (
    <>
      <View
        accessible
        accessibilityLabel={line}
        accessibilityState={{ busy: true }}
        accessibilityLiveRegion="polite"
        className="flex-row items-center gap-3"
      >
        <Spinner />
        <Text size="subhead" className="flex-1">
          {line}
        </Text>
      </View>
      {left ? (
        <Text size="footnote" tone="ink-2">
          {left}
        </Text>
      ) : null}
      {progress.canStopWork || progress.canCancel ? (
        <View className="flex-row flex-wrap gap-2">
          {progress.canStopWork ? (
            <Button testID="hermes-update-stop-work" onPress={() => onChoose("stopWork")}>
              {t("settings.hermesUpdate.stopWork")}
            </Button>
          ) : null}
          {progress.canCancel ? (
            <Button
              testID="hermes-update-cancel"
              variant="quiet"
              onPress={() => onChoose("cancel")}
            >
              {t("settings.hermesUpdate.cancel")}
            </Button>
          ) : null}
        </View>
      ) : null}
      {progress.lines.length > 0 ? (
        <Folded label={t("settings.hermesUpdate.steps")} text={progress.lines.join("\n")} />
      ) : null}
    </>
  );
}

/** How an update ended; a failure offers the repair of the connection in place. */
function UpdateEnding({ ending }: { ending: HermesEnding }) {
  const { t } = useTranslation();
  const repair = useRepair();
  const { fault, line, says } = useHermesEndingWords(ending);
  return (
    <>
      <Text
        testID={`hermes-update-${ending.kind}`}
        size="subhead"
        tone={fault ? "danger" : "ink"}
        accessibilityRole={fault ? "alert" : undefined}
        accessibilityLiveRegion="polite"
      >
        {line}
      </Text>
      {ending.kind === "done" && says ? (
        <Text size="footnote" tone="ink-2">
          {t("settings.hermesUpdate.note")}
        </Text>
      ) : null}
      {says ? <Folded label={t("settings.hermesUpdate.hermesSays")} text={says} /> : null}
      {fault ? (
        <>
          <RepairProgress repair={repair} />
          <View className="items-start">
            <Button
              testID="hermes-update-repair"
              variant="primary"
              busy={repair.running}
              onPress={() => void repair.start()}
            >
              {t(repair.running ? "settings.repair.running" : "settings.repair.start")}
            </Button>
          </View>
        </>
      ) : null}
    </>
  );
}

/** An installed Hermes newer than this Novogent was tested with, and the parts it affects. */
function AheadOfTested({
  version,
  found,
}: {
  version: string;
  found: Parameters<typeof useAheadWords>[0];
}) {
  const { t } = useTranslation();
  const words = useAheadWords(found);
  return <NoteRow title={t("settings.hermesUpdate.ahead", { version })}>{words}</NoteRow>;
}

/**
 * Settings, Server: whether a newer Hermes exists and, for the company's owner, its update from
 * here, which waits for the Bots' work or stops it on request, then restarts Novogent on it. A
 * version this Novogent was not tested with says so and is no ordinary update.
 */
export function HermesUpdatePanel() {
  const { t } = useTranslation();
  const { found, untested, offer, start, progress, ending, choose, line } = useHermesUpdatePanel();
  return (
    <ListGroup>
      <Row
        leading={<Tile icon={RefreshCw} />}
        title={t("settings.server.update")}
        subtitle={line}
      />
      {offer ? (
        <Block>
          {untested ? (
            <Text size="footnote" tone="ink-2">
              {t("settings.hermesUpdate.untestedHint")}
            </Text>
          ) : null}
          <View className="items-start">
            <Button
              testID="hermes-update-start"
              variant={untested ? "secondary" : "primary"}
              onPress={start}
            >
              {t(`settings.hermesUpdate.${untested ? "startUntested" : "start"}`)}
            </Button>
          </View>
        </Block>
      ) : null}
      {found?.untested && found.current ? (
        <AheadOfTested version={found.current} found={found.untested} />
      ) : null}
      {found?.risk?.length ? (
        <Block>
          <MaintenanceWarning risk={found.risk} />
        </Block>
      ) : null}
      {found?.available && found.way === "elsewhere" ? (
        <NoteRow title={t("settings.hermesUpdate.elsewhere")}>
          {found.hermesSays ? (
            <Folded label={t("settings.hermesUpdate.hermesSays")} text={found.hermesSays} />
          ) : null}
        </NoteRow>
      ) : null}
      {found?.available && found.way === "notInstalled" ? (
        <NoteRow title={t("settings.hermesUpdate.notInstalled")} />
      ) : null}
      {progress || ending ? (
        <Block testID="hermes-update">
          {progress ? (
            <UpdateProgress progress={progress} onChoose={choose} />
          ) : ending ? (
            <UpdateEnding ending={ending} />
          ) : null}
        </Block>
      ) : null}
    </ListGroup>
  );
}
