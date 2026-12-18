import { BOT_NAME_MAX, BOT_ROLE_MAX, type BotAvatar } from "@novogent/api/schemas/bots";
import { BOT_PICTURE } from "@novogent/api/schemas/picture";
import {
  AVATAR_OPTIONS,
  AVATAR_SLOTS,
  randomLook,
  withPart,
  type AvatarSlot,
} from "@novogent/avatar";
import {
  draftAvatar,
  freeNames,
  hueName,
  nextHue,
  PERSONALITY_PRESETS,
  botTemplateById,
  type BotDraft,
  type Personality,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { avatarPaints, BOT_HUES, hexHue, type BotFaceState } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
// Only icons no screen outside the editor uses: a shared icon can merge the editor's chunk into that
// screen's first load (ADR-043, "Grouping").
import { ImageUp, Shuffle } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { ColourEntry } from "@/components/colour-entry";
import { RadioGrid } from "@/components/radio-grid";
import { PictureChoice } from "@/components/settings/picture-choice";

import { useMedia, useRotating } from "./hooks";

const PERSONALITIES: readonly Personality[] = [...PERSONALITY_PRESETS, "custom"];

/**
 * The Bot editor's fields: a live preview face that changes colour on tap, the name with a
 * rotating suggestion, the colour grid with a colour of its own, a picture of its own or the look
 * (body, eyes and what it wears), what the Bot is for and its personality. The new Bot screen and
 * the Bot page bring their own chrome and submit button (`form={id}`).
 */
export function EditorFields({
  id,
  draft,
  onChange,
  onSubmit,
  faceId,
  takenNames,
  busy = false,
  celebrate = false,
  entering = false,
  children,
}: {
  id: string;
  draft: BotDraft;
  onChange: (draft: BotDraft) => void;
  onSubmit: () => void;
  /** The id whose face the preview shows: the Bot's, or the one a new Bot will get. */
  faceId: string;
  takenNames: readonly string[];
  busy?: boolean;
  /** Just created: the face is delighted. */
  celebrate?: boolean;
  /** Arriving from the template grid: fields rise in one after another. */
  entering?: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const short = useMedia("(max-height: 700px)");
  const [hop, setHop] = useState(false);
  const hopTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(hopTimer.current), []);
  const [focusCustom, setFocusCustom] = useState(false);
  const set = (patch: Partial<BotDraft>) => onChange({ ...draft, ...patch });

  const playDone = () => {
    setHop(true);
    clearTimeout(hopTimer.current);
    hopTimer.current = setTimeout(() => setHop(false), 900);
  };
  // A palette colour drops the Bot's own; its own colour brings the hue closest to it.
  const pickHue = (hue: number) => {
    set({ hue, avatar: draft.avatar && { ...draft.avatar, color: null } });
    playDone();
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
  const faceState: BotFaceState = celebrate ? "done" : busy ? "working" : hop ? "done" : "idle";
  const template = botTemplateById(draft.template);
  const rise = (ms: number) =>
    entering ? { className: "animate-rise", style: { animationDelay: `${ms}ms` } } : {};

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!busy) onSubmit();
  };

  const customId = useId();
  const look = draftAvatar(draft.avatar, settledFace);
  const pickColour = (color: string) =>
    set({ hue: hexHue(color) ?? draft.hue, avatar: { ...look, color } });

  return (
    <form id={id} onSubmit={submit} noValidate className={short ? "space-y-5" : "space-y-7"}>
      <div className="flex flex-col items-center pt-6">
        <button
          type="button"
          onClick={() => pickHue(nextHue(BOT_HUES, draft.hue))}
          disabled={busy}
          aria-label={t("botEditor.changeColour")}
          title={t("botEditor.changeColour")}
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

        <div {...rise(100)}>
          <p id={`${id}-colour`} className="mb-2 px-4 text-footnote font-semibold text-ink-2">
            {t("botEditor.colour")}
          </p>
          <div className="rounded-xl bg-fill-1 p-2">
            <RadioGrid
              labelledBy={`${id}-colour`}
              className="grid grid-cols-6 justify-items-center gap-y-1"
              options={BOT_HUES}
              // A colour of its own checks no palette hue.
              value={look.color ? -1 : draft.hue}
              onChange={pickHue}
              label={(hue) => t(`botEditor.colours.${hueName(hue)}`)}
              render={(hue, selected) => (
                <span className="relative grid size-11 place-items-center">
                  <span
                    aria-hidden
                    className={`absolute inset-1.25 rounded-full border-2 border-accent transition-[opacity,transform] duration-300 ease-out ${selected ? "scale-100 opacity-100" : "scale-75 opacity-0"}`}
                  />
                  <BotFace
                    botId={settledFace}
                    hue={hue}
                    size={22}
                    look={{ ...look, color: null }}
                  />
                </span>
              )}
            />
            <ColourEntry
              colour={look.color ?? avatarPaints(null, draft.hue).fill.body}
              chosen={look.color !== null}
              onPick={pickColour}
            />
          </div>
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
                <BotFace botId={settledFace} hue={draft.hue} size={64} still image={draft.image} />
              ) : (
                <span className="grid size-16 shrink-0 place-items-center rounded-full bg-fill-2 text-ink-2">
                  <ImageUp aria-hidden className="size-6" strokeWidth={1.75} />
                </span>
              )
            }
          />
        </div>

        {draft.image ? null : (
          <div {...rise(120)}>
            <LookField
              id={`${id}-look`}
              botId={settledFace}
              hue={draft.hue}
              look={look}
              onLook={(avatar) => set({ avatar })}
            />
          </div>
        )}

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
          <p id={`${id}-personality`} className="mb-2 px-4 text-footnote font-semibold text-ink-2">
            {t("botEditor.personality")}
          </p>
          <RadioGrid
            labelledBy={`${id}-personality`}
            className="flex flex-wrap gap-2"
            options={PERSONALITIES}
            value={draft.personality}
            onChange={(personality) => {
              set({ personality });
              setFocusCustom(personality === "custom");
            }}
            render={(personality, selected) => (
              <span
                className={`flex h-11 items-center rounded-full px-4 text-subhead font-medium ${selected ? "bg-accent text-accent-ink" : "bg-fill-2 text-ink-2 hover:text-ink"}`}
              >
                {t(`botEditor.personalities.${personality}`)}
              </span>
            )}
          />
          <div className="mt-3">
            {draft.personality === "custom" ? (
              <div className="animate-fade">
                <label htmlFor={customId} className="sr-only">
                  {t("botEditor.customLabel")}
                </label>
                <Textarea
                  id={customId}
                  value={draft.custom}
                  onChange={(event) => set({ custom: event.target.value })}
                  placeholder={t("botEditor.customHint")}
                  // Only a tap on Custom raises the keyboard, not an editor that opens on it.
                  autoFocus={focusCustom}
                  rows={5}
                  className="block max-h-[60dvh]"
                />
                {!draft.custom.trim() ? (
                  <p className="mt-2 px-4 text-footnote text-ink-2">{t("botEditor.customEmpty")}</p>
                ) : null}
              </div>
            ) : (
              <div className="flex items-end gap-2">
                <BotFace
                  botId={settledFace}
                  hue={draft.hue}
                  size={24}
                  className="mb-0.5"
                  look={look}
                  image={draft.image}
                />
                <p
                  key={draft.personality}
                  className="animate-pop origin-bottom-left rounded-xl rounded-bl-md bg-fill-2 px-3.5 py-2 text-subhead"
                >
                  {t(`botEditor.samples.${draft.personality}`)}
                </p>
              </div>
            )}
            {template ? (
              <p className="mt-3 px-4 text-footnote text-ink-2">
                {t("botEditor.habits", { title: t(`templates.${template.id}.title`) })}
              </p>
            ) : null}
          </div>
        </div>

        {children}
      </fieldset>
    </form>
  );
}

