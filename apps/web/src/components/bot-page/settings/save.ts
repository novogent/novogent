import { useSettingSave } from "@novogent/core/queries";
import { toast } from "sonner";

/** Saves one setting of a Bot, says when it starts, and takes it back from the receipt. */
export const useSaveSetting = (botId: string) =>
  useSettingSave(botId, ({ text, note, undo }) =>
    toast(text, {
      description: note,
      action: undo ? { label: undo.label, onClick: undo.onPress } : undefined,
    }),
  );
