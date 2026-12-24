import { setStringAsync } from "expo-clipboard";
import { useCallback, useEffect, useRef, useState } from "react";

/** Puts text on the phone's clipboard; `copied` is true for a moment after it worked. */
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
    if (!(await setStringAsync(text))) return false;
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1600);
    return true;
  }, []);
  return { copied, copy };
}
