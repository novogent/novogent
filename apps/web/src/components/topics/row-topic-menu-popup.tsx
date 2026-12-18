import type { Topic } from "@novogent/api/schemas/topics";

import type { DeferredPopupProps } from "@/components/deferred-popup";
import { Menu, MenuContent, MenuTrigger } from "@/components/shell/menu";

import { TopicMenuItems } from "./topic-menu";

/** A topic's menu on its row in the list of Bots. */
export function RowTopicMenuPopup({
  botId,
  topic,
  onRename,
  trigger,
  open,
  onOpenChange,
}: DeferredPopupProps & { botId: string; topic: Topic; onRename: () => void }) {
  return (
    <Menu open={open} onOpenChange={onOpenChange}>
      <MenuTrigger {...trigger} />
      <MenuContent align="start">
        <TopicMenuItems botId={botId} topic={topic} onRename={onRename} />
      </MenuContent>
    </Menu>
  );
}
