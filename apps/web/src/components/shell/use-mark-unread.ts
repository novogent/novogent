import { conversationOnScreen } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useCallback } from "react";
import { toast } from "sonner";

import { useShell } from "./shell-context";

/**
 * Sets a conversation (a Bot's id, `topicView` or `groupView`) back to unread on every device. The
 * one on screen is left first, because opening it again is what takes the mark off.
 */
export function useMarkUnread(): (chat: string) => void {
  const { t } = useTranslation();
  const { markUnread } = useShell().roster;
  const navigate = useNavigate();
  const router = useRouter();
  return useCallback(
    (chat) => {
      const { pathname, searchStr } = router.state.location;
      void (async () => {
        if (conversationOnScreen(pathname, searchStr) === chat) await navigate({ to: "/" });
        await markUnread(chat);
      })().catch(() => toast.error(t("roster.unreadFailed")));
    },
    [markUnread, navigate, router, t],
  );
}
