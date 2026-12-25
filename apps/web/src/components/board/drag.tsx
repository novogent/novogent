import {
  boardColumnSchema,
  cardStatusSchema,
  type BoardCard,
  type BoardColumn,
  type CardStatus,
} from "@novogent/api/schemas/board";
import { cardMoves } from "@novogent/core";
import { columnTakes } from "@novogent/core/queries";
import type { ReactNode } from "react";

import { DragArea, useDragItem, useDropPlace, type Dragging } from "@/lib/drag";

// The board's cards dragged onto its columns. A card's menu is the keyboard's and a single tap's
// way to move it; the move's toast says what happened.

const statusOf = (item: Pick<Dragging, "data"> | null): CardStatus | null => {
  const parsed = cardStatusSchema.safeParse(item?.data.status);
  return parsed.success ? parsed.data : null;
};

/**
 * Lets the board's cards be dragged onto its columns; `onMove` gets each drop Hermes may take, and
 * `onActive` says when a drag starts and ends.
 */
export function BoardDrag({
  children,
  onMove,
  onHold,
  onActive,
}: {
  children: ReactNode;
  onMove: (id: string, to: BoardColumn) => void;
  /** A card was held and let go where it was, which only a finger does. */
  onHold: (id: string) => void;
  onActive?: (active: boolean) => void;
}) {
  return (
    <DragArea
      onActive={onActive}
      onDrop={(drop) => {
        if (drop.still) {
          onHold(drop.id);
          return;
        }
        const status = statusOf(drop);
        const to = boardColumnSchema.safeParse(drop.target?.id);
        if (status && to.success && columnTakes(status, to.data)) onMove(drop.id, to.data);
      }}
    >
      {children}
    </DragArea>
  );
}

/** A card that can be dragged; its link ignores the click that ends a drag. */
export function useCardDrag({ id, status, transferTo }: BoardCard, off = false) {
  return useDragItem<HTMLLIElement>({
    id,
    type: "card",
    data: { status },
    disabled: off || !!transferTo || cardMoves(status).length === 0,
  });
}

/**
 * A column a card can be dropped on. While a card is dragged, `takes` says whether Hermes would take
 * it here and `over` whether it would land here now.
 */
export function useColumnDrop(column: BoardColumn) {
  const drop = useDropPlace({
    id: column,
    // A refused column must still catch the pointer. Otherwise a wide card can land
    // on a neighbouring column it overlaps. BoardDrag checks the move on release.
    accept: (item) => item.type === "card",
  });
  const status = statusOf(drop.dragging);
  const allowed = status !== null && columnTakes(status, column);
  return {
    ref: drop.ref,
    dragging: drop.dragging !== null,
    takes: allowed,
    over: allowed && drop.over,
  };
}
