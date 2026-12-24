import { useApi, useSettingSave } from "@novogent/core/queries";

/** Saves one setting of a Bot, says when it starts, and takes it back from the receipt. */
export function useSaveSetting(botId: string) {
  const { tell } = useApi();
  return useSettingSave(botId, ({ text, note, undo }) =>
    tell({ text: `${text}\n${note}`, ...(undo ? { action: undo } : {}) }),
  );
}
