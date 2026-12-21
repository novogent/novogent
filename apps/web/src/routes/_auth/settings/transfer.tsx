import type { Bot } from "@novogent/api/schemas/bots";
import type { OrgMember } from "@novogent/api/schemas/organization";
import type { SettingsImport } from "@novogent/api/schemas/transfer";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Download, FileUp, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { useImportBot } from "@/components/bot-editor/use-import-bot";
import { HomeChoice, useHomeChoice } from "@/components/roster/home-choice";
import { HermesOffline } from "@/components/settings/hermes-offline";
import { ButtonRow, ListGroup, NoteRow, Row, Tile } from "@/components/settings/list";
import { SettingsPage } from "@/components/settings/settings-page";
import { ListSkeleton } from "@/components/states";
import { saveFile } from "@/lib/save-file";
import { client, orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/settings/transfer")({
  component: TransferScreen,
});

/**
 * Move and hand over: the company's settings as a file another Novogent brings in, each Bot's own
 * file, and the installation's owners. Everyone exports; an owner imports and picks the owners.
 */
function TransferScreen() {
  const { t } = useTranslation();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;

  return (
    <SettingsPage title={t("transfer.title")} intro={t("transfer.intro")}>
      <SettingsFile owner={owner} />
      <BotFiles />
      <Owner owner={owner} />
    </SettingsPage>
  );
}

/** The words for what an import brought in, joined in the page's language. */
function useImported() {
  const { t, i18n } = useTranslation();
  return (result: SettingsImport) => {
    const parts = [
      ...(result.policy ? [t("transfer.settings.summary.policy")] : []),
      ...(result.goals ? [t("transfer.settings.summary.goals", { count: result.goals })] : []),
      ...(result.projects
        ? [t("transfer.settings.summary.projects", { count: result.projects })]
        : []),
      ...(result.bots ? [t("transfer.settings.summary.bots", { count: result.bots })] : []),
      ...(result.budgets
        ? [t("transfer.settings.summary.budgets", { count: result.budgets })]
        : []),
    ];
    return parts.length === 0
      ? t("transfer.settings.nothing")
      : t("transfer.settings.broughtIn", {
          list: new Intl.ListFormat(i18n.language, { type: "conjunction" }).format(parts),
        });
  };
}

function SettingsFile({ owner }: { owner: boolean }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const picker = useRef<HTMLInputElement>(null);
  const imported = useImported();
  const [result, setResult] = useState<SettingsImport | null>(null);
  const exporting = useMutation({
    mutationFn: () => client.transfer.exportSettings(),
    onSuccess: ({ file }) => saveFile(file, file.name),
    onError: () => toast.error(t("transfer.settings.exportFailed")),
  });
  const importing = useMutation({
    mutationFn: (file: File) => client.transfer.importSettings({ file }),
    onMutate: () => setResult(null),
    onSuccess: (next) => {
      setResult(next);
      toast(t("transfer.settings.done"));
      void queryClient.invalidateQueries();
    },
    onError: (error) => {
      const code = error instanceof ORPCError ? error.code : null;
      toast.error(
        code === "NOT_SETTINGS"
          ? t("transfer.settings.notSettings")
          : code === "TOO_LONG"
            ? t("transfer.settings.tooLong")
            : code === "HERMES_UNREACHABLE"
              ? t("transfer.settings.unreachable")
              : t("transfer.settings.importFailed"),
      );
    },
  });

  return (
    <ListGroup
      title={t("transfer.settings.title")}
      footer={owner ? t("transfer.settings.explain") : t("transfer.settings.ownerOnly")}
    >
      <ButtonRow
        id="export-settings"
        icon={
          <Tile>
            <Download />
          </Tile>
        }
        title={
          exporting.isPending ? t("transfer.settings.exporting") : t("transfer.settings.export")
        }
        disabled={exporting.isPending}
        onClick={() => exporting.mutate()}
      />
      {owner ? (
        <ButtonRow
          id="import-settings"
          icon={
            <Tile>
              <Upload />
            </Tile>
          }
          title={
            importing.isPending ? t("transfer.settings.importing") : t("transfer.settings.import")
          }
          disabled={importing.isPending}
          onClick={() => picker.current?.click()}
        />
      ) : null}
      {result ? (
        <li id="settings-imported" role="status" className="px-4 py-3 not-first:separator-t">
          <p className="text-subhead text-pretty">{imported(result)}</p>
          {result.missingBots.length > 0 ? (
            <p data-missing className="mt-1 text-footnote text-pretty text-ink-2">
              {t("transfer.settings.missing", { bots: result.missingBots.join(", ") })}
            </p>
          ) : null}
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
          if (file) importing.mutate(file);
        }}
      />
    </ListGroup>
  );
}

