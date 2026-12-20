import { headPaint, type ShapeSettingId } from "@novogent/avatar";
import { useTranslation } from "@novogent/i18n";
import { Segmented } from "@novogent/ui/components/segmented";

import { ColourEntry } from "@/components/colour-entry";
import { useAvatarEngine } from "@/lib/avatar-engine";

import {
  Card,
  isEyeSetting,
  ResetLink,
  ShapeSliders,
  withoutSettings,
  type LookProps,
} from "./parts";

type EyeChoice = "auto" | "through" | "own";

/** The eyes: their colour, the corners of their lids, and where they sit. */
export function FaceSection({ hue, look, onLook }: LookProps) {
  const { t } = useTranslation();
  const { engine } = useAvatarEngine();
  const fixed = look.skin !== null && engine?.takesEyeColor(look.skin) === false;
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
        {() =>
          fixed ? (
            <p className="text-subhead text-pretty text-ink-2">{t("avatar.face.eyeColourFixed")}</p>
          ) : (
            <>
              <Segmented
                legend={t("avatar.face.eyeColour")}
                value={choice}
                options={(["auto", "through", "own"] as const).map((value) => {
                  const name = t(`avatar.face.${value}`);
                  return { value, label: name, name };
                })}
                onChange={choose}
              />
              {own ? (
                <div className="mt-2">
                  <ColourEntry
                    colour={look.eyeColor ?? usual}
                    chosen
                    onPick={(eyeColor) => onLook({ ...look, eyeColor })}
                  />
                </div>
              ) : null}
            </>
          )
        }
      </Card>

      <Card title={t("avatar.face.lids")}>
        {() => (
          <Segmented
            legend={t("avatar.face.lids")}
            value={look.eyeStyle}
            options={(["round", "sharp"] as const).map((value) => {
              const name = t(`avatar.face.${value}`);
              return { value, label: name, name };
            })}
            onChange={(eyeStyle) => onLook({ ...look, eyeStyle })}
          />
        )}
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
        {() => (
          <div className="space-y-1">
            <ShapeSliders look={look} onLook={onLook} settings={isEyeSetting} />
          </div>
        )}
      </Card>
    </>
  );
}
