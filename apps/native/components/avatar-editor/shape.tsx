import {
  ANTENNA_BOUNCE,
  ANTENNA_SIZE,
  AVATAR_SHAPES,
  type AvatarShape,
  type ShapeSettingId,
  withShape,
} from "@novogent/avatar";
import { useTranslation } from "@novogent/i18n";
import { ListGroup } from "@novogent/ui-native/components/list";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Slider } from "@novogent/ui-native/components/slider";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { RadioGrid } from "@/components/radio-grid";

import {
  Card,
  isEyeSetting,
  type LookProps,
  ResetLink,
  ShapeSliders,
  ToggleRow,
  withoutSettings,
} from "./parts";

/** The square a face to choose stands on. */
export const faceBox = (selected: boolean) =>
  `size-14 items-center justify-center rounded-xl border-2 ${selected ? "border-accent bg-accent-soft" : "border-transparent bg-fill-1"}`;

/** The head: which shape, flat or in 3D, the settings that shape has, and its antenna. */
export function ShapeSection({ botId, hue, look, onLook }: LookProps) {
  const { t } = useTranslation();
  const deep = look.view === "3d";
  const own = (id: ShapeSettingId) => !isEyeSetting(id) && (id !== "depth" || deep);
  const { antenna } = look;
  return (
    <>
      <Card title={t("avatar.shape.pick")} aside={t(`avatar.shapes.${look.shape}`)}>
        <RadioGrid<AvatarShape>
          legend={t("avatar.shape.pick")}
          options={AVATAR_SHAPES}
          value={look.shape}
          onChange={(shape) => onLook(withShape(look, shape))}
          label={(shape) => t(`avatar.shapes.${shape}`)}
          render={(shape, selected) => (
            <View testID={`shape-option-${shape}`} className={faceBox(selected)}>
              <BotFace
                botId={botId}
                hue={hue}
                size={40}
                still
                look={{ ...look, shape, tune: {} }}
              />
            </View>
          )}
        />
        <Segmented
          legend={t("avatar.shape.depth")}
          value={look.view}
          options={(["2d", "3d"] as const).map((view) => ({
            value: view,
            label: t(view === "3d" ? "avatar.shape.deep" : "avatar.shape.flat"),
          }))}
          onChange={(view) => onLook({ ...look, view })}
        />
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
        <ShapeSliders look={look} onLook={onLook} settings={own} />
      </Card>

      <ListGroup title={t("avatar.antenna.title")}>
        <ToggleRow
          name="antenna"
          label={t("avatar.antenna.shown")}
          checked={antenna.shown}
          onChange={(shown) => onLook({ ...look, antenna: { ...antenna, shown } })}
        />
        {antenna.shown ? (
          <View className="gap-3 p-3">
            <Slider
              testID="antenna-size"
              label={t("avatar.antenna.size")}
              {...ANTENNA_SIZE}
              value={antenna.size}
              onChange={(size) => onLook({ ...look, antenna: { ...antenna, size } })}
            />
            <Slider
              testID="antenna-bounce"
              label={t("avatar.antenna.bounce")}
              {...ANTENNA_BOUNCE}
              value={antenna.bounce}
              onChange={(bounce) => onLook({ ...look, antenna: { ...antenna, bounce } })}
            />
          </View>
        ) : null}
      </ListGroup>
    </>
  );
}