function BotFiles() {
  const { t } = useTranslation();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const [home, setHome] = useState("primary");
  const choice = useHomeChoice(home);
  const importer = useImportBot(choice);

  if (bots.isPending) return <ListSkeleton label={t("common.loading")} rows={2} />;
  if (bots.isError) return <HermesOffline onRetry={() => void bots.refetch()} />;
  return (
    <ListGroup title={t("transfer.bots.title")} footer={t("transfer.bots.explain")}>
      {bots.data.map((bot) => (
        <BotFileRow key={bot.id} bot={bot} />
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
      {importer.input}
    </ListGroup>
  );
}

function BotFileRow({ bot }: { bot: Bot }) {
  const { t } = useTranslation();
  const hue = hueForBot(bot);
  const exporting = useMutation({
    mutationFn: () => client.botAdmin.export({ botId: bot.id }),
    onSuccess: ({ file }) => saveFile(file, file.name),
    onError: () => toast.error(t("transfer.bots.exportFailed", { name: bot.name })),
  });
  return (
    <Row
      id={`bot-file-${bot.id}`}
      icon={
        <span>
          <BotFace botId={bot.id} hue={hue} size={28} />
        </span>
      }
      title={bot.name}
      trailing={
        <Button
          size="sm"
          data-action="export-bot"
          busy={exporting.isPending}
          onClick={() => exporting.mutate()}
        >
          {t("transfer.bots.export")}
          <span className="sr-only"> {bot.name}</span>
        </Button>
      }
    />
  );
}

function Owner({ owner }: { owner: boolean }) {
  const { t } = useTranslation();
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    meta: { ownErrorState: true },
  });
  const people = chart.data?.members.filter((member) => member.kind === "person") ?? [];
  const owners = people.filter((person) => person.superadmin);

  return (
    <ListGroup title={t("transfer.owner.title")}>
      <NoteRow title={owner ? t("transfer.owner.you") : t("transfer.owner.member")}>
        {chart.isError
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
  const queryClient = useQueryClient();
  const set = useMutation({
    mutationFn: (next: boolean) => client.transfer.setOwner({ userId: person.ref, owner: next }),
    onSuccess: (_, next) => {
      toast(
        next
          ? t("transfer.owner.made", { name: person.name })
          : t("transfer.owner.removed", { name: person.name }),
      );
      // Whoever stepped down is a member from now on; every screen rereads what it may do.
      void queryClient.invalidateQueries();
    },
    onError: (error) =>
      toast.error(
        error instanceof ORPCError && error.code === "LAST_OWNER"
          ? t("transfer.owner.last")
          : t("transfer.owner.failed"),
      ),
  });
  return (
    <Row
      id={`owner-${person.ref}`}
      title={person.name}
      subtitle={last ? t("transfer.owner.last") : (person.title ?? undefined)}
      detail={canChange ? undefined : t("company.organization.owner")}
      trailing={
        canChange ? (
          <Switch
            checked={set.isPending ? set.variables : person.superadmin}
            onCheckedChange={(next) => set.mutate(next)}
            label={t("transfer.owner.switch", { name: person.name })}
            disabled={last}
            busy={set.isPending}
          />
        ) : undefined
      }
    />
  );
}
