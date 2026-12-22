import type { BotDetails } from "@novogent/api/schemas/bots";
import {
  botDraftChanged,
  botDraftFromDetails,
  botDraftReady,
  editedBotInput,
  isRefused,
  type BotDraft,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { EditorFields } from "@/components/bot-editor/editor-fields";
import { Section } from "@/components/page";
import { Notice } from "@/components/states";
import { client } from "@/utils/orpc";

export type BotEdit = ReturnType<typeof useBotEdit>;

/**
 * The Bot's look and what it is told as the page edits them: the draft over the Bot as it is saved,
 * whether anything changed, and the save, which reads every list again so the Bot shows its new
 * self everywhere.
 */
export function useBotEdit(details: BotDetails) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const original = useMemo(() => botDraftFromDetails(details, hueForBot(details.bot)), [details]);
  const [edited, setEdited] = useState<BotDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<"lost" | "failed" | null>(null);
  const draft = edited ?? original;
  const changed = edited !== null && botDraftChanged(edited, original);
  const ready = botDraftReady(draft, original);

  const save = async () => {
    if (!changed || !ready || saving) return;
    setSaving(true);
    setFailed(null);
    try {
      const saved = await client.botAdmin.update({
        botId: details.bot.id,
        ...editedBotInput(draft, original),
      });
      if (saved.look === "unavailable") {
        toast(t("botEditor.lookUnavailable", { name: saved.bot.name }));
      } else {
        toast.success(t("botEditor.saved"));
      }
      await queryClient.invalidateQueries();
      setEdited(null);
    } catch (error) {
      setFailed(isRefused(error) ? "lost" : "failed");
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    setEdited(null);
    setFailed(null);
  };

  return { draft, original, change: setEdited, changed, ready, saving, failed, save, discard };
}

/** The editor's fields on the page itself, in a card, with their own face showing the look chosen. */
export function LookSection({
  edit,
  formId,
  botId,
  takenNames,
}: {
  edit: BotEdit;
  formId: string;
  botId: string;
  /** The other Bots' names, which this one cannot take. */
  takenNames: readonly string[];
}) {
  const { t } = useTranslation();
  return (
    <Section title={t("botPage.look.title")} id="look">
      <div className="card px-4 pt-2 pb-5">
        <EditorFields
          id={formId}
          draft={edit.draft}
          original={edit.original}
          onChange={edit.change}
          onSubmit={() => void edit.save()}
          faceId={botId}
          takenNames={takenNames}
          busy={edit.saving}
        />
      </div>
    </Section>
  );
}

/**
 * Save and Discard at the foot of the screen, there only while the look or what the Bot is told
 * differs from what is saved, so the page never asks to save nothing.
 */
export function SaveBar({ edit, formId }: { edit: BotEdit; formId: string }) {
  const { t } = useTranslation();
  if (!edit.changed && !edit.saving) return null;
  return (
    <div className="sticky bottom-0 z-10 mt-6 animate-rise bg-[linear-gradient(to_top,var(--ng-bg)_calc(100%-24px),transparent)] px-5 pt-6 pb-4">
      {edit.failed ? (
        <Notice tone="danger" className="mb-3">
          {edit.failed === "lost"
            ? t("botPage.notGiven.lost", { name: edit.original.name })
            : t("botEditor.saveFailed")}
        </Notice>
      ) : null}
      <div className="flex gap-2">
        <Button
          variant="secondary"
          size="lg"
          name="discard"
          onClick={edit.discard}
          disabled={edit.saving}
          className="w-auto shrink-0"
        >
          {t("botPage.look.discard")}
        </Button>
        <Button
          type="submit"
          form={formId}
          name="save"
          variant="primary"
          size="lg"
          disabled={!edit.ready}
          busy={edit.saving}
          className="min-w-0 flex-1"
        >
          {t("botPage.look.save")}
        </Button>
      </div>
    </div>
  );
}