/**
 * The look: one slot at a time (body, eyes, head, face, neck), each option shown on the Bot itself,
 * and a shuffle that dresses it at random in its current colour.
 */
function LookField({
  id,
  botId,
  hue,
  look,
  onLook,
}: {
  id: string;
  botId: string;
  hue: number;
  look: BotAvatar;
  onLook: (look: BotAvatar) => void;
}) {
  const { t } = useTranslation();
  const [slot, setSlot] = useState<AvatarSlot>("body");
  const worn = slot === "head" || slot === "face" || slot === "neck";
  const options: readonly string[] = worn
    ? ["none", ...AVATAR_OPTIONS[slot]]
    : AVATAR_OPTIONS[slot];
  const partOf = (option: string) => withPart(look, slot, option === "none" ? null : option);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between ps-4">
        <p id={id} className="text-footnote font-semibold text-ink-2">
          {t("botEditor.look")}
        </p>
        <Button
          variant="quiet"
          name="shuffle-look"
          onClick={() => onLook(randomLook(Math.random, look.color))}
          icon={<Shuffle aria-hidden strokeWidth={2} />}
          className="-my-2"
        >
          {t("botEditor.shuffle")}
        </Button>
      </div>
      <RadioGrid
        labelledBy={id}
        className="mb-2 flex flex-wrap gap-2"
        options={AVATAR_SLOTS}
        value={slot}
        onChange={setSlot}
        render={(option, selected) => (
          <span
            data-slot-option={option}
            className={`flex h-11 items-center rounded-full px-4 text-subhead font-medium ${selected ? "bg-accent text-accent-ink" : "bg-fill-2 text-ink-2 hover:text-ink"}`}
          >
            {t(`botEditor.slots.${option}`)}
          </span>
        )}
      />
      <p id={`${id}-${slot}`} className="sr-only">
        {t(`botEditor.slots.${slot}`)}
      </p>
      <RadioGrid
        key={slot}
        labelledBy={`${id}-${slot}`}
        className="grid grid-cols-6 justify-items-center gap-y-1 rounded-xl bg-fill-1 p-2"
        itemClassName="pressable rounded-lg"
        options={options}
        value={look[slot] ?? "none"}
        onChange={(option) => onLook(partOf(option))}
        label={(option) =>
          option === "none" ? t("botEditor.none") : t(`botEditor.parts.${slot}.${option}`)
        }
        render={(option, selected) => (
          <span
            data-part-option={option}
            className={`grid size-11 place-items-center rounded-lg transition-colors duration-200 ${selected ? "bg-accent-soft ring-2 ring-accent" : ""}`}
          >
            <BotFace botId={botId} hue={hue} size={40} still look={partOf(option)} />
          </span>
        )}
      />
    </div>
  );
}
