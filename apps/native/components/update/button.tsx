import { useOwnersUpdate } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { ArrowDownToLine } from "lucide-react-native";
import { useState } from "react";

import { UpdateSheet } from "./sheet";

/**
 * The server's update, for an owner, while one can be installed or runs: a round button that opens
 * the update sheet. The app itself has none of its own; it takes its code from the server.
 */
export function UpdateButton() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const found = useOwnersUpdate();
  const version = found?.running?.version ?? (found?.waiting?.canInstall && found.waiting.version);
  // The sheet stays through the end of the update, which leaves nothing waiting.
  if (!version && !open) return null;
  return (
    <>
      {version ? (
        <IconButton
          testID="update-open"
          icon={ArrowDownToLine}
          label={t("desktop.updates.button", { version })}
          variant="raised"
          onPress={() => setOpen(true)}
        />
      ) : null}
      <UpdateSheet open={open} onOpenChange={setOpen} />
    </>
  );
}
