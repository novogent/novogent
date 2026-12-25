import { useEffect, useState } from "react";

/**
 * State that outlives its component while the app is open, under `key` in `kept`. A long list takes
 * a row out of the tree once it is scrolled away, and what the person entered in it would go too.
 */
export function useKeptState<T>(kept: Map<string, T>, key: string, initial: T) {
  const [value, setValue] = useState<T>(() => kept.get(key) ?? initial);
  useEffect(() => {
    kept.set(key, value);
  }, [kept, key, value]);
  return [value, setValue] as const;
}
