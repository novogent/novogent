import { type HomeChoiceState, type ImportProgress, useBotFile } from "@novogent/core/queries";
import { useNavigate } from "@tanstack/react-router";
import { useRef } from "react";
import { toast } from "sonner";

import { client } from "@/utils/orpc";

import { ArrivalSheet } from "./arrival-review";

const TOAST = {
  working: toast.loading,
  done: toast.success,
  failed: toast.error,
} as const;

/** One toast that follows the file from its reading to the Bot it brought. */
function say(progress: ImportProgress): void {
  const id = "bot-import";
  if (progress) TOAST[progress.state](progress.text, { id });
  else toast.dismiss(id);
}

/**
 * Bringing in a Bot file exported from Novogent or Hermes, once the owner read it; the Bot's chat
 * opens when it is here.
 */
export function useImportBot(choice: HomeChoiceState) {
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const { busy, read, review, take, close } = useBotFile({
    client,
    choice,
    say,
    open: (botId) => void navigate({ to: "/bots/$botId", params: { botId } }),
  });

  return {
    busy,
    /** Opens the file picker; call it from a tap. */
    pick: () => input.current?.click(),
    /** Render once on the screen. */
    input: (
      <>
        <input
          key={choice.home}
          ref={input}
          disabled={!choice.available || busy}
          type="file"
          accept=".gz,.tgz,application/gzip,application/x-gzip"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void review(file);
          }}
        />
        <ArrivalSheet
          name={read?.file.name ?? ""}
          arrival={read?.arrival ?? null}
          onClose={close}
          onAccept={(digest) => void take(digest)}
        />
      </>
    ),
  };
}
