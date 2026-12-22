import type { BotAvatar } from "@novogent/api/schemas/bots";
import { randomLook, sameLook, type AvatarExpression } from "@novogent/avatar";
import { addAvatarWords, useLanguage, useTranslation } from "@novogent/i18n";
import { hexHue, type BotFaceState } from "@novogent/tokens";
import { Button, IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Shuffle, Undo2, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import { BotFace, type FacePlay } from "@/components/bot-face";
import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { lineKey } from "@/lib/arrow-keys";
import { useAvatarEngine } from "@/lib/avatar-engine";
import { useBackdropPress } from "@/lib/backdrop-press";

import { BehaviourSection } from "./behaviour";
import { ExpressionsSection } from "./expressions";
import { FaceSection } from "./face";
import { ShapeSection } from "./shape";
import { SkinSection } from "./skin";

const SECTIONS = ["shape", "skin", "face", "expressions", "behaviour"] as const;
type SectionId = (typeof SECTIONS)[number];

/** How long the preview listens or speaks when that is what a person asked to see. */
const VOICE_MS = 4200;
/** A voice rising and falling, for a preview that has none to follow. */
const pretendVoice = () => {
  const at = performance.now();
  return 0.45 + 0.3 * Math.sin(at / 95) * Math.sin(at / 430) + 0.15 * Math.sin(at / 53);
};

export interface AvatarDrawerProps {
  botId: string;
  hue: number;
  look: BotAvatar;
  onLook: (look: BotAvatar, hue: number) => void;
  /** The Bot wears a picture, so the look waits under it. */
  pictured: boolean;
  onClose: () => void;
  /** Saves the Bot as it stands; left out where closing is all there is to do. */
  onSave?: () => void;
}

/**
 * Where a Bot's drawn look is edited, over the page that opened it: the live face stays at the
 * top and shows every change, with one section at a time under it. A sheet from the bottom on a
 * phone, a panel from the end edge from 900 px, as a modal `<dialog>`.
 */
export function AvatarDrawer(props: AvatarDrawerProps) {
  const { t, i18n } = useTranslation();
  const language = useLanguage();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const close = () => ref.current?.close();
  const backdrop = useBackdropPress<HTMLDialogElement>(close);
  const words = useQuery({
    queryKey: ["avatar-words", language],
    queryFn: () => addAvatarWords(i18n, language).then(() => true),
    staleTime: Number.POSITIVE_INFINITY,
    meta: { ownErrorState: true },
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    // The drawer itself takes focus, not its first control.
    dialog.focus();
  }, []);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      onClose={props.onClose}
      {...backdrop}
      data-avatar-drawer
      className="m-0 mt-auto h-[calc(100dvh-var(--ng-inset-top)-12px)] max-h-none w-full max-w-none overflow-hidden rounded-t-3xl border-0 bg-bg p-0 text-ink shadow-sheet outline-none backdrop:bg-scrim open:animate-drawer min-[900px]:my-2 min-[900px]:me-2 min-[900px]:ms-auto min-[900px]:h-[calc(100dvh-16px)] min-[900px]:w-112 min-[900px]:rounded-3xl min-[900px]:shadow-float min-[900px]:open:animate-panel"
    >
      <div className="flex h-full flex-col">
        <div aria-hidden className="flex h-4 shrink-0 items-end justify-center min-[900px]:hidden">
          <span className="h-1.25 w-9 rounded-full bg-fill-3" />
        </div>
        {words.data ? (
          <Editor {...props} titleId={titleId} close={close} />
        ) : (
          <>
            <div className="flex shrink-0 items-center justify-between gap-2 px-5 pt-3 pb-4">
              <h2 id={titleId} className="font-heading text-headline">
                {t("botEditor.look")}
              </h2>
              <IconButton variant="raised" label={t("botEditor.close")} onClick={close}>
                <X aria-hidden strokeWidth={2} />
              </IconButton>
            </div>
            <div className="px-4">
              {words.isError ? (
                <LoadError message={t("common.loadFailed")} onRetry={() => void words.refetch()} />
              ) : (
                <ListSkeleton rows={5} />
              )}
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}

function Editor({
  botId,
  hue,
  look,
  onLook,
  pictured,
  onSave,
  titleId,
  close,
}: AvatarDrawerProps & { titleId: string; close: () => void }) {
  const { t } = useTranslation();
  const { engine, failed } = useAvatarEngine();
  const [section, setSection] = useState<SectionId>("shape");
  const [opened] = useState({ look, hue });
  const [playing, setPlaying] = useState<FacePlay | null>(null);
  const [talking, setTalking] = useState<BotFaceState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const scroller = useRef<HTMLDivElement>(null);
  const panelId = useId();

  // Listening and speaking need a voice, which only the Bot's state brings.
  const talk = (state: BotFaceState) => {
    clearTimeout(timer.current);
    setTalking(state);
    timer.current = setTimeout(() => setTalking(null), VOICE_MS);
  };
  const play = (expression: AvatarExpression) => {
    if (expression === "listening" || expression === "speaking") {
      talk(expression);
      return;
    }
    clearTimeout(timer.current);
    setTalking(null);
    setPlaying({ expression });
  };
  // A skin brings the hue closest to it, which colours what stands beside the Bot.
  const change = (next: BotAvatar, nextHue?: number) => {
    const skin = next.skin !== look.skin && next.skin ? engine?.skinColor(next.skin) : null;
    onLook(next, nextHue ?? (skin ? hexHue(skin) : null) ?? hue);
  };
  const changed = hue !== opened.hue || !sameLook(look, opened.look);
  const shared = { botId, hue, look, onLook: change };

  return (
    <>
      <div className="relative shrink-0 pb-3">
        <div className="flex items-center gap-2 px-5 pt-3">
          <h2 id={titleId} className="min-w-0 flex-1 truncate font-heading text-headline">
            {t("botEditor.look")}
          </h2>
          {changed ? (
            <IconButton
              variant="raised"
              name="undo-look"
              label={t("avatar.undo")}
              onClick={() => onLook(opened.look, opened.hue)}
            >
              <Undo2 aria-hidden strokeWidth={2} />
            </IconButton>
          ) : null}
          <IconButton
            variant="raised"
            name="shuffle-look"
            label={t("avatar.shuffle")}
            onClick={() => change(randomLook(Math.random, look))}
          >
            <Shuffle aria-hidden strokeWidth={2} />
          </IconButton>
          <IconButton variant="raised" label={t("botEditor.close")} onClick={close}>
            <X aria-hidden strokeWidth={2} />
          </IconButton>
        </div>
        <div className="grid place-items-center pt-2 pb-4">
          <BotFace
            botId={botId}
            hue={hue}
            size={132}
            look={look}
            state={talking ?? "idle"}
            playing={playing}
            level={pretendVoice}
          />
        </div>
        {failed ? <Notice className="mx-4 mb-3">{t("avatar.failed")}</Notice> : null}
        {pictured ? <Notice className="mx-4 mb-3">{t("avatar.pictureWorn")}</Notice> : null}
        <SectionTabs
          section={section}
          panelId={panelId}
          onSection={(next) => {
            setSection(next);
            scroller.current?.scrollTo({ top: 0 });
          }}
        />
      </div>
      <div
        ref={scroller}
        id={panelId}
        role="tabpanel"
        aria-labelledby={`${panelId}-${section}`}
        data-section={section}
        className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pt-1 pb-6"
      >
        {section === "shape" ? (
          <ShapeSection {...shared} />
        ) : section === "skin" ? (
          <SkinSection {...shared} />
        ) : section === "face" ? (
          <FaceSection {...shared} />
        ) : section === "expressions" ? (
          <ExpressionsSection {...shared} onPlay={play} />
        ) : (
          <BehaviourSection {...shared} onVoice={() => talk("speaking")} />
        )}
      </div>
      <div className="hairline-t shrink-0 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),12px)]">
        <Button
          variant="primary"
          size="lg"
          name="look-done"
          className="w-full"
          onClick={() => {
            if (changed) onSave?.();
            close();
          }}
        >
          {changed && onSave ? t("avatar.save") : t("avatar.done")}
        </Button>
      </div>
    </>
  );
}

/**
 * The sections as tabs on one track; arrows move between them, Home and End jump to the ends. Its own
 * control rather than the roster's filter pills: sharing that one with a chunk that loads later
 * regroups code into the roster's first load (ADR-043, "Grouping").
 */
function SectionTabs({
  section,
  panelId,
  onSection,
}: {
  section: SectionId;
  panelId: string;
  onSection: (section: SectionId) => void;
}) {
  const { t } = useTranslation();
  const move = (event: KeyboardEvent<HTMLButtonElement>, at: number) => {
    const last = SECTIONS.length - 1;
    const to: Partial<Record<string, number>> = {
      ArrowRight: at === last ? 0 : at + 1,
      ArrowLeft: at === 0 ? last : at - 1,
      Home: 0,
      End: last,
    };
    const target = SECTIONS[to[lineKey(event)] ?? -1];
    if (!target) return;
    event.preventDefault();
    onSection(target);
    document.getElementById(`${panelId}-${target}`)?.focus();
  };
  return (
    <div className="px-4">
      <div
        role="tablist"
        aria-label={t("avatar.sections")}
        className="flex h-11 gap-0.5 rounded-full bg-fill-1 p-0.5 compact:h-9"
      >
        {SECTIONS.map((each, at) => {
          const open = each === section;
          return (
            <button
              key={each}
              id={`${panelId}-${each}`}
              type="button"
              role="tab"
              data-avatar-tab={each}
              aria-selected={open}
              aria-controls={panelId}
              tabIndex={open ? 0 : -1}
              onClick={() => onSection(each)}
              onKeyDown={(event) => move(event, at)}
              className={cn(
                "min-w-0 flex-auto truncate rounded-full px-2 text-footnote font-medium transition-colors duration-100",
                open ? "bg-elevated text-ink shadow-float" : "text-ink-2 hover:text-ink",
              )}
            >
              {t(`avatar.tabs.${each}`)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
