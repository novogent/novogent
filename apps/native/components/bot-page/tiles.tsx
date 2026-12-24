import type { Bot } from "@novogent/api/schemas/bots";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { useLargeText } from "@novogent/ui-native/large-text";
import {
  AlarmClock,
  BookMarked,
  KeyRound,
  LayoutGrid,
  type LucideIcon,
  MessageCircle,
  Monitor,
  Sparkles,
} from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { useAbilitiesTile } from "@/components/abilities/tile";
import { useComputerTile } from "@/components/computer/tile";
import { useConnectionsTile } from "@/components/connections/tile";
import { useMemoryTile } from "@/components/memory/tile";
import { useMessagingTile } from "@/components/messaging/tile";
import { BotNotificationsRow } from "@/components/notifications/bot-row";
import { usePasswordsTile } from "@/components/passwords/tile";
import { useRoutinesTile } from "@/components/routines/tile";
import { go } from "@/lib/go";

import { type BotNeed, useBotRights } from "./rights";

/** Where one quick action stands, from its feature's own data. */
export interface BotTileView {
  label: string;
  /** "2 on", "Empty", "Off"; undefined while that is loading. */
  note?: string;
  /** Switched on and working: a small green light on the icon. */
  live?: boolean;
}

/**
 * One quick action on a Bot's page, which opens the Bot's page of the same `id`. `useView` reads
 * the label and status note from the feature's own queries (it runs as a hook, once per tile).
 */
export interface BotTile {
  id: string;
  /** What the person must hold for the screen it opens; without it the tile is not there. */
  need: BotNeed;
  icon: LucideIcon;
  useView: (bot: Bot) => BotTileView;
}

/** The Bot page's quick actions, in the order they show. Add a tile only for a screen that exists. */
export const BOT_TILES: readonly BotTile[] = [
  { id: "connections", need: "manage", icon: LayoutGrid, useView: useConnectionsTile },
  { id: "passwords", need: "manage", icon: KeyRound, useView: usePasswordsTile },
  { id: "memory", need: "owner", icon: BookMarked, useView: useMemoryTile },
  { id: "abilities", need: "manage", icon: Sparkles, useView: useAbilitiesTile },
  { id: "routines", need: "assign", icon: AlarmClock, useView: useRoutinesTile },
  { id: "messaging", need: "manage", icon: MessageCircle, useView: useMessagingTile },
  { id: "computer", need: "message", icon: Monitor, useView: useComputerTile },
];

/** From this width on, every tile fits one row with its longest label. */
const ONE_ROW = 592;

/**
 * The quick actions whose screens the person may open, in as few even rows of at most four as hold
 * them, a short last row centred; two to a row at the largest text sizes.
 */
export function BotTiles({ bot }: { bot: Bot }) {
  const { t } = useTranslation();
  const { may } = useBotRights(bot.id);
  const large = useLargeText();
  const [room, setRoom] = useState(0);
  const tiles = BOT_TILES.filter((tile) => may(tile.need));
  if (tiles.length === 0) return <BotNotificationsRow bot={bot} />;
  const perRow = large
    ? 2
    : room >= ONE_ROW
      ? tiles.length
      : Math.ceil(tiles.length / Math.ceil(tiles.length / 4));
  const rows = Array.from({ length: Math.ceil(tiles.length / perRow) }, (_, row) =>
    tiles.slice(row * perRow, (row + 1) * perRow),
  );
  return (
    <View className="gap-3">
      <View
        accessibilityLabel={t("botPage.tiles", { name: bot.name })}
        onLayout={(event) => setRoom(event.nativeEvent.layout.width)}
        className="-mx-1 gap-2"
      >
        {rows.map((row) => (
          <View key={row[0]?.id} className="flex-row justify-center">
            {row.map((tile) => (
              <View key={tile.id} className="px-1" style={{ width: `${100 / perRow}%` }}>
                <TileButton tile={tile} bot={bot} />
              </View>
            ))}
          </View>
        ))}
      </View>
      <BotNotificationsRow bot={bot} />
    </View>
  );
}

function TileButton({ tile, bot }: { tile: BotTile; bot: Bot }) {
  const view = tile.useView(bot);
  return (
    <Pressable
      testID={`tile-${tile.id}`}
      accessibilityLabel={[view.label, view.note].filter(Boolean).join(", ")}
      onPress={() => go(`/bots/${bot.id}/${tile.id}`)}
      className="items-center rounded-2xl bg-elevated px-1 pt-3.5 pb-3 shadow-card"
    >
      <View>
        <View className="size-8 items-center justify-center rounded-md bg-fill-1">
          <Icon icon={tile.icon} size={18} />
        </View>
        {view.live ? (
          <View className="absolute -end-0.5 -bottom-0.5 size-2.5 rounded-full bg-success" />
        ) : null}
      </View>
      <Text size="footnote" strong numberOfLines={1} className="mt-2 text-center">
        {view.label}
      </Text>
      <View className="min-h-4 justify-center">
        {view.note ? (
          <Text size="caption" tone="ink-2" numberOfLines={1} className="text-center">
            {view.note}
          </Text>
        ) : (
          <View className="h-2 w-10 rounded-full bg-fill-2" />
        )}
      </View>
    </Pressable>
  );
}
