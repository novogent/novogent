import type { Database } from "@novogent/db";

import type { DrawnPage, PageFindings, PageProblem } from "../schemas/pages";

// What the frames on people's screens measured of the pages Bots drew, kept until each Bot's next
// turn hears it (the plugin's reply check). In memory: a restart costs a Bot one note.

/** At most this many pages are kept; the oldest goes first. */
const KEPT = 500;

/** A page as a reply names it: a version of a view, or the path of a preview line. */
interface NamedPage {
  kind: DrawnPage["kind"];
  id: string;
}

interface Checked {
  /** The content the rest was measured on; a file that changed starts over. */
  version: string;
  waiting: PageFindings | null;
  /** The kinds of fault the Bot was told of, each once. */
  told: Set<PageProblem["kind"]>;
}

const keyOf = (botId: string, page: NamedPage) => `${botId}\n${page.kind}\n${page.id}`;

const pieces = (count: number, one: string, many: string) =>
  count === 1 ? `1 ${one}` : `${count} ${many}`;
const texts = (count: number) => pieces(count, "piece of text is", "pieces of text are");

function words(problem: PageProblem): string {
  switch (problem.kind) {
    case "overflow":
      return `it is ${problem.by} px wider than its card, so it scrolls sideways (let rows wrap or shrink: flex-wrap, min-w-0, truncate)`;
    case "edge":
      return `${texts(problem.count)} only ${problem.gap} px from the card's edge (keep 16 px or more on every side)`;
    case "contrast":
      return `${texts(problem.count)} hard to read, the worst ${problem.ink} on ${problem.ground} at ${problem.ratio.toFixed(1)}:1 (text needs 4.5:1)`;
    case "icon":
      return `${pieces(problem.count, "icon", "icons")} drew nothing (use a Lucide name, written in the page or among its schema's values)`;
  }
}

const clause = ({ width, scheme, problems }: PageFindings): string =>
  `at ${width} px wide in the ${scheme} theme ${problems.map(words).join("; ")}`;

class PageChecks {
  private readonly pages = new Map<string, Checked>();

  note(botId: string, page: DrawnPage, findings: PageFindings): void {
    const key = keyOf(botId, {
      kind: page.kind,
      id: page.kind === "view" ? page.version : page.path,
    });
    const known = this.pages.get(key);
    const told = known?.version === page.version ? known.told : new Set<PageProblem["kind"]>();
    const problems = findings.problems.filter((problem) => !told.has(problem.kind));
    if (problems.length === 0) return;
    this.pages.delete(key);
    this.pages.set(key, { version: page.version, waiting: { ...findings, problems }, told });
    const oldest = this.pages.size > KEPT ? this.pages.keys().next().value : undefined;
    if (oldest !== undefined) this.pages.delete(oldest);
  }

  /**
   * What a drawing the Bot asked for found, as a clause, or null for nothing. The same fault of the
   * same content, measured again once a person sees the page, is then not told a second time.
   */
  proved(botId: string, page: DrawnPage, drawings: PageFindings[]): string | null {
    for (const findings of drawings) this.note(botId, page, findings);
    const key = keyOf(botId, {
      kind: page.kind,
      id: page.kind === "view" ? page.version : page.path,
    });
    const known = this.pages.get(key);
    if (known?.waiting) {
      known.waiting = null;
      for (const { problems } of drawings)
        for (const problem of problems) known.told.add(problem.kind);
    }
    const found = drawings.filter(({ problems }) => problems.length > 0).map(clause);
    return found.length > 0 ? found.join("; ") : null;
  }

  /** What `botId` should hear about a page its reply drew, as a clause, once; null for nothing. */
  take(botId: string, page: NamedPage): string | null {
    const known = this.pages.get(keyOf(botId, page));
    if (!known?.waiting) return null;
    const found = known.waiting;
    known.waiting = null;
    for (const problem of found.problems) known.told.add(problem.kind);
    return clause(found);
  }
}

const checks = new WeakMap<Database, PageChecks>();

/** The page findings shared by a company's screens and Bots. */
export function pageChecks(db: Database): PageChecks {
  let current = checks.get(db);
  if (!current) {
    current = new PageChecks();
    checks.set(db, current);
  }
  return current;
}
