import type { Topic } from "@novogent/api/schemas/topics";
import { usePinOrder } from "@novogent/core/queries";
import type { ReactNode } from "react";

import { DragArea, useSortItem } from "@/lib/drag";

// Pinned topics dragged into the person's own order. Only a pointer drags: a topic's menu moves it
// up or down for the keyboard and a finger (WCAG 2.5.7).

const TOPIC = "topic";

/** Lets the pinned topics of a list be dragged; `shown` is the list as drawn, pinned ones first. */
export function TopicDrag({
  botId,
  shown,
  children,
}: {
  botId: string;
  shown: readonly Topic[];
  children: ReactNode;
}) {
  const order = usePinOrder(botId);
  return (
    <DragArea
      touch="off"
      onDrop={(drop) => {
        const target = drop.sorted && shown[drop.sorted.to];
        if (target?.pinned && target.id !== drop.id) order.place(drop.id, target.id);
      }}
    >
      {children}
    </DragArea>
  );
}

/** A topic's row in a `TopicDrag`; only a `movable` one is dragged or makes room. */
export function useTopicSort<E extends HTMLElement>(topic: Topic, index: number, movable: boolean) {
  return useSortItem<E>({
    id: topic.id,
    index,
    type: TOPIC,
    accept: movable ? [TOPIC] : [],
    fixed: !movable,
  });
}
