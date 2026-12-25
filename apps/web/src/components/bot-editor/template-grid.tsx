import type { RoleSummary } from "@novogent/api/schemas/plans";
import { profileNameFor, suggestName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Skeleton, SkeletonGroup } from "@novogent/ui/components/skeleton";
import { Link } from "@tanstack/react-router";
import { Import, Link2, MessageCircle, MessagesSquare, Plus } from "lucide-react";

import { BotFace } from "@/components/bot-face";
import { LoadError } from "@/components/states";

/** The grid's shape while the server's ready-made Bots load. */
const CARDS = Array.from({ length: 6 }, (_, index) => index);

/**
 * Where a new Bot starts: telling it what to do in its chat, a ready-made Bot, a blank one, a Bot
 * file, or a template shared by link. Each card's face is the Bot it will make: dressed for its
 * trade, in its colour. The other ways stay usable while the ready-made Bots cannot be read.
 */
export function TemplateGrid({
  roles,
  failed,
  onRetry,
  takenNames,
  takenProfiles,
  onChat,
  onPick,
  onScratch,
  onImport,
  importing,
  owner = true,
}: {
  /** The ready-made Bots; undefined while they load. */
  roles: readonly RoleSummary[] | undefined;
  failed: boolean;
  onRetry: () => void;
  takenNames: readonly string[];
  takenProfiles: readonly string[];
  /** Makes a Bot that sets itself up in its chat; onboarding's main Bot has no such way. */
  onChat?: () => void;
  onPick: (role: RoleSummary) => void;
  onScratch: () => void;
  onImport: () => void;
  importing: boolean;
  /** Only an owner starts from a ready-made Bot, a file or a link; anyone else by chat or blank. */
  owner?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div>
      {onChat ? (
        <button
          type="button"
          name="by-chat"
          onClick={onChat}
          className="pressable mb-5 flex w-full animate-rise items-center gap-3.5 card p-4 text-start hover:bg-elevated-hover"
        >
          <span
            aria-hidden
            className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-accent-ink"
          >
            <MessageCircle className="size-5.5" strokeWidth={2} />
          </span>
          <span className="min-w-0">
            <span className="block text-subhead font-semibold">{t("botEditor.byChat")}</span>
            <span className="block text-footnote text-ink-2 text-pretty">
              {t("botEditor.byChatHint")}
            </span>
          </span>
        </button>
      ) : null}

      {owner ? <h2 className="sr-only">{t("botEditor.ready")}</h2> : null}
      {!owner ? null : failed ? (
        <LoadError message={t("botEditor.readyFailed")} onRetry={onRetry} />
      ) : roles === undefined ? (
        <SkeletonGroup
          label={t("common.loading")}
          className="grid grid-cols-2 gap-3 sm:grid-cols-3"
        >
          {CARDS.map((card) => (
            <div key={card} className="flex h-35 flex-col card p-4">
              <Skeleton className="size-14 rounded-full" />
              <Skeleton className="mt-4 h-3 w-1/2" />
              <Skeleton className="mt-2.5 h-2.5 w-4/5 opacity-60" />
            </div>
          ))}
        </SkeletonGroup>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {roles.map((role, index) => (
            <li
              key={role.id}
              data-role={role.id}
              className="animate-rise"
              style={{ animationDelay: `${index * 35}ms` }}
            >
              <button
                type="button"
                onClick={() => onPick(role)}
                className="pressable relative flex h-full w-full flex-col items-start overflow-hidden card p-4 text-start hover:bg-elevated-hover"
              >
                <BotFace
                  botId={profileNameFor(suggestName(role.names, takenNames), takenProfiles)}
                  hue={role.hue}
                  size={56}
                  look={{ ...role.look, color: null }}
                />
                <span className="mt-3 text-subhead font-semibold">{role.title}</span>
                <span className="mt-0.5 text-footnote text-ink-2">{role.promise}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        onClick={onScratch}
        className="pressable mt-4 flex w-full animate-rise items-center gap-3.5 rounded-xl px-2 py-2 text-start hover:bg-fill-1 [animation-delay:300ms]"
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

      <Link
        to="/bring-over"
        data-bring-over-entry
        className="pressable mt-1 flex w-full animate-rise items-center gap-3.5 rounded-xl px-2 py-2 text-start hover:bg-fill-1 [animation-delay:330ms]"
      >
        <span
          aria-hidden
          className="grid size-11 shrink-0 place-items-center rounded-full bg-fill-1 text-ink-2"
        >
          <MessagesSquare className="size-5" strokeWidth={2} />
        </span>
        <span className="min-w-0">
          <span className="block text-subhead font-semibold">{t("bringOver.entry")}</span>
          <span className="block text-footnote text-pretty text-ink-2">
            {t("bringOver.entryHint")}
          </span>
        </span>
      </Link>

      {owner ? (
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
          <Link
            to="/bots/from-link"
            data-from-link
            className={buttonVariants({ variant: "quiet" })}
          >
            <Link2 strokeWidth={2} aria-hidden />
            {t("botEditor.fromLink.entry")}
          </Link>
        </div>
      ) : null}
    </div>
  );
}
