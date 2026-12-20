import { BOT_NAME_MAX, BOT_ROLE_MAX } from "@novogent/api/schemas/bots";
import { BOT_PICTURE } from "@novogent/api/schemas/picture";
import { draftAvatar, editBotDraft, freeNames, type BotDraft } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import type { BotFaceState } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
// Only icons no screen outside the editor uses: a shared icon can merge the editor's chunk into that
// screen's first load (ADR-043, "Grouping").
import { ImageUp, Palette } from "lucide-react";
import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import { BotFace } from "@/components/bot-face";
import { PictureChoice } from "@/components/settings/picture-choice";

import { useMedia, useRotating } from "./hooks";
import { AnswerStyleFields, InstructionsField } from "./told-fields";

const AvatarDrawer = lazy(() =>
  import("@/components/avatar-editor/drawer").then((module) => ({ default: module.AvatarDrawer })),
);

/**
 * The Bot editor's fields: its face, which opens the drawer its look is edited in, the name with a
 * rotating suggestion, a picture of its own, what the Bot is for, its instructions and how it
 * answers. The new Bot screen and the Bot page bring their own chrome and submit button
 * (`form={id}`).
 */
export function EditorFields({
  id,
  draft,
  original,
  onChange,
  onSubmit,
  faceId,
  takenNames,
  busy = false,
  entering = false,
  children,
}: {
  id: string;
  draft: BotDraft;
  /** The Bot as it is saved; left out for a new one. */
  original?: BotDraft;
  onChange: (draft: BotDraft) => void;
  onSubmit: () => void;
  /** The id whose face the preview shows: the Bot's, or the one a new Bot will get. */
  faceId: string;
  takenNames: readonly string[];
  busy?: boolean;
  /** Arriving from the template grid: fields rise in one after another. */
  entering?: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const short = useMedia("(max-height: 700px)");
  const [hop, setHop] = useState(false);
  const hopTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(hopTimer.current), []);
  const set = (patch: Partial<BotDraft>) => onChange(editBotDraft(draft, patch));

  const playDone = () => {
    setHop(true);
    clearTimeout(hopTimer.current);
    hopTimer.current = setTimeout(() => setHop(false), 900);
  };
  // The face changes once a typed name settles, with a hop, not on every keystroke.
  const [settledFace, setSettledFace] = useState(faceId);
  useEffect(() => {
    if (faceId === settledFace) return;
    const timer = setTimeout(
      () => {
        setSettledFace(faceId);
        if (!busy) playDone();
      },
      busy ? 0 : 650,
    );
    return () => clearTimeout(timer);
  }, [faceId, settledFace, busy]);

  const free = useMemo(() => freeNames(takenNames), [takenNames]);
  const placeholder = useRotating(free, 2400, !draft.name);
  const faceState: BotFaceState = busy ? "working" : hop ? "done" : "idle";
  const rise = (ms: number) =>
    entering ? { className: "animate-rise", style: { animationDelay: `${ms}ms` } } : {};

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!busy) onSubmit();
  };

  const look = draftAvatar(draft.avatar, settledFace);
  const [dressing, setDressing] = useState(false);

  return (
    <>
      <form id={id} onSubmit={submit} noValidate className={short ? "space-y-5" : "space-y-7"}>
        <div className="flex flex-col items-center pt-6">
          <button
            type="button"
            onClick={() => setDressing(true)}
            disabled={busy}
            aria-label={t("botEditor.editLook")}
            title={t("botEditor.editLook")}
            className={`pressable relative grid place-items-center rounded-full ${short ? "size-20" : "size-28"}`}
          >
            <span className={`relative block ${entering ? "animate-pop" : ""}`}>
              <BotFace
                botId={settledFace}
                hue={draft.hue}
                size={short ? 72 : 96}
                state={faceState}
                look={look}
                image={draft.image}
              />
            </span>
          </button>
          <p
            aria-hidden
            className={`h-7 max-w-full truncate text-title ${short ? "mt-2" : "mt-4"} ${draft.name.trim() ? "" : "text-ink-2"}`}
          >
            {draft.name.trim() || placeholder}
          </p>
          <p aria-hidden className="h-5 max-w-full truncate text-footnote text-ink-2">
            {draft.role.trim()}
          </p>
          <Button
            size="sm"
            name="edit-look"
            className="mt-3"
            disabled={busy}
            icon={<Palette aria-hidden strokeWidth={2} />}
            onClick={() => setDressing(true)}
          >
            {t("botEditor.editLook")}
          </Button>
        </div>

        <fieldset
          disabled={busy}
          className={`min-w-0 transition-opacity duration-300 disabled:opacity-50 ${short ? "space-y-5" : "space-y-7"}`}
        >
          <div {...rise(60)}>
            <Field label={t("botEditor.name")}>
              {({ id: nameId }) => (
                <div className="relative">
                  <Input
                    id={nameId}
                    value={draft.name}
                    onChange={(event) => set({ name: event.target.value })}
                    maxLength={BOT_NAME_MAX}
                    autoComplete="off"
                    autoCapitalize="words"
                    spellCheck={false}
                  />
                  {!draft.name ? (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-y-0 start-4 flex items-center overflow-hidden text-body text-ink-2"
                    >
                      <span key={placeholder} className="animate-rise">
                        {placeholder}
                      </span>
                    </span>
                  ) : null}
                </div>
              )}
            </Field>
          </div>

          <div {...rise(110)}>
            <PictureChoice
              label={t("botEditor.picture")}
              action="bot-picture"
              fit="cover"
              size={BOT_PICTURE}
              chosen={draft.image !== null}
              saving={busy}
              failed={null}
              note={draft.image ? t("botEditor.pictureWorn") : t("botEditor.pictureNote")}
              onPick={(image) => {
                set({ image });
                if (image) playDone();
              }}
              mark={
                draft.image ? (
                  <BotFace
                    botId={settledFace}
                    hue={draft.hue}
                    size={64}
                    still
                    image={draft.image}
                  />
                ) : (
                  <span className="grid size-16 shrink-0 place-items-center rounded-full bg-fill-2 text-ink-2">
                    <ImageUp aria-hidden className="size-6" strokeWidth={1.75} />
                  </span>
                )
              }
            />
          </div>

          <div {...rise(140)}>
            <Field label={t("botEditor.role")}>
              {({ id: roleId }) => (
                <Input
                  id={roleId}
                  name="role"
                  value={draft.role}
                  onChange={(event) => set({ role: event.target.value })}
                  placeholder={t("botEditor.rolePlaceholder")}
                  maxLength={BOT_ROLE_MAX}
                  autoComplete="off"
                />
              )}
            </Field>
          </div>

          <div {...rise(180)}>
            <InstructionsField draft={draft} original={original} onSoul={(soul) => set({ soul })} />
          </div>

          <AnswerStyleFields
            id={id}
            draft={draft}
            onStyle={(answerStyle) => set({ answerStyle })}
            face={
              <BotFace
                botId={settledFace}
                hue={draft.hue}
                size={24}
                className="mb-0.5"
                look={look}
                image={draft.image}
              />
            }
          />

          {children}
        </fieldset>
      </form>
      {dressing ? (
        <Suspense fallback={null}>
          <AvatarDrawer
            botId={settledFace}
            hue={draft.hue}
            look={look}
            pictured={draft.image !== null}
            onLook={(avatar, hue) => set({ avatar, hue })}
            onClose={() => setDressing(false)}
            onSave={original ? onSubmit : undefined}
          />
        </Suspense>
      ) : null}
    </>
  );
}
