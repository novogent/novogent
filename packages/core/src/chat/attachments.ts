import { dayKey, wallClock } from "../reader-clock.ts";

/** How many files one message carries, and how large each may be (Hermes's own cap for images). */
export const MAX_ATTACHMENTS = 10;
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);

/** True for a picture the Bot can look at (sent as an image, not as a file). */
export const isImageType = (type: string) => IMAGE_TYPES.has(type);

export type AttachmentProblem = "empty" | "tooLarge" | "tooMany";

/**
 * Which of the picked files can go with the message, and why the others cannot. `already` is how
 * many files the message carries so far; `limits` is a Bot Chat's unless given.
 */
export function checkAttachments<T extends { name: string; size: number }>(
  files: T[],
  already: number,
  limits = { files: MAX_ATTACHMENTS, bytes: MAX_ATTACHMENT_BYTES },
): { accepted: T[]; refused: { file: T; problem: AttachmentProblem }[] } {
  const accepted: T[] = [];
  const refused: { file: T; problem: AttachmentProblem }[] = [];
  for (const file of files) {
    if (file.size === 0) refused.push({ file, problem: "empty" });
    else if (file.size > limits.bytes) refused.push({ file, problem: "tooLarge" });
    else if (already + accepted.length >= limits.files) refused.push({ file, problem: "tooMany" });
    else accepted.push(file);
  }
  return { accepted, refused };
}

/** A file's size as the reader's language writes it: megabytes from one, kilobytes below. */
export function fileSize(bytes: number, locale: string): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 1
    ? new Intl.NumberFormat(locale, {
        style: "unit",
        unit: "megabyte",
        maximumFractionDigits: 1,
      }).format(mb)
    : new Intl.NumberFormat(locale, {
        style: "unit",
        unit: "kilobyte",
        maximumFractionDigits: 0,
      }).format(Math.max(1, bytes / 1024));
}

/** A paste longer than this goes as a text file instead of filling the message box. */
export const LONG_PASTE_CHARS = 3000;

/** "2026-12-25-091500" on the reader's clock. */
function stamp(at: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const { h, mi, s } = wallClock(at.getTime());
  return `${dayKey(at.getTime())}-${pad(h)}${pad(mi)}${pad(s)}`;
}

/** The file name a long paste goes under, by the reader's time it was pasted. */
export const pastedTextName = (at: Date): string => `pasted-text-${stamp(at)}.txt`;

/** The file name of a picture of the person's screen, by the reader's time it was taken. */
export const screenPictureName = (at: Date): string => `screen-${stamp(at)}.png`;
