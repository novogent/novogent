import { headPaint, type ShapeSettingId } from "@novogent/avatar";
import { useTranslation } from "@novogent/i18n";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Text } from "@novogent/ui-native/components/text";

import { ColourEntry } from "@/components/colour-entry";

import {
  Card,
  isEyeSetting,
  type LookProps,
  ResetLink,
  ShapeSliders,
  withoutSettings,
} from "./parts";

type EyeChoice = "auto" | "through" | "own";

/** The eyes: their colour, the corners of their lids, and where they sit. */
export function FaceSection({
  hue,
  look,
  onLook,
  fixedEyes,
}: LookProps & {
  /** The skin paints its own eyes, which take no other colour. */
  fixedEyes: boolean;
}) {
  const { t } = useTranslation();
  const own = look.eyeColor !== null && look.eyeColor !== "transparent";
  const choice: EyeChoice = own ? "own" : look.eyeColor ? "through" : "auto";
  const usual = headPaint(look.color, hue).eyes;
  const choose = (next: EyeChoice) =>
    onLook({
      ...look,
      eyeColor: next === "auto" ? null : next === "through" ? "transparent" : usual,
    });
  return (
    <>
      <Card title={t("avatar.face.eyeColour")}>
        {fixedEyes ? (
          <Text size="subhead" tone="ink-2">
            {t("avatar.face.eyeColourFixed")}
          </Text>
        ) : (
          <>
            <Segmented
              legend={t("avatar.face.eyeColour")}
              value={choice}
              options={(["auto", "through", "own"] as const).map((value) => ({
                value,
                label: t(`avatar.face.${value}`),
              }))}
              onChange={choose}
            />
            {own ? (
              <ColourEntry
                colour={look.eyeColor ?? usual}
                chosen
                onPick={(eyeColor) => onLook({ ...look, eyeColor })}
              />
            ) : null}
          </>
        )}
      </Card>

      <Card title={t("avatar.face.lids")}>
        <Segmented
          legend={t("avatar.face.lids")}
          value={look.eyeStyle}
          options={(["round", "sharp"] as const).map((value) => ({
            value,
            label: t(`avatar.face.${value}`),
          }))}
          onChange={(eyeStyle) => onLook({ ...look, eyeStyle })}
        />
      </Card>

      <Card
        title={t("avatar.face.place")}
        aside={
          Object.keys(look.tune).some((id) => isEyeSetting(id as ShapeSettingId)) ? (
            <ResetLink
              name="reset-eyes"
              label={t("avatar.shape.reset")}
              onReset={() => onLook(withoutSettings(look, isEyeSetting))}
            />
          ) : null
        }
      >
        <ShapeSliders look={look} onLook={onLook} settings={isEyeSetting} />
      </Card>
    </>
  );
}
