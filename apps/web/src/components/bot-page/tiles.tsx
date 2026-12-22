import type { Bot } from "@novogent/api/schemas/bots";
import { useTranslation } from "@novogent/i18n";
import { Skeleton } from "@novogent/ui/components/skeleton";
import { cn } from "@novogent/ui/lib/utils";
import { Link, type LinkComponentProps } from "@tanstack/react-router";
import {
  AlarmClock,
  BookMarked,
  KeyRound,
  LayoutGrid,
  MessageCircle,
  Monitor,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties } from "react";

import { useConnectionsTile } from "@/components/connections/tile";
import { usePasswordsTile } from "@/components/passwords/tile";
import { useAbilitiesTile } from "@/components/abilities/tile";
import { useMemoryTile } from "@/components/memory/tile";
import { useRoutinesTile } from "@/components/routines/tile";
import { useComputerTile } from "@/components/computer/tile";
import { useMessagingTile } from "@/components/messaging/tile";
import { BotNotificationsRow } from "@/components/notifications/bot-row";

import { useBotRights, type BotNeed } from "./rights";

/** Where one quick action stands, from its feature's own data. */
export interface BotTileView {
  label: string;
  /** "2 on", "Empty", "Off"; undefined while that is loading. */
  note?: string;
  /** Switched on and working: a small green light on the icon. */
  live?: boolean;
}

/**
 * One quick action on a Bot's page. Each feature that has a screen for a Bot adds one entry to
 * {@link BOT_TILES}: `link` names the screen, `useView` reads the label and status note from the
 * feature's own queries (it runs as a hook, once per tile).
 */
export interface BotTile {
  id: string;
  /** What the person must hold for the screen it opens; without it the tile is not there. */
  need: BotNeed;
  icon: LucideIcon;
  link: (botId: string) => LinkComponentProps;
  useView: (bot: Bot) => BotTileView;
}

/**
 * The Bot page's quick actions, in the order they show: one row when there is room, otherwise
 * even rows (see {@link PER_ROW}). Add a tile only for a screen that exists.
 */
export const BOT_TILES: readonly BotTile[] = [
  {
    id: "connections",
    need: "manage",
    icon: LayoutGrid,
    link: (botId) => ({ to: "/bots/$botId/connections", params: { botId } }),
    useView: useConnectionsTile,
  },
  {
    id: "passwords",
    need: "owner",
    icon: KeyRound,
    link: (botId) => ({ to: "/bots/$botId/passwords", params: { botId } }),
    useView: usePasswordsTile,
  },
  {
    id: "memory",
    need: "owner",
    icon: BookMarked,
    link: (botId) => ({ to: "/bots/$botId/memory", params: { botId } }),
    useView: useMemoryTile,
  },
  {
    id: "abilities",
    need: "manage",
    icon: Sparkles,
    link: (botId) => ({ to: "/bots/$botId/abilities", params: { botId } }),
    useView: useAbilitiesTile,
  },
  {
    id: "routines",
    need: "assign",
    icon: AlarmClock,
    link: (botId) => ({ to: "/bots/$botId/routines", params: { botId } }),
    useView: useRoutinesTile,
  },
  {
    id: "messaging",
    need: "manage",
    icon: MessageCircle,
    link: (botId) => ({ to: "/bots/$botId/messaging", params: { botId } }),
    useView: useMessagingTile,
  },
  {
    id: "computer",
    need: "message",
    icon: Monitor,
    link: (botId) => ({ to: "/bots/$botId/computer", params: { botId } }),
    useView: useComputerTile,
  },
];

/**
 * Tiles to a row while they do not fit one: as few rows of at most four as hold them all, filled
 * evenly, so no row holds a tile alone (seven: four and three). `short` counts those on a last row
 * that is not full; it starts half a tile in per missing tile.
 */
function rowsOf(count: number): { perRow: number; short: number } {
  const perRow = Math.ceil(count / Math.ceil(count / 4));
  return { perRow, short: count % perRow };
}

/**
 * The quick-action grid, with the tiles whose screens the person may open. Each tile spans two
 * half-tile tracks, so every tile has the same width and a short last row can sit centred. All
 * seven fit one row from a 37rem column, where the longest label (Turkish "Bağlantılar") still fits.
 */
export function BotTiles({ bot }: { bot: Bot }) {
  const { t } = useTranslation();
  const { may } = useBotRights(bot.id);
  const tiles = BOT_TILES.filter((tile) => may(tile.need));
  if (tiles.length === 0) return <BotNotificationsRow bot={bot} />;
  const { perRow, short } = rowsOf(tiles.length);
  return (
    <div className="space-y-2">
      <nav aria-label={t("botPage.tiles", { name: bot.name })} className="@container">
        <ul
          className="grid grid-cols-[repeat(var(--tracks),minmax(0,1fr))] gap-2 @min-[37rem]:grid-cols-[repeat(var(--all),minmax(0,1fr))]"
          style={
            {
              "--tracks": perRow * 2,
              "--all": tiles.length * 2,
              "--short-start": perRow - short + 1,
            } as CSSProperties
          }
        >
          {tiles.map((tile, index) => (
            <li
              key={tile.id}
              className={cn(
                "col-span-2 min-w-0",
                short > 0 &&
                  index === tiles.length - short &&
                  "col-start-(--short-start) @min-[37rem]:col-start-auto",
              )}
            >
              <Tile tile={tile} bot={bot} />
            </li>
          ))}
        </ul>
      </nav>
      <BotNotificationsRow bot={bot} />
    </div>
  );
}

function Tile({ tile, bot }: { tile: BotTile; bot: Bot }) {
  const view = tile.useView(bot);
  const Icon = tile.icon;
  return (
    <Link
      {...tile.link(bot.id)}
      className="pressable flex min-w-0 flex-col items-center card pt-3.5 pb-3 select-none hover:bg-elevated-hover active:bg-elevated-hover"
    >
      <span className="relative">
        <span className="grid size-8 place-items-center rounded-md bg-accent-soft text-accent">
          <Icon className="size-4.5" strokeWidth={2} aria-hidden />
        </span>
        {view.live ? (
          <span
            aria-hidden
            className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-success ring-2 ring-bg"
          />
        ) : null}
      </span>
      <span className="mt-2 max-w-full truncate text-footnote font-medium">
        {view.label}
        {view.note ? <span className="sr-only">, </span> : null}
      </span>
      <span className="mt-px flex h-4 max-w-full items-center justify-center">
        {view.note ? (
          <span key={view.note} className="block animate-fade truncate text-caption text-ink-2">
            {view.note}
          </span>
        ) : (
          <Skeleton className="h-2 w-10" />
        )}
      </span>
    </Link>
  );
}
