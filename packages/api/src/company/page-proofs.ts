import { randomUUID } from "node:crypto";

import type { PageFindings, PageProof } from "../schemas/pages";

// A page drawn for its Bot before the reply that shows it is sent (the plugin's `check_reply`). Only
// the chat's own frame draws a page as people see it, and the server has no browser, so an app that
// is open draws it out of sight and answers with what the frame measured.

/** How long the open apps have to take a page before the check goes on without a drawing. */
const TAKE_MS = 3_000;
/** How long the app that took it has: the page loads, settles and is measured in both themes. */
const DRAW_MS = 20_000;

interface Waiting {
  proof: PageProof;
  taken: boolean;
  settle: (findings: PageFindings[] | null) => void;
}

export class PageProofs {
  private readonly waiting = new Map<string, Waiting>();
  private readonly apps = new Set<(id: string) => void>();

  constructor(
    private readonly takeMs = TAKE_MS,
    private readonly drawMs = DRAW_MS,
  ) {}

  /** Tells an open app of each page that waits to be drawn; returns the release. */
  subscribe(app: (id: string) => void): () => void {
    this.apps.add(app);
    return () => this.apps.delete(app);
  }

  /** What an open app measured of the page, one finding per drawing; null when none drew it in time. */
  draw(proof: PageProof): Promise<PageFindings[] | null> {
    if (this.apps.size === 0) return Promise.resolve(null);
    return new Promise((resolve) => {
      const id = randomUUID();
      const settle = (findings: PageFindings[] | null) => {
        clearTimeout(timer);
        this.waiting.delete(id);
        resolve(findings);
      };
      let timer = setTimeout(() => {
        if (!this.waiting.get(id)?.taken) return settle(null);
        timer = setTimeout(() => settle(null), this.drawMs);
      }, this.takeMs);
      this.waiting.set(id, { proof, taken: false, settle });
      for (const app of this.apps) app(id);
    });
  }

  /** Hands the page to the first app that asks for it; null for every other. */
  take(id: string): PageProof | null {
    const waiting = this.waiting.get(id);
    if (!waiting || waiting.taken) return null;
    waiting.taken = true;
    return waiting.proof;
  }

  /** Answers the check that waits for the page with what the app measured. */
  drawn(id: string, findings: PageFindings[]): void {
    this.waiting.get(id)?.settle(findings.length > 0 ? findings : null);
  }
}

/** The server's pages that wait to be drawn. */
export const pageProofs = new PageProofs();
