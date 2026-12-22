import type { PageFindings, PageProof } from "@novogent/api/schemas/pages";
import { pageWidth } from "@novogent/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { PageFrame } from "@/components/page-frame";
import { schemeTheme } from "@/lib/page-frame";

/** A reply's card on a phone 375 px wide, the narrowest a page is designed for. */
const PHONE_CARD = 343;
/** As tall as a page's card grows in a reply. */
const HEIGHT = 1200;
/** A page whose files from the web never finish loading is given up on, before the server does. */
const GIVE_UP_MS = 15_000;

/**
 * A Bot's page drawn out of sight, once in the light and once in the dark theme, as a phone shows it
 * in a reply. `onDone` gets what each measured, or fewer when a drawing never came to rest.
 */
export function PageDrawing({
  proof,
  onDone,
}: {
  proof: PageProof;
  onDone: (findings: PageFindings[]) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [themes] = useState(() => [schemeTheme("light"), schemeTheme("dark")] as const);
  const width = useMemo(() => Math.min(PHONE_CARD, pageWidth(proof.page) ?? PHONE_CARD), [proof]);
  const found = useRef(new Map<PageFindings["scheme"], PageFindings>());
  const onFindings = useCallback(
    (findings: PageFindings) => {
      found.current.set(findings.scheme, findings);
      if (found.current.size === themes.length) onDone([...found.current.values()]);
    },
    [themes, onDone],
  );

  useEffect(() => {
    const timer = setTimeout(() => onDone([...found.current.values()]), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [onDone]);

  // A page's script may focus its own field; the person goes on typing where they were. The box is
  // not `inert`, since the frame's look at what lies under each text finds nothing in an inert one.
  useEffect(() => {
    let last = document.activeElement;
    const keep = () => {
      const now = document.activeElement;
      if (!box.current?.contains(now)) last = now;
      else if (last instanceof HTMLElement) last.focus({ preventScroll: true });
    };
    document.addEventListener("focusin", keep);
    window.addEventListener("blur", keep);
    return () => {
      document.removeEventListener("focusin", keep);
      window.removeEventListener("blur", keep);
    };
  }, []);

  return (
    <div
      ref={box}
      aria-hidden
      data-page-drawing
      className="pointer-events-none fixed start-0 top-0 -z-10 opacity-0"
    >
      {themes.map((theme) => (
        <PageFrame
          key={theme.scheme}
          unseen
          page={proof.page}
          css={proof.css}
          data={proof.data}
          offline={proof.offline}
          theme={theme}
          title={theme.scheme}
          surface="card"
          onFindings={onFindings}
          style={{ width, height: HEIGHT }}
          className="absolute start-0 top-0 border-0"
        />
      ))}
    </div>
  );
}
