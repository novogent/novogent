import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { GitBranch } from "lucide-react";
import { createContext, useContext, useState } from "react";

/**
 * Continues the chat on screen in a new topic from the message with that stored row; only a Bot's
 * own chats provide it, so a group chat's messages offer nothing.
 */
export const BranchContext = createContext<((rowId: number) => Promise<void>) | null>(null);

/** The message action that continues the chat from this message in a new topic. */
export function BranchAction({ rowId }: { rowId: number }) {
  const { t } = useTranslation();
  const branch = useContext(BranchContext);
  const [busy, setBusy] = useState(false);
  if (!branch) return null;
  return (
    <IconButton
      label={t("topics.branch")}
      size="sm"
      data-branch={rowId}
      aria-busy={busy || undefined}
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void branch(rowId).finally(() => setBusy(false));
      }}
    >
      {busy ? <Spinner className="size-4" /> : <GitBranch aria-hidden />}
    </IconButton>
  );
}
