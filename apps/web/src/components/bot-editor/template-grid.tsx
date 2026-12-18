import {
  BOT_TEMPLATES,
  botIdFor,
  suggestName,
  templateAvatar,
  type BotTemplate,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Link } from "@tanstack/react-router";
import { Import, Link2, MessageCircle, Plus } from "lucide-react";

import { BotFace } from "@/components/bot-face";

/**
 * Where a new Bot starts: telling it what to do in its chat, a ready-made Bot from the templates, a
 * blank one, a Bot file, or a template shared by link. Each card's face is the Bot it will make: dressed for the template's
 * trade, in its colour.
 */
export function TemplateGrid({
  takenNames,
  takenIds,
  onChat,
  chatting,
  onPick,
  onScratch,
  onImport,
  importing,
}: {
  takenNames: readonly string[];
  takenIds: readonly string[];
  /** Makes a Bot that sets itself up in its chat; onboarding's main Bot has no such way. */
  onChat?: () => void;
  /** The Bot made by chat is being set up. */
  chatting?: boolean;
  onPick: (template: BotTemplate) => void;
  onScratch: () => void;
  onImport: () => void;
  importing: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div>
      {onChat ? (
        <button
          type="button"
          name="by-chat"
          onClick={onChat}
          disabled={chatting}
          aria-busy={chatting || undefined}
          className="pressable mb-5 flex w-full animate-rise items-center gap-3.5 card p-4 text-left hover:bg-elevated-hover disabled:opacity-60"
        >
          <span
            aria-hidden
            className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-accent-ink"
          >
            <MessageCircle
              className={chatting ? "size-5.5 animate-pulse" : "size-5.5"}
              strokeWidth={2}
            />
          </span>
          <span className="min-w-0">
            <span className="block text-subhead font-semibold">{t("botEditor.byChat")}</span>
            <span className="block text-footnote text-ink-2 text-pretty">
              {t("botEditor.byChatHint")}
            </span>
          </span>
        </button>
      ) : null}

      <h2 className="sr-only">{t("templates.heading")}</h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {BOT_TEMPLATES.map((template, index) => (
          <li
            key={template.id}
            className="animate-rise"
            style={{ animationDelay: `${index * 35}ms` }}
          >
            <button
              type="button"
              onClick={() => onPick(template)}
              className="pressable relative flex h-full w-full flex-col items-start overflow-hidden card p-4 text-left hover:bg-elevated-hover"
            >
              <BotFace
                botId={botIdFor(suggestName(template, takenNames), takenIds)}
                hue={template.hue}
                size={56}
                look={templateAvatar(template)}
              />
              <span className="mt-3 text-subhead font-semibold">
                {t(`templates.${template.id}.title`)}
              </span>
              <span className="mt-0.5 text-footnote text-ink-2">
                {t(`templates.${template.id}.promise`)}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={onScratch}
        className="pressable mt-4 flex w-full animate-rise items-center gap-3.5 rounded-xl px-2 py-2 text-left hover:bg-fill-1 [animation-delay:300ms]"
      >
        <span
          aria-hidden
          className="grid size-11 shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-line-strong text-ink-2"
        >
          <Plus className="size-5" strokeWidth={2} />
        </span>
        <span className="min-w-0">
          <span className="block text-subhead font-semibold">{t("botEditor.scratch")}</span>
          <span className="block text-footnote text-ink-2">{t("botEditor.scratchHint")}</span>
        </span>
      </button>

      <div className="flex animate-fade flex-wrap justify-center gap-x-1 pt-6 [animation-delay:420ms]">
        <Button
          variant="quiet"
          onClick={onImport}
          disabled={importing}
          title={t("botEditor.importHint")}
          icon={<Import strokeWidth={2} aria-hidden />}
        >
          {t("botEditor.import")}
        </Button>
        <Link to="/bots/from-link" data-from-link className={buttonVariants({ variant: "quiet" })}>
          <Link2 strokeWidth={2} aria-hidden />
          {t("botEditor.fromLink.entry")}
        </Link>
      </div>
    </div>
  );
}
