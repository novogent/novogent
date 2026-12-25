import type { Bot } from "@novogent/api/schemas/bots";
import { botButtonName } from "@novogent/core";
import { homeOf, mayDeleteBot, useBotCopy, useDeleteBot } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { Field } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { Spinner } from "@novogent/ui/components/spinner";
import { useNavigate } from "@tanstack/react-router";
import { Copy, Download, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { ArrivalSheet } from "@/components/bot-editor/arrival-review";
import { ShareTemplateSheet } from "@/components/bot-editor/share-template";
import { useBotOptions } from "@/components/bot-options";
import { Sheet } from "@/components/bot-page/sheet";
import { Section } from "@/components/page";
import { HomeChoice, useHomeChoice } from "@/components/roster/home-choice";
import { ButtonRow, ListGroup, Tile } from "@/components/settings/list";
import { useShell } from "@/components/shell/shell-context";
import { LoadError } from "@/components/states";
import { saveFile } from "@/lib/save-file";
import { client } from "@/utils/orpc";

/**
 * What a person does with the Bot as a whole, at the foot of its page: a file of the Bot to keep
 * (its keys and sign-ins stay here), the Bot as a template to share, a copy under a new name and,
 * for Bots outside the default profile of each computer, Delete, which can be undone for 30 days.
 */
export function ManageSection({ bot, takenNames }: { bot: Bot; takenNames: readonly string[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { roster } = useShell();
  const source = roster.rows.find((row) => row.id === bot.id)?.bot;
  const [copyHome, setCopyHome] = useState<string | null>(null);
  const choice = useHomeChoice(copyHome ?? (source ? homeOf(source) : "primary"));
  const copy = useBotCopy({
    bot,
    source,
    takenNames,
    choice,
    copied: (name) =>
      toast.success(t("botEditor.duplicated", { name }), {
        description: t("botEditor.duplicatedNote"),
      }),
    open: (botId) => void navigate({ to: "/bots/$botId", params: { botId } }),
  });
  const canDelete = mayDeleteBot(bot);
  const [exporting, setExporting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const hue = hueForBot(bot);
  const name = botButtonName(bot.name);

  const download = async () => {
    setExporting(true);
    try {
      const { file } = await client.botAdmin.export({ botId: bot.id });
      saveFile(file, file.name);
      toast.success(t("botEditor.exported", { name: bot.name }), {
        description: t("botEditor.exportedNote"),
      });
    } catch {
      toast.error(t("botEditor.exportFailed", { name: bot.name }));
    } finally {
      setExporting(false);
    }
  };

  return (
    <Section title={t("botPage.manage.title")} id="manage">
      <ListGroup
        footer={
          canDelete
            ? undefined
            : t(bot.isDefault ? "botEditor.mainBotStays" : "botEditor.defaultBotStays")
        }
      >
        <ButtonRow
          id="bot-export"
          icon={
            <Tile>
              <Download strokeWidth={2} />
            </Tile>
          }
          title={name ? t("botEditor.export", { name }) : t("botEditor.exportBot")}
          trailing={exporting ? <Spinner className="size-4 text-ink-2" /> : undefined}
          disabled={exporting}
          onClick={() => void download()}
        />
        <ButtonRow
          id="bot-share-template"
          icon={
            <Tile>
              <Share2 strokeWidth={2} />
            </Tile>
          }
          title={t("botEditor.share.action")}
          onClick={() => setSharing(true)}
          chevron
        />
        {roster.status === "ready" && !copy.sourceReady ? (
          <li className="px-4 py-3 not-first:separator-t">
            <LoadError
              message={copy.sourceProblem ?? t("botPage.loadError")}
              onRetry={roster.retry}
            />
          </li>
        ) : choice.visible ? (
          <li className="px-4 py-3 not-first:separator-t">
            <HomeChoice
              id="duplicate-home"
              label={t("botEditor.copyTo")}
              choice={choice}
              onChange={setCopyHome}
              disabled={copy.busy}
            />
          </li>
        ) : null}
        <ButtonRow
          id="bot-duplicate"
          icon={
            <Tile>
              <Copy strokeWidth={2} />
            </Tile>
          }
          title={name ? t("botEditor.duplicate", { name }) : t("botEditor.duplicateBot")}
          trailing={copy.busy ? <Spinner className="size-4 text-ink-2" /> : undefined}
          disabled={!copy.ready}
          onClick={copy.start}
        />
      </ListGroup>
      {!canDelete ? null : (
        <ListGroup>
          <ButtonRow
            id="bot-delete"
            title={<span className="text-danger">{t("botEditor.delete")}</span>}
            onClick={() => setConfirming(true)}
          />
        </ListGroup>
      )}

      <ArrivalSheet
        name={bot.name}
        arrival={copy.arrival}
        onClose={copy.closeArrival}
        onAccept={copy.accept}
      />
      <ShareTemplateSheet
        open={sharing}
        onOpenChange={setSharing}
        bot={{ id: bot.id, name: bot.name, hue }}
      />
      {!canDelete ? null : (
        <DeleteDialog
          open={confirming}
          onOpenChange={setConfirming}
          bot={{ id: bot.id, name: bot.name, hue }}
        />
      )}
    </Section>
  );
}

/** Asks who takes over a Bot's work as it is deleted, and says how long it can be restored. */
function DeleteDialog({
  open,
  onOpenChange,
  bot,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bot: { id: string; name: string; hue: number };
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { deleting, remove } = useDeleteBot(bot, () => {
    onOpenChange(false);
    void navigate({ to: "/", replace: true });
  });
  const { roster } = useShell();
  const [successor, setSuccessor] = useState("");
  const others = useBotOptions(
    roster.rows.flatMap((row) => (row.bot && row.id !== bot.id ? [row.bot] : [])),
  );
  const name = botButtonName(bot.name);

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => !deleting && onOpenChange(next)}
      title={t("botEditor.deleteTitle", { name: bot.name })}
    >
      <div className="flex flex-col items-center text-center">
        <BotFace botId={bot.id} hue={bot.hue} size={64} state={deleting ? "working" : "idle"} />
        <p className="mt-4 text-subhead text-ink-2 text-pretty">{t("botEditor.deleteBody")}</p>
        <Field
          className="mt-6 w-full text-start"
          label={t("botEditor.successor")}
          hint={t(successor ? "botEditor.successorHint" : "botEditor.successorLeadHint")}
        >
          {({ id, describedBy }) => (
            <Select
              id={id}
              name="successor"
              value={successor}
              onValueChange={setSuccessor}
              options={[{ value: "", label: t("botEditor.successorLead") }, ...others]}
              disabled={deleting}
              aria-describedby={describedBy}
            />
          )}
        </Field>
        <div className="mt-6 grid w-full gap-2">
          <Button
            variant="danger"
            size="lg"
            name="confirm-delete"
            onClick={() => void remove(successor || undefined)}
            busy={deleting}
          >
            <span className="truncate">
              {deleting
                ? t("botEditor.deleting")
                : name
                  ? t("botEditor.deleteConfirm", { name })
                  : t("botEditor.deleteConfirmBot")}
            </span>
          </Button>
          <Button variant="quiet" size="lg" onClick={() => onOpenChange(false)} disabled={deleting}>
            {t("botEditor.cancel")}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
