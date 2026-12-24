import { framed, frameHead, type FrameTheme } from "../chat/frame.ts";
import { dateFormat } from "../reader-clock.ts";

/**
 * A workbook's cells as a spreadsheet shows them: dates and times as written there, numbers without
 * grouping.
 */
export function cellText(
  language: string,
  words: { yes: string; no: string },
): (value: unknown) => string {
  const numbers = new Intl.NumberFormat(language, {
    useGrouping: false,
    maximumFractionDigits: 10,
  });
  // The file stores a wall-clock time, which the reader hands over as that time in UTC.
  const day = dateFormat(language, { dateStyle: "medium", timeZone: "UTC" });
  const moment = dateFormat(language, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
  return (value) => {
    if (value === null || value === undefined) return "";
    if (typeof value === "string") return value;
    if (typeof value === "number") return numbers.format(value);
    if (typeof value === "boolean") return value ? words.yes : words.no;
    if (value instanceof Date)
      return value.getUTCHours() || value.getUTCMinutes() || value.getUTCSeconds()
        ? moment.format(value)
        : day.format(value);
    return String(value);
  };
}

const DOCUMENT_CSS =
  "body{padding:20px 24px;font-size:15px;line-height:1.55;overflow-wrap:anywhere}" +
  "h1,h2,h3,h4{line-height:1.25}img{max-width:100%;height:auto}a{color:var(--accent)}" +
  "table{border-collapse:collapse;margin:12px 0}td,th{border:1px solid var(--border);padding:6px 10px;vertical-align:top}";
const LOCKED =
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">` +
  `<base target="_blank">`;

/**
 * A Word document's own markup as a page of its own, whose content policy runs no script and loads
 * nothing but its own pictures; a link opens outside it.
 */
export const wordPage = (html: string, theme: FrameTheme): string =>
  framed(html, LOCKED + frameHead(theme, DOCUMENT_CSS));
