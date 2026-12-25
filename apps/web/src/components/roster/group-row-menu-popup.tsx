import { groupView } from "@novogent/api/schemas/group-id";
import { useTranslation } from "@novogent/i18n";
import { MessageSquareDot } from "lucide-react";

import type { DeferredPopupProps } from "@/components/deferred-popup";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/shell/menu";
import { useMarkUnread } from "@/components/shell/use-mark-unread";

/** A group row's menu, loaded on its first use. Its other actions stand in the group's own sheet. */
export function GroupRowMenuPopup({
  groupId,
  trigger,
  open,
  onOpenChange,
}: DeferredPopupProps & { groupId: string }) {
  const { t } = useTranslation();
  const markUnread = useMarkUnread();
  return (
    <Menu open={open} onOpenChange={onOpenChange}>
      <MenuTrigger {...trigger} />
      <MenuContent align="end">
        <MenuItem
          data-action="mark-unread"
          icon={<MessageSquareDot aria-hidden />}
          onClick={() => markUnread(groupView(groupId))}
        >
          {t("roster.markUnread")}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
