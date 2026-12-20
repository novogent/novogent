// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
export interface SkinSeries {
  id: string;
  /** Skin ids in the order they are shown. */
  skins: readonly string[];
}

const series = <Id extends string>(id: Id, number: number, skins: number | readonly number[]) => ({
  id,
  skins: (typeof skins === "number" ? Array.from({ length: skins }, (_, i) => i + 1) : skins).map(
    (place) => String(number * 100 + place),
  ),
});
const without = (count: number, retired: number) =>
  Array.from({ length: count }, (_, i) => i + 1).filter((place) => place !== retired);

/**
 * Every skin a head can wear, by series. A skin's id is permanent: its series' number and two
 * digits. A new skin takes the next free number of its series, and a removed one's is not reused.
 */
export const AVATAR_SKIN_SERIES = [
  series("glaze", 1, 6),
  series("ice", 2, 6),
  series("gummy", 3, 12),
  series("candy", 4, 6),
  series("acrylic", 5, 12),
  series("jelly", 6, 16),
  series("gradient", 7, 12),
  series("frosted", 8, 6),
  series("metal", 9, 30),
  series("gem", 10, 12),
  series("wood", 11, 6),
  series("ball", 12, 10),
  series("gloss", 13, 5),
  series("fabric", 14, without(12, 10)),
  // Each fruit sits beside its variants.
  series(
    "food",
    15,
    [4, 13, 5, 14, 3, 8, 15, 7, 16, 17, 18, 19, 6, 20, 21, 22, 23, 24, 25, 26, 1, 2, 9, 10, 11, 12],
  ),
  series("nature", 16, 12),
  series("pattern", 17, without(17, 10)),
  series("crystal", 18, 10),
  series("terminal", 19, 24),
  series("pets", 21, 14),
  series("smoky", 22, 7),
  series("mirror", 23, 9),
] as const satisfies readonly SkinSeries[];
export type AvatarSkinSeriesId = (typeof AVATAR_SKIN_SERIES)[number]["id"];

export const AVATAR_SKINS: readonly string[] = AVATAR_SKIN_SERIES.flatMap(({ skins }) => skins);

/** The series a skin belongs to; null for an id no skin has. */
export const seriesOf = (skin: string): AvatarSkinSeriesId | null =>
  AVATAR_SKIN_SERIES.find(({ skins }) => skins.includes(skin))?.id ?? null;
