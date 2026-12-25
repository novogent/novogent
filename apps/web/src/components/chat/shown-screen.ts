import { screenPictureName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { asideWindow, onPicture, showScreen } from "@/lib/desktop";

/** How long a picture waits for the next message box after the one that held it went away. */
const WAITS_MS = 60_000;

/** The pictures that go along when the person changes the chat before sending. */
const travelling = new WeakSet<File>();
const boxes = new Set<(file: File) => boolean>();
let waiting: File | null = null;
let forget: ReturnType<typeof setTimeout> | undefined;

/** Gives the picture to the first message box that takes it, else keeps it for the next one. */
function offer(file: File): void {
  for (const take of boxes) if (take(file)) return;
  waiting = file;
}

// The browser's own copy: what the shell hands over may sit in memory a File does not take.
const fileOf = (png: Uint8Array): File =>
  new File([new Uint8Array(png)], screenPictureName(new Date()), { type: "image/png" });

onPicture?.((png) => {
  const file = fileOf(png);
  travelling.add(file);
  clearTimeout(forget);
  offer(file);
});

/**
 * The desktop app's pictures of the screen in a chat's message box: `add` gets the one the button or
 * the system shortcut took, and one still unsent goes along to the next chat the person opens.
 * Returns what the button does, or null where the app cannot show the screen.
 */
export function useShownScreen({
  add,
  held,
  open,
  shortcut = true,
}: {
  add: (files: File[]) => void;
  /** The files in the box now. */
  held: readonly File[];
  /** The box takes files. */
  open: boolean;
  /** The box also takes what the shortcut took. */
  shortcut?: boolean;
}): (() => void) | null {
  const { t } = useTranslation();
  const now = useRef({ add, held });
  useEffect(() => {
    now.current = { add, held };
  });

  useEffect(() => {
    if (!open || !shortcut) return;
    const take = (file: File) => {
      now.current.add([file]);
      return true;
    };
    boxes.add(take);
    if (waiting) {
      clearTimeout(forget);
      take(waiting);
      waiting = null;
    }
    return () => void boxes.delete(take);
  }, [open, shortcut]);

  useEffect(
    () => () => {
      const left = now.current.held.find((file) => travelling.has(file));
      if (!left) return;
      offer(left);
      forget = setTimeout(() => {
        waiting = null;
      }, WAITS_MS);
    },
    [],
  );

  if (!showScreen) return null;
  const ask = showScreen;
  return () =>
    void ask().then(
      (answer) => {
        if (answer.ok) {
          const file = fileOf(answer.png);
          if (asideWindow?.kind === "quick" && shortcut) travelling.add(file);
          now.current.add([file]);
        } else if (answer.problem !== "cancelled") {
          toast.error(t(`desktop.screen.${answer.problem}`));
        }
      },
      () => toast.error(t("desktop.screen.failed")),
    );
}
