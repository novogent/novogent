import type { Bot } from "@novogent/api/schemas/bots";
import type { SettingsChoices } from "@novogent/api/schemas/transfer";
import {
  useAccessStatus,
  useBotExport,
  useBotList,
  useBotMapping,
  useSettingsFile,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Select } from "@novogent/ui-native/components/select";
import { ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { Download, FileUp, Info, Upload } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { useImportBot } from "@/components/bot-editor/use-import-bot";
import { BotFace } from "@/components/bot-face";
import { useBotOption } from "@/components/bot-options";
import { useBotNames } from "@/components/company/rule-change";
import { HomeChoice, useHomeChoice } from "@/components/roster/home-choice";
import { HermesOffline } from "@/components/settings/hermes-offline";
import { AccessUnread } from "@/components/settings/owner-only";
import { Block } from "@/components/settings/server-parts";
import { SettingsPage } from "@/components/settings/settings-page";
import { useShareAnswer } from "@/components/settings/share-file";
import { useShell } from "@/components/shell/shell-context";
import { removeTemporary } from "@/lib/temporary-files";
import { type LocalFile, useFileSources, useUploadClient } from "@/lib/upload";

/**
 * Moving the workspace: its settings as a file another Novogent brings in, and each Bot's own file.
 * Only an owner takes them out or brings them in.
 */
export default function TransferScreen() {
  const { t } = useTranslation();
  const { owner, isPending, unread, retry } = useAccessStatus();
  return (
    <SettingsPage title={t("transfer.title")} intro={t("transfer.intro")}>
      {owner ? (
        <>
          <SettingsFile />
          <BotFiles />
        </>
      ) : isPending ? null : unread ? (
        <AccessUnread retry={retry} />
      ) : (
        <Notice icon={Info}>{t("transfer.settings.ownerOnly")}</Notice>
      )}
    </SettingsPage>
  );
}

function SettingsFile() {
  const { t } = useTranslation();
  const share = useShareAnswer();
  const file = useSettingsFile<LocalFile>({
    client: useUploadClient(),
    give: () => share("novogent-settings.json", { path: "/transfer/exportSettings" }),
    done: ({ uri }) => removeTemporary(uri),
  });
  const { documents } = useFileSources(([picked, ...rest]) => {
    for (const each of rest) removeTemporary(each.uri);
    if (picked) file.take(picked);
  });
  return (
    <ListGroup title={t("transfer.settings.title")} footer={t("transfer.settings.explain")}>
      <Row
        testID="export-settings"
        leading={<Tile icon={Download} />}
        title={t(file.exporting ? "transfer.settings.exporting" : "transfer.settings.export")}
        disabled={file.exporting}
        onPress={file.export}
      />
      <Row
        testID="import-settings"
        leading={<Tile icon={Upload} />}
        title={t(file.importing ? "transfer.settings.importing" : "transfer.settings.import")}
        disabled={file.importing}
        onPress={() => void documents()}
      />
      {file.pending ? (
        <BotMapping
          choices={file.pending}
          busy={file.importing}
          onCancel={file.drop}
          onApply={file.match}
        />
      ) : null}
      {file.result ? (
        <Block testID="settings-imported">
          <Text size="subhead" accessibilityLiveRegion="polite">
            {file.result}
          </Text>
        </Block>
      ) : null}
    </ListGroup>
  );
}

function BotMapping({
  choices,
  busy,
  onCancel,
  onApply,
}: {
  choices: SettingsChoices;
  busy: boolean;
  onCancel: () => void;
  onApply: (mapping: { source: string; target: string }[]) => void;
}) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const match = useBotMapping(choices, roster);
  const option = useBotOption();
  return (
    <Block testID="settings-mapping">
      <Text size="subhead" accessibilityLiveRegion="polite">
        {t("transfer.settings.match")}
      </Text>
      {choices.sources.map(({ id, label }) => (
        <Select
          key={id}
          testID={`mapping-${id}`}
          label={label ? `${label} · ${id}` : id}
          value={match.targetOf(id)}
          placeholder={t("transfer.settings.choose")}
          options={match.bots.map((bot) => ({
            ...option(bot),
            detail: bot.profileName,
            disabled: match.taken(id, bot.id),
          }))}
          disabled={busy || roster.status !== "ready"}
          onChange={(value) => match.pick(id, value)}
        />
      ))}
      {roster.status === "loading" ? (
        <ListSkeleton rows={1} />
      ) : roster.status !== "ready" ? (
        <LoadError message={t("transfer.settings.unreachable")} onRetry={roster.retry} />
      ) : match.enough ? null : (
        <Text size="footnote" tone="ink-2">
          {t("transfer.settings.notEnough")}
        </Text>
      )}
      <View className="flex-row flex-wrap justify-end gap-2">
        <Button disabled={busy} onPress={onCancel}>
          {t("accounts.cancel")}
        </Button>
        <Button
          testID="apply-settings"
          variant="primary"
          busy={busy}
          disabled={!match.ready}
          onPress={() => onApply(match.mapping)}
        >
          {t("transfer.settings.import")}
        </Button>
      </View>
    </Block>
  );
}

function BotFiles() {
  const { t } = useTranslation();
  const botName = useBotNames();
  const bots = useBotList();
  const [home, setHome] = useState("primary");
  const choice = useHomeChoice(home);
  const importer = useImportBot(choice);

  if (bots.isPending) return <ListSkeleton rows={2} />;
  if (bots.isError) return <HermesOffline onRetry={() => void bots.refetch()} />;
  return (
    <>
      <ListGroup title={t("transfer.bots.title")} footer={t("transfer.bots.explain")}>
        {bots.data.map((bot) => (
          <BotFileRow key={bot.id} bot={bot} name={botName(bot.id)} />
        ))}
        {choice.visible ? (
          <Block>
            <HomeChoice
              id="import-home"
              label={t("botEditor.importTo")}
              choice={choice}
              onChange={setHome}
              disabled={importer.busy}
            />
          </Block>
        ) : null}
        <Row
          testID="import-bot"
          leading={<Tile icon={FileUp} />}
          title={t("transfer.bots.import")}
          disabled={importer.busy || !choice.available}
          onPress={importer.pick}
        />
      </ListGroup>
      {importer.input}
    </>
  );
}

function BotFileRow({ bot, name }: { bot: Bot; name: string }) {
  const { t } = useTranslation();
  const share = useShareAnswer();
  const exporting = useBotExport(name, () =>
    share(`${bot.profileName}.tar.gz`, { path: "/botAdmin/export", input: { botId: bot.id } }),
  );
  return (
    <Row
      leading={<BotFace botId={bot.id} hue={hueForBot(bot)} size={28} still />}
      title={name}
      trailing={
        <Button
          testID={`export-bot-${bot.id}`}
          size="sm"
          accessibilityLabel={`${t("transfer.bots.export")} ${name}`}
          busy={exporting.isPending}
          onPress={() => exporting.mutate()}
        >
          {t("transfer.bots.export")}
        </Button>
      }
    />
  );
}
