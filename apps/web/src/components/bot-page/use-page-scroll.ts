import { useEffect, useRef, useState } from "react";

import { followScroll, scrolledBy, useScrollRoot, viewTop } from "@/components/shell/scroll-root";

/**
 * Where the page stands under its bar: `scrolled` once anything is under it, `under` once the
 * element `title` points at (the large title) has gone under it too.
 */
export function usePageScroll<T extends HTMLElement>(barHeight = 52) {
  const root = useScrollRoot();
  const title = useRef<T>(null);
  const [scrolled, setScrolled] = useState(false);
  const [under, setUnder] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      setScrolled(scrolledBy(root) > 8);
      const box = title.current?.getBoundingClientRect();
      setUnder(box ? box.bottom - viewTop(root) < barHeight : false);
    };
    onScroll();
    return followScroll(root, onScroll);
  }, [root, barHeight]);
  return { title, scrolled, under };
}
