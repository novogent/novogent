import { randomUUID } from "node:crypto";

import type { Database } from "@novogent/db";

import type { PageFindings, PageProof } from "../schemas/pages";

// A page drawn for its Bot before the reply that shows it is sent (the plugin's `check_reply`). Only
// the chat's own frame draws a page as people see it, and the server has no browser, so an open app
// draws it out of sight and answers with what the frame measured. The page's scripts run on that
// device, so only the person who started the Bot's turn, whose reply it is, draws it (ADR-025).

/** How long the person's open apps have to take a page before the check goes on without a drawing. */
const TAKE_MS = 3_000;
/** How long the app that took it has: the page loads, settles and is measured in both themes. */
const DRAW_MS = 20_000;

interface Waiting {
  person: string;
  proof: PageProof;
  taken: boolean;
  settle: (findings: PageFindings[] | null) => void;
}

export class PageProofs {
  private readonly waiting = new Map<string, Waiting>();
  private readonly apps = new Set<{ person: string; tell: (id: string) => void }>();

  constructor(
    private readonly takeMs = TAKE_MS,
    private readonly drawMs = DRAW_MS,
  ) {}

  /** Tells an open app of `person` of each page that waits for them; returns the release. */
  subscribe(person: string, tell: (id: string) => void): () => void {
    const app = { person, tell };
    this.apps.add(app);
    return () => this.apps.delete(app);
  }

  /**
   * What an open app of `person` measured of the page, one finding per drawing; null when none of
   * theirs drew it in time.
   */
  draw(person: string, proof: PageProof): Promise<PageFindings[] | null> {
    const theirs = [...this.apps].filter((app) => app.person === person);
    if (theirs.length === 0) return Promise.resolve(null);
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
      this.waiting.set(id, { person, proof, taken: false, settle });
      for (const app of theirs) app.tell(id);
    });
  }

  /** Hands the page to the first app of its person that asks for it; null for every other. */
  take(person: string, id: string): PageProof | null {
    const waiting = this.waiting.get(id);
    if (!waiting || waiting.taken || waiting.person !== person) return null;
    waiting.taken = true;
    return waiting.proof;
  }

  /** Answers the check that waits for the page with what an app of its person measured. */
  drawn(person: string, id: string, findings: PageFindings[]): void {
    const waiting = this.waiting.get(id);
    if (waiting?.person === person) waiting.settle(findings.length > 0 ? findings : null);
  }
}

const proofs = new WeakMap<Database, PageProofs>();

/** The company's pending pages and the apps that can draw them. */
export function pageProofs(db: Database): PageProofs {
  let current = proofs.get(db);
  if (!current) {
    current = new PageProofs();
    proofs.set(db, current);
  }
  return current;
}
