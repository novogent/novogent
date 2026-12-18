import { useEffect, useState } from "react";

import { followScroll, scrolledBy, useScrollRoot } from "@/components/shell/scroll-root";

/**
 * Whether the page has scrolled past `threshold` px, in the window or the frame's content card: a
 * bar takes the ground once content is under it.
 */
export function useScrolled(threshold: number): boolean {
  const root = useScrollRoot();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(scrolledBy(root) > threshold);
    onScroll();
    return followScroll(root, onScroll);
  }, [root, threshold]);
  return scrolled;
}
