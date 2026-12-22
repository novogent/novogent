import type { Bot } from "@novogent/api/schemas/bots";
import { botButtonName, profileNameFor } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Copy, Download, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { ArrivalSheet, type Arrival } from "@/components/bot-editor/arrival-review";
import { ShareTemplateSheet } from "@/components/bot-editor/share-template";
import { Sheet } from "@/components/bot-page/sheet";
import { Section } from "@/components/page";
import { HomeChoice, homeOf, useHomeChoice, usePlacement } from "@/components/roster/home-choice";
import { ButtonRow, ListGroup, Tile } from "@/components/settings/list";
import { useShell } from "@/components/shell/shell-context";
import { LoadError } from "@/components/states";
import { saveFile } from "@/lib/save-file";
import { client } from "@/utils/orpc";

/**
 * What a person does with the Bot as a whole, at the foot of its page: a file of the Bot to keep
 * (its keys and sign-ins stay here), the Bot as a template to share, a copy under a new name and,
 * for Bots outside the default profile of each computer, Delete, which cannot be undone.
 */
export function ManageSection({ bot, takenNames }: { bot: Bot; takenNames: readonly string[] }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { roster } = useShell();
  const source = roster.rows.find((row) => row.id === bot.id)?.bot;
  const pending = usePlacement();
  const [copyHome, setCopyHome] = useState<string | null>(null);
  const choice = useHomeChoice(copyHome ?? (source ? homeOf(source) : "primary"));
  const sourceOption = source && choice.options.get(homeOf(source));
  const sourceReady = sourceOption && !sourceOption.disabled;
  const canDelete = !bot.isDefault && bot.profileName !== "default";
  const [exporting, setExporting] = useState(false);
  const [copying, setCopying] = useState(false);
  const [arrival, setArrival] = useState<Arrival | null>(null);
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

  /** Another computer wrote this Bot, so its text is read here before a copy of it runs here. */
  const reviewed = source && homeOf(source) !== "primary" && homeOf(source) !== choice.home;
  const review = async () => {
    if (!sourceReady || !choice.available || copying) return;
    setCopying(true);
    try {
      setArrival(await client.botAdmin.reviewCopy({ botId: bot.id }));
    } catch {
      toast.error(t("botEditor.duplicateFailed", { name: bot.name }));
    } finally {
      setCopying(false);
    }
  };

  const duplicate = async (digest?: string) => {
    if (!sourceReady || !choice.available || copying) return;
    setArrival(null);
    setCopying(true);
    try {
      let copyName = t("botEditor.copyName", { name: bot.name });
      for (let n = 2; takenNames.includes(copyName); n += 1) {
        copyName = t("botEditor.copyNameN", { name: bot.name, n });
      }
      const profileName = profileNameFor(copyName, choice.takenProfiles);
      const placement = pending.take(JSON.stringify([choice.home, bot.id]), {
        profileName,
        name: copyName,
        hue: hueForBot({ id: profileName }),
      });
      const saved = await client.botAdmin.duplicate({
        home: choice.home,
        botId: bot.id,
        ...placement,
        ...(digest ? { reviewed: digest } : {}),
      });
      pending.clear();
      toast.success(t("botEditor.duplicated", { name: saved.bot.name }), {
        description: t("botEditor.duplicatedNote"),
      });
      await queryClient.invalidateQueries();
      void navigate({ to: "/bots/$botId", params: { botId: saved.bot.id } });
    } catch (error) {
      pending.failed(error);
      toast.error(t("botEditor.duplicateFailed", { name: bot.name }));
    } finally {
      setCopying(false);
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
        {roster.status === "ready" && !sourceReady ? (
          <li className="px-4 py-3 not-first:separator-t">
            <LoadError
              message={sourceOption?.detail ?? t("botPage.loadError")}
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
              disabled={copying}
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
          trailing={copying ? <Spinner className="size-4 text-ink-2" /> : undefined}
          disabled={copying || !sourceReady || !choice.available}
          onClick={() => void (reviewed ? review() : duplicate())}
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
        arrival={arrival}
        onClose={() => setArrival(null)}
        onAccept={(digest) => void duplicate(digest)}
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

/** Asks once before a Bot is deleted, naming what goes with it; it cannot be undone. */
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
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState(false);
  const name = botButtonName(bot.name);

  const remove = async () => {
    setDeleting(true);
    try {
      await client.botAdmin.delete({ botId: bot.id });
      toast(t("botEditor.deleted", { name: bot.name }));
      onOpenChange(false);
      void queryClient.invalidateQueries();
      void navigate({ to: "/", replace: true });
    } catch {
      toast.error(t("botEditor.deleteFailed", { name: bot.name }));
      setDeleting(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => !deleting && onOpenChange(next)}
      title={t("botEditor.deleteTitle", { name: bot.name })}
    >
      <div className="flex flex-col items-center text-center">
        <BotFace botId={bot.id} hue={bot.hue} size={64} state={deleting ? "working" : "idle"} />
        <p className="mt-4 text-subhead text-ink-2 text-pretty">{t("botEditor.deleteBody")}</p>
        <div className="mt-6 grid w-full gap-2">
          <Button
            variant="danger"
            size="lg"
            name="confirm-delete"
            onClick={() => void remove()}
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
