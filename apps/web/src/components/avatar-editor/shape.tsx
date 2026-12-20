import {
  ANTENNA_BOUNCE,
  ANTENNA_SIZE,
  AVATAR_SHAPES,
  wearsAntenna,
  withShape,
  type AvatarShape,
  type ShapeSettingId,
} from "@novogent/avatar";
import { useTranslation } from "@novogent/i18n";
import { Segmented } from "@novogent/ui/components/segmented";
import { Slider } from "@novogent/ui/components/slider";

import { BotFace } from "@/components/bot-face";
import { RadioGrid } from "@/components/radio-grid";

import { Card, isEyeSetting, ResetLink, ShapeSliders, ToggleRow, withoutSettings } from "./parts";
import type { LookProps } from "./parts";

/** The head: which shape, flat or in 3D, the settings that shape has, and its antenna. */
export function ShapeSection({ botId, hue, look, onLook }: LookProps) {
  const { t } = useTranslation();
  const deep = look.view === "3d";
  const own = (id: ShapeSettingId) => !isEyeSetting(id) && (id !== "depth" || deep);
  const { antenna } = look;
  return (
    <>
      <Card title={t("avatar.shape.pick")} aside={t(`avatar.shapes.${look.shape}`)}>
        {(titleId) => (
          <>
            <RadioGrid<AvatarShape>
              labelledBy={titleId}
              className="grid grid-cols-5 gap-1.5"
              itemClassName="pressable rounded-xl"
              options={AVATAR_SHAPES}
              value={look.shape}
              onChange={(shape) => onLook(withShape(look, shape))}
              label={(shape) => t(`avatar.shapes.${shape}`)}
              render={(shape, selected) => (
                <span
                  data-shape-option={shape}
                  className={`grid aspect-square place-items-center rounded-xl transition-colors duration-200 ${selected ? "bg-accent-soft ring-2 ring-accent" : "bg-fill-1"}`}
                >
                  <BotFace
                    botId={botId}
                    hue={hue}
                    size={44}
                    still
                    look={{ ...look, shape, tune: {} }}
                  />
                </span>
              )}
            />
            <Segmented
              legend={t("avatar.shape.depth")}
              className="mt-3"
              value={look.view}
              options={(["2d", "3d"] as const).map((view) => {
                const name = t(view === "3d" ? "avatar.shape.deep" : "avatar.shape.flat");
                return { value: view, label: name, name };
              })}
              onChange={(view) => onLook({ ...look, view })}
            />
          </>
        )}
      </Card>

      <Card
        title={t("avatar.shape.adjust")}
        aside={
          Object.keys(look.tune).some((id) => own(id as ShapeSettingId)) ? (
            <ResetLink
              name="reset-shape"
              label={t("avatar.shape.reset")}
              onReset={() => onLook(withoutSettings(look, own))}
            />
          ) : null
        }
      >
        {() => (
          <div className="space-y-1">
            <ShapeSliders look={look} onLook={onLook} settings={own} />
          </div>
        )}
      </Card>

      {wearsAntenna(look.shape) ? (
        <Card title={t("avatar.antenna.title")}>
          {() => (
            <div className="space-y-1">
              <ToggleRow
                name="antenna"
                label={t("avatar.antenna.shown")}
                checked={antenna.shown}
                onChange={(shown) => onLook({ ...look, antenna: { ...antenna, shown } })}
              />
              {antenna.shown ? (
                <>
                  <Slider
                    name="antennaSize"
                    label={t("avatar.antenna.size")}
                    {...ANTENNA_SIZE}
                    value={antenna.size}
                    onChange={(size) => onLook({ ...look, antenna: { ...antenna, size } })}
                  />
                  <Slider
                    name="antennaBounce"
                    label={t("avatar.antenna.bounce")}
                    {...ANTENNA_BOUNCE}
                    value={antenna.bounce}
                    onChange={(bounce) => onLook({ ...look, antenna: { ...antenna, bounce } })}
                  />
                </>
              ) : null}
            </div>
          )}
        </Card>
      ) : null}
    </>
  );
}
