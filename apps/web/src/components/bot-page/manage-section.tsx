import type { Bot } from "@novogent/api/schemas/bots";
import { botButtonName, profileNameFor } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Copy, Download, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { ShareTemplateSheet } from "@/components/bot-editor/share-template";
import { Sheet } from "@/components/bot-page/sheet";
import { Section } from "@/components/page";
import { ButtonRow, ListGroup, Tile } from "@/components/settings/list";
import { saveFile } from "@/lib/save-file";
import { client, orpc } from "@/utils/orpc";

/**
 * What a person does with the Bot as a whole, at the foot of its page: a file of the Bot to keep
 * (its keys and sign-ins stay here), the Bot as a template to share, a copy under a new name and,
 * for every Bot but the main one, Delete, which asks once because it cannot be undone.
 */
export function ManageSection({ bot, takenNames }: { bot: Bot; takenNames: readonly string[] }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const bots = useQuery(orpc.bots.list.queryOptions());
  const [exporting, setExporting] = useState(false);
  const [copying, setCopying] = useState(false);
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

  const duplicate = async () => {
    setCopying(true);
    try {
      let copyName = t("botEditor.copyName", { name: bot.name });
      for (let n = 2; takenNames.includes(copyName); n += 1) {
        copyName = t("botEditor.copyNameN", { name: bot.name, n });
      }
      const profileName = profileNameFor(
        copyName,
        (bots.data ?? []).map((other) => other.profileName),
      );
      const saved = await client.botAdmin.duplicate({
        botId: bot.id,
        profileName,
        name: copyName,
        hue: hueForBot({ id: profileName }),
      });
      toast.success(t("botEditor.duplicated", { name: saved.bot.name }), {
        description: t("botEditor.duplicatedNote"),
      });
      await queryClient.invalidateQueries();
      void navigate({ to: "/bots/$botId", params: { botId: saved.bot.id } });
    } catch {
      toast.error(t("botEditor.duplicateFailed", { name: bot.name }));
    } finally {
      setCopying(false);
    }
  };

  return (
    <Section title={t("botPage.manage.title")} id="manage">
      <ListGroup footer={bot.isDefault ? t("botEditor.mainBotStays") : undefined}>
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
        <ButtonRow
          id="bot-duplicate"
          icon={
            <Tile>
              <Copy strokeWidth={2} />
            </Tile>
          }
          title={name ? t("botEditor.duplicate", { name }) : t("botEditor.duplicateBot")}
          trailing={copying ? <Spinner className="size-4 text-ink-2" /> : undefined}
          disabled={copying || bots.isPending}
          onClick={() => void duplicate()}
        />
      </ListGroup>
      {bot.isDefault ? null : (
        <ListGroup>
          <ButtonRow
            id="bot-delete"
            title={<span className="text-danger">{t("botEditor.delete")}</span>}
            onClick={() => setConfirming(true)}
          />
        </ListGroup>
      )}

      <ShareTemplateSheet
        open={sharing}
        onOpenChange={setSharing}
        bot={{ id: bot.id, name: bot.name, hue }}
      />
      {bot.isDefault ? null : (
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
