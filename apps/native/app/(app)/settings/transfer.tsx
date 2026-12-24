import type { Bot } from "@novogent/api/schemas/bots";
import type { OrgMember } from "@novogent/api/schemas/organization";
import type { SettingsChoices } from "@novogent/api/schemas/transfer";
import {
  useAccessStatus,
  useApi,
  useBotExport,
  useBotMapping,
  useOwners,
  useOwnerSwitch,
  useSettingsFile,
  useWebhooksLeft,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Select } from "@novogent/ui-native/components/select";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import { Download, FileUp, Upload } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { useImportBot } from "@/components/bot-editor/use-import-bot";
import { BotFace } from "@/components/bot-face";
import { useBotOption } from "@/components/bot-options";
import { useBotNames } from "@/components/company/rule-change";
import { HomeChoice, useHomeChoice } from "@/components/roster/home-choice";
import { HermesOffline } from "@/components/settings/hermes-offline";
import { Block, NoteRow } from "@/components/settings/server-parts";
import { SettingsPage } from "@/components/settings/settings-page";
import { useShareAnswer } from "@/components/settings/share-file";
import { useShell } from "@/components/shell/shell-context";
import { go } from "@/lib/go";
import { removeTemporary } from "@/lib/temporary-files";
import { type LocalFile, useFileSources, useUploadClient } from "@/lib/upload";

/**
 * Move and hand over: the company's settings as a file another Novogent brings in, each Bot's own
 * file, and the installation's owners. Everyone exports; an owner imports and picks the owners.
 */
export default function TransferScreen() {
  const { t } = useTranslation();
  const { owner } = useAccessStatus();
  return (
    <SettingsPage title={t("transfer.title")} intro={t("transfer.intro")}>
      <SettingsFile owner={owner} />
      <BotFiles />
      <Owners owner={owner} />
      {owner ? <WebhooksLeft /> : null}
    </SettingsPage>
  );
}

function SettingsFile({ owner }: { owner: boolean }) {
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
    <ListGroup
      title={t("transfer.settings.title")}
      footer={t(owner ? "transfer.settings.explain" : "transfer.settings.ownerOnly")}
    >
      <Row
        testID="export-settings"
        leading={<Tile icon={Download} />}
        title={t(file.exporting ? "transfer.settings.exporting" : "transfer.settings.export")}
        disabled={file.exporting}
        onPress={file.export}
      />
      {owner ? (
        <Row
          testID="import-settings"
          leading={<Tile icon={Upload} />}
          title={t(file.importing ? "transfer.settings.importing" : "transfer.settings.import")}
          disabled={file.importing}
          onPress={() => void documents()}
        />
      ) : null}
      {owner && file.pending ? (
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
  const { orpc } = useApi();
  const botName = useBotNames();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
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

function Owners({ owner }: { owner: boolean }) {
  const { t } = useTranslation();
  const { failed, people, owners } = useOwners();
  return (
    <ListGroup title={t("transfer.owner.title")}>
      <NoteRow title={t(owner ? "transfer.owner.you" : "transfer.owner.member")}>
        {failed
          ? t("transfer.owner.unknown")
          : owner && people.length === 1
            ? t("transfer.owner.nobody")
            : null}
      </NoteRow>
      {(owner ? people : owners).map((person) => (
        <OwnerRow
          key={person.ref}
          person={person}
          canChange={owner}
          last={person.superadmin && owners.length === 1}
        />
      ))}
    </ListGroup>
  );
}

/** One person: an owner or not, and for an owner the switch that changes it. */
function OwnerRow({
  person,
  canChange,
  last,
}: {
  person: OrgMember;
  canChange: boolean;
  last: boolean;
}) {
  const { t } = useTranslation();
  const { checked, busy, set } = useOwnerSwitch(person);
  return (
    <Row
      title={person.name}
      subtitle={last ? t("transfer.owner.last") : (person.title ?? undefined)}
      detail={canChange ? undefined : t("company.organization.owner")}
      trailing={
        canChange ? (
          <Switch
            testID={`owner-${person.ref}`}
            checked={checked}
            onCheckedChange={set}
            label={t("transfer.owner.switch", { name: person.name })}
            disabled={last}
            busy={busy}
          />
        ) : undefined
      }
    />
  );
}

/** The routines a former owner can still start; each row opens its routine, where a new secret ends it. */
function WebhooksLeft() {
  const { t } = useTranslation();
  const botName = useBotNames();
  const { failed, retry, rows } = useWebhooksLeft();
  if (failed) return <LoadError message={t("transfer.webhooks.unknown")} onRetry={retry} />;
  if (rows.length === 0) return null;
  return (
    <ListGroup title={t("transfer.webhooks.title")} footer={t("transfer.webhooks.explain")}>
      {rows.map(({ botId, routineId, name }) => (
        <Row
          key={`${botId}/${routineId}`}
          testID={`webhook-left-${routineId}`}
          title={name}
          subtitle={botName(botId)}
          opens
          onPress={() => go(`/bots/${botId}/routines/${routineId}`)}
        />
      ))}
    </ListGroup>
  );
}
