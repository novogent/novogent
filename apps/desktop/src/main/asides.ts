import type { BrowserWindow, WebContents } from "electron";

/**
 * A chat of a company in a small window of its own, beside or without the company's window. `quick`
 * is a company's one window quick chat opens and puts away; a `chat` window is one a person opened.
 */
export interface Aside {
  readonly company: string;
  readonly kind: "quick" | "chat";
  readonly window: BrowserWindow;
  onTop: boolean;
  hiddenAt: number | null;
  /** The page holds something that would be lost with it, or has not said yet. */
  busy: boolean;
}

export interface AsideHost {
  /** A window on the company's own session with its page guarded, not shown yet. */
  create(company: string, kind: Aside["kind"]): BrowserWindow;
  /** The path the window shows, or null while it shows no page of its company. */
  pathOf(aside: Aside): string | null;
  /** Asks the page in the window to go to `path`, with the cursor in the message box. */
  go(aside: Aside, path: string): void;
  load(aside: Aside, path: string): void;
  /** Brings the window forward. */
  show(aside: Aside): void;
  /** The app is quitting, so quick chat closes for good instead of hiding. */
  quitting(): boolean;
}

/**
 * The small chat windows. They hold no slot of their own: the company's window, or its follower,
 * still says what waits and sends the notes, so nothing is told twice.
 */
export class Asides {
  private readonly open = new Set<Aside>();
  private readonly host: AsideHost;

  constructor(host: AsideHost) {
    this.host = host;
  }

  list(company?: string): Aside[] {
    return [...this.open].filter(
      (aside) =>
        !aside.window.isDestroyed() && (company === undefined || aside.company === company),
    );
  }

  of(contents: WebContents | null | undefined): Aside | null {
    return this.list().find((aside) => aside.window.webContents === contents) ?? null;
  }

  /** Opens `path` in a window of its own; one that shows it already comes forward. */
  openChat(company: string, path: string): void {
    const there = this.list(company).find(
      (aside) => aside.kind === "chat" && this.host.pathOf(aside) === path,
    );
    if (there) return this.host.show(there);
    const aside = this.add(company, "chat");
    this.host.load(aside, path);
    this.host.show(aside);
  }

  /** Quick chat: brings its window forward on `path`, or puts it away when it is in front. */
  quick(company: string, path: string): void {
    const open = this.quickOf(company);
    if (open?.window.isVisible() && open.window.isFocused()) this.hide(open);
    else this.bringQuick(company, path);
  }

  /** Brings quick chat forward on `path`, or on the chat the person left there. */
  bringQuick(company: string, path: string): Aside {
    // Another company's steps aside with what is in it, as a call or a file on its way up.
    for (const aside of this.list())
      if (aside.kind === "quick" && aside.company !== company && aside.window.isVisible())
        this.hide(aside);
    const open = this.quickOf(company);
    if (open) {
      const here = this.host.pathOf(open);
      // What the person left there stays; only a page that is no chat any more starts over.
      if (here === null) this.host.load(open, path);
      else if (!here.startsWith("/bots/")) this.host.go(open, path);
      this.host.show(open);
      return open;
    }
    const aside = this.add(company, "quick");
    this.host.load(aside, path);
    this.host.show(aside);
    return aside;
  }

  setOnTop(aside: Aside, on: boolean): void {
    aside.onTop = on;
    aside.window.setAlwaysOnTop(on, "floating");
  }

  /** Whether the person is looking at `path` of a company in one of these windows. */
  inFront(company: string, path: string): boolean {
    return this.list(company).some(
      ({ window }, index, all) => window.isFocused() && this.host.pathOf(all[index]!) === path,
    );
  }

  /** Closes a company's windows, as when it leaves the app or moves to another address. */
  closeOf(company: string): void {
    for (const aside of this.list(company)) aside.window.destroy();
  }

  /** Frees the page of a quick chat put away at least `ms` ago, once nothing goes on in it. */
  rest(ms: number, now = Date.now()): void {
    for (const aside of this.list())
      if (
        aside.hiddenAt !== null &&
        now - aside.hiddenAt >= ms &&
        !aside.busy &&
        !aside.window.webContents.isCurrentlyAudible()
      )
        aside.window.destroy();
  }

  /** What the window's own Close does: quick chat goes away with what is in it, a chat closes. */
  close(aside: Aside): void {
    if (aside.kind === "quick") this.hide(aside);
    else aside.window.destroy();
  }

  private quickOf(company: string): Aside | undefined {
    return this.list(company).find((aside) => aside.kind === "quick");
  }

  private hide(aside: Aside): void {
    aside.hiddenAt = Date.now();
    aside.window.hide();
  }

  private add(company: string, kind: Aside["kind"]): Aside {
    const window = this.host.create(company, kind);
    const aside: Aside = { company, kind, window, onTop: false, hiddenAt: null, busy: true };
    this.open.add(aside);
    if (kind === "quick") this.setOnTop(aside, true);
    window.on("show", () => {
      aside.hiddenAt = null;
    });
    window.on("close", (event) => {
      if (kind !== "quick" || this.host.quitting()) return;
      event.preventDefault();
      this.hide(aside);
    });
    window.on("closed", () => void this.open.delete(aside));
    return aside;
  }
}
