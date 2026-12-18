import { useCallback, useEffect, useRef, useState } from "react";

/** Puts text on the clipboard; `copied` is true for a moment after it worked. */
export function useCopy() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const copy = useCallback(async (text: string) => {
    const ok = await copyText(text);
    if (!ok) return false;
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1600);
    return true;
  }, []);
  return { copied, copy };
}

/** The clipboard API where the page is a secure context, else a selected hidden field. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.append(field);
    field.select();
    // A fallback for pages served over plain http, where the clipboard API is missing.
    const ok = document.execCommand("copy");
    field.remove();
    return ok;
  }
}
