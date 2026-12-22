import type { KeyboardEvent } from "react";

const MIRRORED: Record<string, string> = { ArrowLeft: "ArrowRight", ArrowRight: "ArrowLeft" };

/**
 * The key pressed, with the left and right arrows swapped where a line starts at the right, so
 * `ArrowRight` always means the next item along the line.
 */
export const lineKey = (event: KeyboardEvent): string =>
  getComputedStyle(event.currentTarget).direction === "rtl"
    ? (MIRRORED[event.key] ?? event.key)
    : event.key;
