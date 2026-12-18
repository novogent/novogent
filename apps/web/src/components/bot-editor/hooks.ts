import { useEffect, useState } from "react";

/** Whether a media query matches, following it as the window changes. */
export function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const onChange = () => setMatches(list.matches);
    onChange();
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

/** Steps through `items` every `ms` while `active`; it holds still under reduced motion. */
export function useRotating<T>(items: readonly T[], ms: number, active: boolean): T | undefined {
  const reduce = useMedia("(prefers-reduced-motion: reduce)");
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!active || reduce || items.length < 2) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % items.length), ms);
    return () => clearInterval(timer);
  }, [items, ms, active, reduce]);
  return items[index % Math.max(1, items.length)];
}
