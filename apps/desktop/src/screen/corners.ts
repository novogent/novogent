export interface Point {
  x: number;
  y: number;
}

export interface Box extends Point {
  width: number;
  height: number;
}

export interface Pair {
  from: Point;
  to: Point;
}

/** Shorter than this in pixels of the page, a press is a click and no drag. */
const DRAG = 6;

export const boxOf = ({ from, to }: Pair): Box => ({
  x: Math.min(from.x, to.x),
  y: Math.min(from.y, to.y),
  width: Math.abs(to.x - from.x),
  height: Math.abs(to.y - from.y),
});

/**
 * Two corners on a surface, by a drag, by two clicks or by the keyboard, so nobody needs to hold a
 * button down (WCAG 2.5.7).
 */
export class Corners {
  /** Where the pointer or the keyboard is. */
  at: Point = { x: 0, y: 0 };
  /** The first corner, while the second one is still open. */
  from: Point | null = null;
  private pressed = false;
  private readonly surface: () => { width: number; height: number };

  constructor(surface: () => { width: number; height: number }) {
    this.surface = surface;
  }

  move(to: Point): void {
    const { width, height } = this.surface();
    this.at = {
      x: Math.min(Math.max(to.x, 0), width),
      y: Math.min(Math.max(to.y, 0), height),
    };
  }

  /** The button goes down: the first corner, or the second one of two clicks. */
  press(at: Point): Pair | null {
    this.move(at);
    if (this.from) return this.mark();
    this.from = this.at;
    this.pressed = true;
    return null;
  }

  /** The button goes up: the end of a drag, or a click that leaves the first corner standing. */
  release(at: Point): Pair | null {
    if (!this.pressed || !this.from) return null;
    this.pressed = false;
    this.move(at);
    return this.far() ? this.mark() : null;
  }

  /** Sets a corner where the pointer or the keyboard is. */
  mark(): Pair | null {
    if (!this.from) {
      this.from = this.at;
      return null;
    }
    if (!this.far()) return null;
    const pair = { from: this.from, to: this.at };
    this.clear();
    return pair;
  }

  clear(): void {
    this.from = null;
    this.pressed = false;
  }

  private far(): boolean {
    if (!this.from) return false;
    const { width, height } = boxOf({ from: this.from, to: this.at });
    return Math.max(width, height) >= DRAG;
  }
}
