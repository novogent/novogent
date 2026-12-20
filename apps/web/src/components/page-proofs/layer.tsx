import type { PageFindings, PageProof } from "@novogent/api/schemas/pages";
import { followLive } from "@novogent/core";
import { useCallback, useEffect, useState } from "react";

import { deferred } from "@/lib/deferred";
import { client } from "@/utils/orpc";

const drawing = deferred(() => import("./drawing").then((module) => module.PageDrawing));

/** A tab behind others draws a page only when none in front took it, since a browser slows it down. */
const HIDDEN_WAIT_MS = 600;

interface Taken {
  id: string;
  proof: PageProof;
}

/**
 * Draws the pages Bots check before they send a reply (the plugin's `check_reply`), mounted once in
 * the app frame: only the chat's own frame shows how a page comes out, and the server has none. The
 * server names a page only to the apps of the person who started the Bot's turn; the first of them to
 * ask draws it out of sight and answers with figures (ADR-025).
 */
export function PageProofsLayer() {
  const [taken, setTaken] = useState<Taken[]>([]);
  const Drawing = drawing.useLoaded();

  useEffect(() => {
    let left = false;
    const take = async (id: string) => {
      // Loaded first, so an app that cannot draw the page leaves it to another.
      await drawing.load();
      if (document.visibilityState === "hidden")
        await new Promise((resolve) => setTimeout(resolve, HIDDEN_WAIT_MS));
      if (left) return;
      const proof = await client.pages.proof({ id });
      if (proof && !left) setTaken((now) => [...now, { id, proof }]);
    };
    const leave = followLive(client, (signal) => {
      // A page nobody draws in time is the Bot's to send unchecked, and the server tells it so.
      if (signal.type === "proof") take(signal.id).catch(() => undefined);
    });
    return () => {
      left = true;
      leave();
    };
  }, []);

  const done = useCallback((id: string, findings: PageFindings[]) => {
    setTaken((now) => now.filter((each) => each.id !== id));
    client.pages.proved({ id, findings }).catch(() => undefined);
  }, []);

  if (!Drawing) return null;
  return taken.map(({ id, proof }) => <Proof key={id} {...{ id, proof, done, Drawing }} />);
}

function Proof({
  id,
  proof,
  done,
  Drawing,
}: Taken & {
  done: (id: string, findings: PageFindings[]) => void;
  Drawing: NonNullable<ReturnType<typeof drawing.useLoaded>>;
}) {
  const onDone = useCallback((findings: PageFindings[]) => done(id, findings), [id, done]);
  return <Drawing proof={proof} onDone={onDone} />;
}
