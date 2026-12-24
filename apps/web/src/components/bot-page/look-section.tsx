import type { BotEdit } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";

import { EditorFields } from "@/components/bot-editor/editor-fields";
import { Section } from "@/components/page";
import { Notice } from "@/components/states";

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
