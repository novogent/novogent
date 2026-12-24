import { LOOSE_PLACE, PINNED_PLACE, type RosterBlock, type RosterRow } from "@novogent/core";
import type { ReactNode } from "react";

import { useShell } from "@/components/shell/shell-context";
import { DragArea, useDragItem, useSortItem, type Dragging } from "@/lib/drag";

import { useSectionActions } from "./use-section-actions";

// The roster's blocks dragged into the person's order by their headers, and Bots dragged onto a
// block to file them there, or onto the pinned chats to pin them and off them to let them go. Only a pointer drags: a header's menu moves it up or down and a row's
// menu files a Bot (WCAG 2.5.7), and a held finger opens those menus, so touch starts no drag.

const BLOCK = "block";
const BOT = "bot";

/** The block a Bot is shown in, as its drag carries it: a section, no section or the pinned chats. */
const sectionOf = (blockId: string) => (blockId === LOOSE_PLACE ? null : blockId);

const draggedBot = (item: Pick<Dragging, "type" | "data"> | null) =>
  item?.type === BOT && typeof item.data.botId === "string"
    ? {
        botId: item.data.botId,
        sectionId: typeof item.data.sectionId === "string" ? item.data.sectionId : null,
      }
    : null;

/** Lets the roster's headers and Bots be dragged; `blocks` are the blocks as shown, in order. */
export function RosterDrag({
  blocks,
  onActive,
  children,
}: {
  blocks: RosterBlock[];
  onActive: (active: boolean) => void;
  children: ReactNode;
}) {
  const { layout, roster } = useShell();
  const actions = useSectionActions();
  return (
    <DragArea
      touch="off"
      onActive={onActive}
      onDrop={(drop) => {
        if (drop.type === BLOCK && drop.sorted) {
          const target = blocks[drop.sorted.to];
          if (drop.sorted.from !== drop.sorted.to && target)
            layout.move(drop.id, target.place ?? 0);
          return;
        }
        const bot = draggedBot(drop);
        if (!bot || !drop.target) return;
        const sectionId = sectionOf(drop.target.id);
        if (bot.sectionId === sectionId) return;
        if (sectionId === PINNED_PLACE) return layout.setPinned(bot.botId, true);
        if (bot.sectionId === PINNED_PLACE) layout.setPinned(bot.botId, false);
        const filed = roster.rows.find((row) => row.id === bot.botId)?.sectionId ?? null;
        if (filed !== sectionId && roster.canSort) void actions.file([bot.botId], sectionId);
      }}
    >
      {children}
    </DragArea>
  );
}

/**
 * A block in the roster's order, dragged by its header. A Bot from another block can be dropped on
 * it; `takesBot` says one would land here now.
 */
export function useBlockSort(block: RosterBlock, index: number) {
  const sort = useSortItem<HTMLLIElement>({
    id: block.id,
    index,
    type: BLOCK,
    accept: [BLOCK, BOT],
    fixed: !block.header || block.id === PINNED_PLACE,
  });
  const { roster } = useShell();
  const bot = draggedBot(sort.dragging);
  // Only pinning is everyone's own; the sections are the company's.
  const allowed = roster.canSort || block.id === PINNED_PLACE || bot?.sectionId === PINNED_PLACE;
  return {
    ...sort,
    takesBot: sort.over && allowed && bot !== null && bot.sectionId !== sectionOf(block.id),
  };
}

/** A Bot's row in the block of `sectionId`, dragged onto another block to file it there. */
export function useBotDrag(row: RosterRow, sectionId: string | null, enabled: boolean) {
  return useDragItem<HTMLLIElement>({
    // Draggables share one set of ids with the blocks, and a section's id may match a Bot's.
    id: `bot:${row.id}`,
    type: BOT,
    data: { botId: row.id, sectionId },
    disabled: !enabled,
  });
}
