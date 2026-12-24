import type { PageFindings } from "@novogent/api/schemas/pages";
import { type TakenProof, usePageProofs } from "@novogent/core/queries";
import { useCallback } from "react";

import { deferred } from "@/lib/deferred";

const drawing = deferred(() => import("./drawing").then((module) => module.PageDrawing));

/** A tab behind others draws a page only when none in front took it, since a browser slows it down. */
const HIDDEN_WAIT_MS = 600;

/** The drawing is loaded first, so an app that cannot draw the page leaves it to another. */
async function ready(): Promise<boolean> {
  await drawing.load();
  if (document.visibilityState === "hidden")
    await new Promise((resolve) => setTimeout(resolve, HIDDEN_WAIT_MS));
  return true;
}

/** Draws the pages Bots check before they send a reply, mounted once in the app frame. */
export function PageProofsLayer() {
  const { taken, done } = usePageProofs(ready);
  const Drawing = drawing.useLoaded();
  if (!Drawing) return null;
  return taken.map((each) => <Proof key={each.id} {...each} done={done} Drawing={Drawing} />);
}

function Proof({
  id,
  proof,
  done,
  Drawing,
}: TakenProof & {
  done: (id: string, findings: PageFindings[]) => void;
  Drawing: NonNullable<ReturnType<typeof drawing.useLoaded>>;
}) {
  const onDone = useCallback((findings: PageFindings[]) => done(id, findings), [id, done]);
  return <Drawing proof={proof} onDone={onDone} />;
}
