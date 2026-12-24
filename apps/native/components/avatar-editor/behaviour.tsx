import {
  AVATAR_NAPS,
  AVATAR_VOICE_LOOKS,
  AVATAR_WAKES,
  type AvatarHabits,
  VOICE_COLORS,
} from "@novogent/avatar";
import { useTranslation } from "@novogent/i18n";
import { ListGroup } from "@novogent/ui-native/components/list";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { ColourWheel } from "@/components/colour-entry";
import { RadioGrid } from "@/components/radio-grid";

import { Card, type LookProps, ToggleRow } from "./parts";

const VOICE_CHOICES = ["none", ...AVATAR_VOICE_LOOKS] as const;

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
      <ListGroup title={t("avatar.habits.alone")}>
        {row("lookAround")}
        {row("followPointer")}
        <View className="gap-1.5 p-3">
          <Text size="subhead">{t("avatar.habits.sleep")}</Text>
          <Segmented
            legend={t("avatar.habits.sleep")}
            value={`n${habits.sleepAfter}`}
            options={AVATAR_NAPS.map((nap) => ({
              value: `n${nap}`,
              label: t(`avatar.naps.n${nap}`),
            }))}
            onChange={(value) =>
              set({ sleepAfter: AVATAR_NAPS.find((nap) => `n${nap}` === value) ?? 0 })
            }
          />
        </View>
        {habits.sleepAfter > 0 ? (
          <View className="gap-1.5 p-3">
            <Text size="subhead">{t("avatar.habits.wake")}</Text>
            <Segmented
              legend={t("avatar.habits.wake")}
              value={habits.wakeOn}
              options={AVATAR_WAKES.map((value) => ({ value, label: t(`avatar.wakes.${value}`) }))}
              onChange={(wakeOn) => set({ wakeOn })}
            />
          </View>
        ) : null}
      </ListGroup>

      <ListGroup title={t("avatar.habits.touch")} footer={t("avatar.habits.touchNote")}>
        {row("petting")}
        {row("squeeze")}
        {look.antenna.shown ? row("tug") : null}
      </ListGroup>

      <Card
        title={t("avatar.voice.title")}
        aside={t(`avatar.voice.${look.voiceLook ?? "none"}`)}
        note={t("avatar.voice.note")}
      >
        <RadioGrid
          legend={t("avatar.voice.title")}
          options={VOICE_CHOICES}
          value={look.voiceLook ?? "none"}
          onChange={(choice) => {
            onLook({ ...look, voiceLook: choice === "none" ? null : choice });
            onVoice();
          }}
          label={(choice) => t(`avatar.voice.${choice}`)}
          render={(choice, selected) => (
            <View
              testID={`voice-look-${choice}`}
              className={`size-11 items-center justify-center rounded-full border-2 ${selected ? "border-accent" : "border-transparent"}`}
            >
              {choice === "none" ? (
                <View className="size-8 rounded-full border border-dashed border-line-strong" />
              ) : (
                <ColourWheel colours={VOICE_COLORS[choice].dark} size={32} />
              )}
            </View>
          )}
        />
      </Card>
    </>
  );
}
