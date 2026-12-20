import { AVATAR_SKIN_SERIES, seriesOf, type AvatarSkinSeriesId } from "@novogent/avatar";
import { hueName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { BOT_HUES, hexHue, hueHex } from "@novogent/tokens";
import { Select } from "@novogent/ui/components/select";
import { useEffect, useMemo, useState } from "react";

import { BotFace } from "@/components/bot-face";
import { ColourEntry } from "@/components/colour-entry";
import { RadioGrid } from "@/components/radio-grid";

import { Card, type LookProps } from "./parts";

/** What the head is covered in: one colour, or a skin out of one series at a time. */
export function SkinSection({ botId, hue, look, onLook }: LookProps) {
  const { t } = useTranslation();
  const names = useMemo(
    () => new Map<string, string>(Object.entries(t("avatar.skins", { returnObjects: true }))),
    [t],
  );
  const own = look.skin ? seriesOf(look.skin) : null;
  const [series, setSeries] = useState<AvatarSkinSeriesId>(own ?? "glaze");
  // A shuffle or an undo can bring a skin out of another series.
  useEffect(() => {
    if (own) setSeries(own);
  }, [own]);
  const skins = AVATAR_SKIN_SERIES.find(({ id }) => id === series)?.skins ?? [];
  const wearing = (skin: string | null) => ({ ...look, skin, color: null });

  return (
    <>
      <Card title={t("avatar.skin.plain")} note={t("avatar.skin.plainNote")}>
        {(titleId) => (
          <>
            <RadioGrid
              labelledBy={titleId}
              className="grid grid-cols-6 justify-items-center gap-y-1"
              options={BOT_HUES}
              // A skin or a colour of its own checks no palette hue.
              value={look.skin || look.color ? -1 : hue}
              onChange={(next) => onLook({ ...look, skin: null, color: null }, next)}
              label={(option) => t(`botEditor.colours.${hueName(option)}`)}
              render={(option, selected) => (
                <span className="relative grid size-11 place-items-center">
                  <span
                    aria-hidden
                    className={`absolute inset-1 rounded-full border-2 border-accent transition-[opacity,transform] duration-300 ease-out ${selected ? "scale-100 opacity-100" : "scale-75 opacity-0"}`}
                  />
                  <span
                    aria-hidden
                    className="size-7 rounded-full"
                    style={{ background: hueHex(option) }}
                  />
                </span>
              )}
            />
            <ColourEntry
              colour={look.color ?? hueHex(hue)}
              chosen={look.color !== null && !look.skin}
              onPick={(color) => onLook({ ...look, skin: null, color }, hexHue(color) ?? hue)}
            />
          </>
        )}
      </Card>

      <Card title={t("avatar.skin.series")} aside={look.skin ? names.get(look.skin) : null}>
        {(titleId) => (
          <>
            <Select
              name="skin-series"
              aria-label={t("avatar.skin.series")}
              options={AVATAR_SKIN_SERIES.map(({ id, skins: [first = null] }) => ({
                value: id,
                label: t(`avatar.series.${id}`),
                lead: <BotFace botId={botId} size={24} still look={wearing(first)} />,
              }))}
              value={series}
              onValueChange={setSeries}
            />
            <RadioGrid
              key={series}
              labelledBy={titleId}
              className="mt-3 grid grid-cols-5 gap-1.5"
              itemClassName="pressable rounded-xl"
              options={skins}
              value={look.skin ?? ""}
              onChange={(skin) => onLook({ ...look, skin })}
              label={(skin) => names.get(skin) ?? skin}
              render={(skin, selected) => (
                <span
                  data-skin-option={skin}
                  className={`grid aspect-square place-items-center rounded-xl transition-colors duration-200 ${selected ? "bg-accent-soft ring-2 ring-accent" : "bg-fill-1"}`}
                >
                  <BotFace botId={botId} size={44} still look={wearing(skin)} />
                </span>
              )}
            />
          </>
        )}
      </Card>
    </>
  );
}
