import {
  AVATAR_NAPS,
  AVATAR_VOICE_LOOKS,
  AVATAR_WAKES,
  VOICE_COLORS,
  wearsAntenna,
  type AvatarHabits,
  type AvatarVoiceLook,
} from "@novogent/avatar";
import { useTranslation } from "@novogent/i18n";
import { Segmented } from "@novogent/ui/components/segmented";

import { RadioGrid } from "@/components/radio-grid";

import { Card, ToggleRow, type LookProps } from "./parts";

const VOICE_CHOICES = ["none", ...AVATAR_VOICE_LOOKS] as const;

/** A voice look's colours around a circle. */
const swatch = (look: AvatarVoiceLook) => {
  const colors = VOICE_COLORS[look].dark;
  return `conic-gradient(${[...colors, colors[0]].join(", ")})`;
};

/** What the face does on its own, how it takes a touch, when it sleeps and its colours in a call. */
export function BehaviourSection({
  look,
  onLook,
  onVoice,
}: LookProps & {
  /** Shows the face talking in its voice colours for a moment. */
  onVoice: () => void;
}) {
  const { t } = useTranslation();
  const { habits } = look;
  const set = (change: Partial<AvatarHabits>) =>
    onLook({ ...look, habits: { ...habits, ...change } });
  const row = (habit: "lookAround" | "followPointer" | "petting" | "squeeze" | "tug") => (
    <ToggleRow
      name={habit}
      label={t(`avatar.habits.${habit}`)}
      checked={habits[habit]}
      onChange={(next) => set({ [habit]: next })}
    />
  );
  return (
    <>
      <Card title={t("avatar.habits.alone")}>
        {() => (
          <>
            {row("lookAround")}
            {row("followPointer")}
            <p className="mt-2 mb-1.5 text-subhead">{t("avatar.habits.sleep")}</p>
            <Segmented
              legend={t("avatar.habits.sleep")}
              value={`n${habits.sleepAfter}`}
              options={AVATAR_NAPS.map((nap) => {
                const name = t(`avatar.naps.n${nap}`);
                return { value: `n${nap}`, label: name, name };
              })}
              onChange={(value) =>
                set({ sleepAfter: AVATAR_NAPS.find((nap) => `n${nap}` === value) ?? 0 })
              }
            />
            {habits.sleepAfter > 0 ? (
              <>
                <p className="mt-3 mb-1.5 text-subhead">{t("avatar.habits.wake")}</p>
                <Segmented
                  legend={t("avatar.habits.wake")}
                  value={habits.wakeOn}
                  options={AVATAR_WAKES.map((value) => {
                    const name = t(`avatar.wakes.${value}`);
                    return { value, label: name, name };
                  })}
                  onChange={(wakeOn) => set({ wakeOn })}
                />
              </>
            ) : null}
          </>
        )}
      </Card>

      <Card title={t("avatar.habits.touch")} note={t("avatar.habits.touchNote")}>
        {() => (
          <>
            {row("petting")}
            {row("squeeze")}
            {wearsAntenna(look.shape) && look.antenna.shown ? row("tug") : null}
          </>
        )}
      </Card>

      <Card
        title={t("avatar.voice.title")}
        aside={t(`avatar.voice.${look.voiceLook ?? "none"}`)}
        note={t("avatar.voice.note")}
      >
        {(titleId) => (
          <RadioGrid
            labelledBy={titleId}
            className="grid grid-cols-5 justify-items-center gap-y-2"
            options={VOICE_CHOICES}
            value={look.voiceLook ?? "none"}
            onChange={(choice) => {
              onLook({ ...look, voiceLook: choice === "none" ? null : choice });
              onVoice();
            }}
            label={(choice) => t(`avatar.voice.${choice}`)}
            render={(choice, selected) => (
              <span data-voice-look={choice} className="relative grid size-12 place-items-center">
                <span
                  aria-hidden
                  className={`absolute inset-0.5 rounded-full border-2 border-accent transition-[opacity,transform] duration-300 ease-out ${selected ? "scale-100 opacity-100" : "scale-75 opacity-0"}`}
                />
                <span
                  aria-hidden
                  className={`size-8.5 rounded-full ${choice === "none" ? "border-[1.5px] border-dashed border-line-strong" : ""}`}
                  style={choice === "none" ? undefined : { background: swatch(choice) }}
                />
              </span>
            )}
          />
        )}
      </Card>
    </>
  );
}
