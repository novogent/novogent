// Third-party code under the MIT license, changed for Novogent: see THIRD_PARTY_NOTICES.md, "Recovery from a failing graphics driver".
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Carried over the restart after a crash, so the app that comes back draws slowly even where the
 * mark could not be written. Without it such a computer would restart for ever.
 */
export const SLOW_DRAWING_ARGUMENT = "--novogent-slow-drawing";

/** A driver update or a removed virtual screen may have repaired it, so normal drawing is tried again. */
const MARK_LASTS_MS = 24 * 60 * 60_000;
/** Chromium has recovered once this long passes after a crash without another. */
const CALM_MS = 10 * 60_000;

export interface GraphicsHost {
  platform: NodeJS.Platform;
  /** The app's data folder, which holds the mark. */
  folder: string;
  /** The app's own arguments, without the program. */
  args: readonly string[];
  now(): number;
  warn(message: string): void;
  /** Turns hardware acceleration off, which Electron allows only before the app is ready. */
  drawSlowly(): void;
  /** Ends this process and starts the app again with `args`. */
  restart(args: string[]): void;
  /** Runs `act` after `ms`; returns the stop. */
  later(ms: number, act: () => void): () => void;
}

/**
 * Keeps the app opening on a computer whose graphics driver kills Chromium's graphics process, as
 * virtual screens of remote-control programs do. A crash before any window is drawn restarts the
 * app at once with the slower drawing. A later one only leaves a mark, because Chromium usually
 * recovers by itself, and the next start draws slowly if it did not. A Mac only logs the crash.
 */
export class Graphics {
  /** Whether this start draws without the graphics card. */
  readonly slow: boolean;
  private readonly host: GraphicsHost;
  private readonly mark: string;
  private drawn = false;
  private restarting = false;
  private stopCalm: () => void = () => undefined;

  constructor(host: GraphicsHost) {
    this.host = host;
    this.mark = join(host.folder, "slow-drawing");
    this.slow =
      host.platform !== "darwin" && (host.args.includes(SLOW_DRAWING_ARGUMENT) || this.marked());
    if (this.slow) host.drawSlowly();
  }

  /** A window has its first picture, so the graphics process works. */
  windowDrawn(): void {
    this.drawn = true;
  }

  /** One of Chromium's processes ended. */
  processGone({ type, reason, exitCode }: { type: string; reason: string; exitCode: number }) {
    if (type !== "GPU" || reason === "clean-exit" || this.restarting) return;
    this.host.warn(`Novogent: the graphics process ended (${reason}, ${exitCode}).`);
    if (this.host.platform === "darwin" || this.slow) return;
    this.write();
    if (!this.drawn) {
      this.restarting = true;
      this.host.restart([...this.ownArguments(), SLOW_DRAWING_ARGUMENT]);
      return;
    }
    this.stopCalm();
    this.stopCalm = this.host.later(CALM_MS, () => this.clear());
  }

  /** The person's "Try normal drawing again". */
  drawNormally(): void {
    this.clear();
    this.restarting = true;
    this.host.restart(this.ownArguments());
  }

  private ownArguments(): string[] {
    return this.host.args.filter((argument) => argument !== SLOW_DRAWING_ARGUMENT);
  }

  /** Whether a fresh mark stands; one that is old or does not read goes away. */
  private marked(): boolean {
    let written: number;
    try {
      written = Date.parse(readFileSync(this.mark, "utf8").trim());
    } catch {
      return false;
    }
    const age = this.host.now() - written;
    if (age >= 0 && age <= MARK_LASTS_MS) return true;
    this.clear();
    return false;
  }

  private write(): void {
    try {
      mkdirSync(this.host.folder, { recursive: true });
      writeFileSync(this.mark, new Date(this.host.now()).toISOString());
    } catch (error) {
      this.host.warn(`Novogent could not write ${this.mark}: ${String(error)}`);
    }
  }

  private clear(): void {
    try {
      rmSync(this.mark, { force: true });
    } catch (error) {
      this.host.warn(`Novogent could not remove ${this.mark}: ${String(error)}`);
    }
  }
}

/** What to do with a window whose page process crashed. */
type AfterCrash = "reload" | "page" | "leave";

const CRASH_WINDOW_MS = 60_000;

/**
 * Loads a crashed page again, at most once a minute. A second crash in that minute shows the page
 * that says so, and so does each one after the person's "Try again". Only where the app's own page
 * crashes as well does a third leave the window, or the two would take turns for ever.
 */
export class PageCrashes {
  private crashes: number[] = [];

  /** `own`: the page that crashed is the app's own, not a company's. */
  next(now: number, own: boolean): AfterCrash {
    this.crashes = [...this.crashes.filter((at) => now - at < CRASH_WINDOW_MS), now];
    if (this.crashes.length === 1) return "reload";
    return own && this.crashes.length > 2 ? "leave" : "page";
  }
}
