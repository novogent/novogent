import type { PageFindings, PageProof } from "@novogent/api/schemas/pages";
import { pageWidth } from "@novogent/core";
import { usePageProofs } from "@novogent/core/queries";
import { useCallback, useEffect, useRef } from "react";
import { AppState, View } from "react-native";
import { ScopedTheme } from "uniwind";

import { LiveFrame } from "@/components/chat/live-frame";

/** A reply's card on a phone 375 px wide, the narrowest a page is designed for. */
const PHONE_CARD = 343;
/** As tall as a page's card grows in a reply. */
const HEIGHT = 1200;
/** A page whose files from the web never finish loading is given up on, before the server does. */
const GIVE_UP_MS = 15_000;
/** A browser that is open draws a page faster than a phone's web view, so it may take it first. */
const AFTER_BROWSERS_MS = 600;
const SCHEMES = ["light", "dark"] as const;

/** Leaves the page to another app while this one is behind others, where nothing is drawn. */
async function inFront(): Promise<boolean> {
  await new Promise((resolve) => setTimeout(resolve, AFTER_BROWSERS_MS));
  return AppState.currentState === "active";
}

/** Draws the pages Bots check before they send a reply, mounted once in the app's shell. */
export function PageProofsLayer() {
  const { taken, done } = usePageProofs(inFront);
  return taken.map(({ id, proof }) => <PageDrawing key={id} id={id} proof={proof} done={done} />);
}

/**
 * A Bot's page drawn out of sight in the light and in the dark, as a reply shows it. `done` gets
 * what each measured, or fewer when a drawing never came to rest.
 */
function PageDrawing({
  id,
  proof,
  done,
}: {
  id: string;
  proof: PageProof;
  done: (id: string, findings: PageFindings[]) => void;
}) {
  const found = useRef(new Map<PageFindings["scheme"], PageFindings>());
  const width = Math.min(PHONE_CARD, pageWidth(proof.page) ?? PHONE_CARD);
  const onFindings = useCallback(
    (findings: PageFindings) => {
      found.current.set(findings.scheme, findings);
      if (found.current.size === SCHEMES.length) done(id, [...found.current.values()]);
    },
    [id, done],
  );
  useEffect(() => {
    const timer = setTimeout(() => done(id, [...found.current.values()]), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [id, done]);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ opacity: 0, zIndex: -1, width, height: HEIGHT }}
      className="absolute start-0 top-0"
    >
      {SCHEMES.map((scheme) => (
        <ScopedTheme key={scheme} theme={scheme}>
          <LiveFrame
            hidden
            page={proof.page}
            css={proof.css}
            data={proof.data}
            offline={proof.offline}
            title={scheme}
            surface="card"
            onFindings={onFindings}
            style={{ position: "absolute", top: 0, width, height: HEIGHT }}
          />
        </ScopedTheme>
      ))}
    </View>
  );
}
