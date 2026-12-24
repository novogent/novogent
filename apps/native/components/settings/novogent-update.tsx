import type { NovogentUpdates } from "@novogent/api/schemas/updates";
import {
  type UpdateActions,
  useNovogentUpdate,
  useWaitingWords,
  type WaitingUpdate as Waiting,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { PackageCheck } from "lucide-react-native";
import { View } from "react-native";

import { Block, NoteRow, Spinner } from "./server-parts";

/** Before the server says how its updates stand: loading, or that it could not be read. */
export function UpdateUnread({ state }: Pick<ReturnType<typeof useNovogentUpdate>, "state">) {
  const { t } = useTranslation();
  return state.isPending && !state.isPaused ? (
    <ListSkeleton rows={2} />
  ) : (
    <LoadError message={t("settings.updates.loadFailed")} onRetry={() => void state.refetch()} />
  );
}

/** What the waiting release changes and when it installs. */
export function WaitingWords({ waiting, way }: { waiting: Waiting; way: NovogentUpdates["way"] }) {
  const { t } = useTranslation();
  const { title, urgency, notes, when } = useWaitingWords(waiting, way);
  return (
    <>
      <View>
        <Text strong>{title}</Text>
        <Text size="footnote" tone="ink-2">
          {urgency}
        </Text>
      </View>
      {when ? <Text size="subhead">{when}</Text> : null}
      <View className="gap-0.5">
        <Text size="footnote" tone="ink-2" strong>
          {t("settings.updates.notes")}
        </Text>
        <Text size="subhead">{notes}</Text>
      </View>
    </>
  );
}

/** Where a running update is; the server is away for a part of it, and this stays until it is back. */
export function RunningUpdate({ running }: { running: NonNullable<NovogentUpdates["running"]> }) {
  const { t } = useTranslation();
  return (
    <View
      testID="novogent-update-running"
      accessible
      accessibilityLiveRegion="polite"
      accessibilityState={{ busy: true }}
      accessibilityLabel={t(`settings.updates.running.${running.stage}`, {
        version: running.version,
      })}
      className="flex-row items-center gap-3"
    >
      <Spinner />
      <Text size="subhead" className="flex-1">
        {t(`settings.updates.running.${running.stage}`, { version: running.version })}
      </Text>
    </View>
  );
}

/** The release that waits: what it changes, when it installs and what the owner may do with it. */
function WaitingUpdate({
  waiting,
  way,
  actions,
}: {
  waiting: Waiting;
  way: NovogentUpdates["way"];
  actions: UpdateActions;
}) {
  const { t } = useTranslation();
  const busy = actions.install.isPending || actions.postpone.isPending;
  return (
    <Block testID="novogent-update-waiting">
      <WaitingWords waiting={waiting} way={way} />
      {waiting.canInstall ? (
        <>
          <View className="flex-row flex-wrap gap-2">
            <Button
              testID="novogent-update-install"
              variant="primary"
              busy={actions.install.isPending}
              disabled={busy}
              onPress={() => actions.install.mutate({})}
            >
              {t("settings.updates.install")}
            </Button>
            {waiting.postponeTo !== null ? (
              <Button
                testID="novogent-update-postpone"
                variant="quiet"
                disabled={busy}
                onPress={() => actions.postpone.mutate({})}
              >
                {t("settings.updates.postpone")}
              </Button>
            ) : null}
          </View>
          <Text size="footnote" tone="ink-2">
            {t("settings.updates.installHint")}
          </Text>
        </>
      ) : null}
    </Block>
  );
}

const Said = ({ children }: { children: string }) => (
  <Block>
    <Text size="footnote" tone="ink-2">
      {children}
    </Text>
  </Block>
);

/**
 * Settings, Server: which Novogent runs, whether a newer one waits and when it installs. The owner
 * puts it off, installs it now or keeps security updates from installing themselves.
 */
export function NovogentUpdatePanel() {
  const { t } = useTranslation();
  const { state, actions, checks, automatic, status, last } = useNovogentUpdate();
  const found = state.data;
  if (!found) return <UpdateUnread state={state} />;
  const { waiting, running, way, setUp } = found;
  return (
    <View testID="novogent-update">
      <ListGroup title={t("settings.updates.title")}>
        <Row
          leading={<Tile icon={PackageCheck} />}
          title={t("settings.updates.waitingTitle", { version: found.version })}
          subtitle={status}
          trailing={
            checks && !running ? (
              <Button
                testID="novogent-update-check"
                size="sm"
                disabled={actions.check.isPending}
                onPress={() => actions.check.mutate({})}
              >
                {t("settings.updates.check")}
              </Button>
            ) : undefined
          }
        />
        {setUp ? null : <Said>{t("settings.updates.notSetUp")}</Said>}
        {running ? (
          <Block>
            <RunningUpdate running={running} />
          </Block>
        ) : waiting ? (
          <WaitingUpdate waiting={waiting} way={way} actions={actions} />
        ) : setUp && way !== "here" ? (
          <Said>{t(`settings.updates.way.${way}`)}</Said>
        ) : null}
        {last ? <Said>{last}</Said> : null}
        {found.quiet ? (
          <NoteRow title={t("settings.updates.tell.quietTitle")}>
            {t(`settings.updates.quiet.${found.quiet}`)}
          </NoteRow>
        ) : null}
        {setUp && way === "here" ? (
          <Row
            title={t("settings.updates.automatic")}
            subtitle={t("settings.updates.automaticHint")}
            trailing={
              <Switch
                testID="novogent-update-automatic"
                label={t("settings.updates.automatic")}
                checked={automatic}
                busy={actions.setAutomatic.isPending}
                onCheckedChange={(on) => actions.setAutomatic.mutate({ on })}
              />
            }
          />
        ) : null}
      </ListGroup>
    </View>
  );
}
