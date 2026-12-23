import { randomUUID } from "node:crypto";

/** The document opens its window in the same step that announced it. */
const WITHIN_MS = 2_000;

/** Who opens a window: the company's own page, or a frame of content nobody vouches for in it. */
export type Opener = "page" | "frame";

interface Announced {
  name: string;
  /** Set for a link, which opens under no name. */
  url: string | null;
  by: Opener;
  at: number;
}

/**
 * The windows a company page's documents may open. Electron does not say which document opens one,
 * so the preload, which runs in each of them, announces it first and only for a press there: a
 * script's window under a name given here, a link's by its address. Each holds for one window.
 */
export class NewWindows {
  private readonly announced = new WeakMap<object, Announced[]>();

  announce(page: object, by: Opener, url: string | null, now = Date.now()): string {
    const name = `novogent-${randomUUID()}`;
    this.announced.set(page, [...this.fresh(page, now), { name, url, by, at: now }]);
    return name;
  }

  /** Who announced the window that `page` now opens, or null: nobody pressed for it. */
  take(page: object, name: string, url: string, now = Date.now()): Opener | null {
    const fresh = this.fresh(page, now);
    const found = fresh.find((each) => (each.url === null ? each.name === name : each.url === url));
    this.announced.set(
      page,
      fresh.filter((each) => each !== found),
    );
    return found?.by ?? null;
  }

  private fresh(page: object, now: number): Announced[] {
    return (this.announced.get(page) ?? []).filter((each) => now - each.at <= WITHIN_MS);
  }
}
