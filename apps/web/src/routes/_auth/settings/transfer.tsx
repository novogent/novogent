import type { Bot } from "@novogent/api/schemas/bots";
import type { SettingsChoices, SettingsMapping } from "@novogent/api/schemas/transfer";
import {
  useAccessStatus,
  useBotExport,
  useBotList,
  useBotMapping,
  useSettingsFile,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { Select } from "@novogent/ui/components/select";
import { createFileRoute } from "@tanstack/react-router";
import { Download, FileUp, Upload } from "lucide-react";
import { useRef, useState } from "react";

import { BotFace } from "@/components/bot-face";
import { useImportBot } from "@/components/bot-editor/use-import-bot";
import { useBotOption } from "@/components/bot-options";
import { HomeChoice, useHomeChoice } from "@/components/roster/home-choice";
import { HermesOffline } from "@/components/settings/hermes-offline";
import { ButtonRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { AccessUnread } from "@/components/settings/owner-only";
import { SettingsPage } from "@/components/settings/settings-page";
import { useShell } from "@/components/shell/shell-context";
import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { saveFile } from "@/lib/save-file";
import { useBotNames } from "@/lib/use-bot-names";
import { client } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/settings/transfer")({
  component: TransferScreen,
});

/**
 * Moving the workspace: its settings as a file another Novogent brings in, and each Bot's own file.
 * Only an owner takes them out or brings them in.
 */
function TransferScreen() {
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
        <Notice>{t("transfer.settings.ownerOnly")}</Notice>
      )}
    </SettingsPage>
  );
}

function SettingsFile() {
  const { t } = useTranslation();
  const picker = useRef<HTMLInputElement>(null);
  const settings = useSettingsFile({
    client,
    give: async () => {
      const { file } = await client.transfer.exportSettings();
      saveFile(file, file.name);
    },
  });

  return (
    <ListGroup title={t("transfer.settings.title")} footer={t("transfer.settings.explain")}>
      <ButtonRow
        id="export-settings"
        icon={
          <Tile>
            <Download />
          </Tile>
        }
        title={
          settings.exporting ? t("transfer.settings.exporting") : t("transfer.settings.export")
        }
        disabled={settings.exporting}
        onClick={settings.export}
      />
      <ButtonRow
        id="import-settings"
        icon={
          <Tile>
            <Upload />
          </Tile>
        }
        title={
          settings.importing ? t("transfer.settings.importing") : t("transfer.settings.import")
        }
        disabled={settings.importing}
        onClick={() => picker.current?.click()}
      />
      {settings.pending ? (
        <BotMapping
          choices={settings.pending}
          busy={settings.importing}
          cancel={settings.drop}
          apply={settings.match}
        />
      ) : null}
      {settings.result ? (
        <li id="settings-imported" role="status" className="px-4 py-3 not-first:separator-t">
          <p className="text-subhead text-pretty">{settings.result}</p>
        </li>
      ) : null}
      <input
        ref={picker}
        type="file"
        name="settings-file"
        accept=".json,application/json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) settings.take(file);
        }}
      />
    </ListGroup>
  );
}

function BotMapping({
  choices,
  busy,
  cancel,
  apply,
}: {
  choices: SettingsChoices;
  busy: boolean;
  cancel: () => void;
  apply: (mapping: SettingsMapping) => void;
}) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const match = useBotMapping(choices, roster);
  const botOption = useBotOption();
  return (
    <li id="settings-mapping" className="space-y-3 px-4 py-3 not-first:separator-t">
      <p role="status" className="text-subhead text-pretty">
        {t("transfer.settings.match")}
      </p>
      {choices.sources.map(({ id, label }) => {
        const name = `mapping-${id}`;
        return (
          <div key={id} className="space-y-1.5">
            <label htmlFor={name} className="block text-footnote font-medium break-all text-ink-2">
              {label ? `${label} · ${id}` : id}
            </label>
            <Select
              id={name}
              name={name}
              value={match.targetOf(id) ?? ""}
              options={[
                { value: "", label: t("transfer.settings.choose") },
                ...match.bots.map((bot) => ({
                  ...botOption(bot),
                  detail: bot.profileName,
                  disabled: match.taken(id, bot.id),
                })),
              ]}
              disabled={busy || roster.status !== "ready"}
              onValueChange={(value) => match.pick(id, value)}
            />
          </div>
        );
      })}
      {roster.status === "loading" ? (
        <ListSkeleton rows={1} />
      ) : roster.status !== "ready" ? (
        <LoadError message={t("transfer.settings.unreachable")} onRetry={roster.retry} />
      ) : !match.enough ? (
        <p className="text-footnote text-pretty text-ink-2">{t("transfer.settings.notEnough")}</p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button disabled={busy} onClick={cancel}>
          {t("accounts.cancel")}
        </Button>
        <Button
          id="apply-settings"
          variant="primary"
          busy={busy}
          disabled={!match.ready}
          onClick={() => apply(match.mapping)}
        >
          {t("transfer.settings.import")}
        </Button>
      </div>
    </li>
  );
}

function BotFiles() {
  const { t } = useTranslation();
  const botName = useBotNames();
  const bots = useBotList();
  const [home, setHome] = useState("primary");
  const choice = useHomeChoice(home);
  const importer = useImportBot(choice);

  if (bots.isPending) return <ListSkeleton label={t("common.loading")} rows={2} />;
  if (bots.isError) return <HermesOffline onRetry={() => void bots.refetch()} />;
  return (
    <>
      <ListGroup title={t("transfer.bots.title")} footer={t("transfer.bots.explain")}>
        {bots.data.map((bot) => (
          <BotFileRow key={bot.id} bot={bot} name={botName(bot.id)} />
        ))}
        {choice.visible ? (
          <li className="px-4 py-3 not-first:separator-t">
            <HomeChoice
              id="import-home"
              label={t("botEditor.importTo")}
              choice={choice}
              onChange={setHome}
              disabled={importer.busy}
            />
          </li>
        ) : null}
        <ButtonRow
          id="import-bot"
          icon={
            <Tile>
              <FileUp />
            </Tile>
          }
          title={t("transfer.bots.import")}
          disabled={importer.busy || !choice.available}
          onClick={importer.pick}
        />
      </ListGroup>
      {importer.input}
    </>
  );
}

function BotFileRow({ bot, name }: { bot: Bot; name: string }) {
  const { t } = useTranslation();
  const hue = hueForBot(bot);
  const exporting = useBotExport(name, async () => {
    const { file } = await client.botAdmin.export({ botId: bot.id });
    saveFile(file, file.name);
  });
  return (
    <Row
      id={`bot-file-${bot.id}`}
      icon={
        <span>
          <BotFace botId={bot.id} hue={hue} size={28} />
        </span>
      }
      title={name}
      trailing={
        <Button
          size="sm"
          data-action="export-bot"
          busy={exporting.isPending}
          onClick={() => exporting.mutate()}
        >
          {t("transfer.bots.export")}
          <span className="sr-only"> {name}</span>
        </Button>
      }
    />
  );
}
