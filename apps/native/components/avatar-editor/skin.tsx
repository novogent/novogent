import { AVATAR_SKIN_SERIES, type AvatarSkinSeriesId, seriesOf } from "@novogent/avatar";
import { hueName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { BOT_HUES, hexHue, hueHex } from "@novogent/tokens";
import { Select } from "@novogent/ui-native/components/select";
import { useMemo, useState } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { ColourEntry } from "@/components/colour-entry";
import { RadioGrid } from "@/components/radio-grid";

import { Card, type LookProps } from "./parts";
import { faceBox } from "./shape";

/** What the head is covered in: one colour, or a skin out of one series at a time. */
export function SkinSection({ botId, hue, look, onLook }: LookProps) {
  const { t } = useTranslation();
  const names = useMemo(
    () => new Map<string, string>(Object.entries(t("avatar.skins", { returnObjects: true }))),
    [t],
  );
  const own = look.skin ? seriesOf(look.skin) : null;
  const [series, setSeries] = useState<AvatarSkinSeriesId>(own ?? "glaze");
  const [followed, setFollowed] = useState(own);
  // A shuffle or an undo can bring a skin out of another series.
  if (own !== followed) {
    setFollowed(own);
    if (own) setSeries(own);
  }
  const skins = AVATAR_SKIN_SERIES.find(({ id }) => id === series)?.skins ?? [];
  const wearing = (skin: string | null) => ({ ...look, skin, color: null });

  return (
    <>
      <Card title={t("avatar.skin.plain")} note={t("avatar.skin.plainNote")}>
        <RadioGrid
          legend={t("avatar.skin.plain")}
          options={BOT_HUES}
          // A skin or a colour of its own checks no palette hue.
          value={look.skin || look.color ? -1 : hue}
          onChange={(next) => onLook({ ...look, skin: null, color: null }, next)}
          label={(option) => t(`botEditor.colours.${hueName(option)}`)}
          render={(option, selected) => (
            <View
              className={`size-10 items-center justify-center rounded-full border-2 ${selected ? "border-accent" : "border-transparent"}`}
            >
              <View style={{ backgroundColor: hueHex(option) }} className="size-7 rounded-full" />
            </View>
          )}
        />
        <ColourEntry
          colour={look.color ?? hueHex(hue)}
          chosen={look.color !== null && !look.skin}
          onPick={(color) => onLook({ ...look, skin: null, color }, hexHue(color) ?? hue)}
        />
      </Card>

      <Card title={t("avatar.skin.series")} aside={look.skin ? names.get(look.skin) : null}>
        <Select
          testID="skin-series"
          label={t("avatar.skin.series")}
          options={AVATAR_SKIN_SERIES.map(({ id, skins: [first = null] }) => ({
            value: id,
            label: t(`avatar.series.${id}`),
            art: <BotFace botId={botId} size={28} still look={wearing(first)} />,
          }))}
          value={series}
          onChange={setSeries}
        />
        <RadioGrid
          key={series}
          legend={t(`avatar.series.${series}`)}
          options={skins}
          value={look.skin ?? ""}
          onChange={(skin) => onLook({ ...look, skin })}
          label={(skin) => names.get(skin) ?? skin}
          render={(skin, selected) => (
            <View testID={`skin-option-${skin}`} className={faceBox(selected)}>
              <BotFace botId={botId} size={40} still look={wearing(skin)} />
            </View>
          )}
        />
      </Card>
    </>
  );
}
