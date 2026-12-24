import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { GitBranch } from "lucide-react-native";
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
      testID={`branch-${rowId}`}
      label={t("topics.branch")}
      icon={GitBranch}
      disabled={busy}
      onPress={() => {
        setBusy(true);
        void branch(rowId).finally(() => setBusy(false));
      }}
    />
  );
}
