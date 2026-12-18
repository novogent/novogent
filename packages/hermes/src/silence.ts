// Hermes's intentional silence (`gateway/response_filters.py` at 1.0.7): a Bot told a message needs
// no answer ends its turn with a marker, which Hermes never delivers to a person. Its live Bot Chat
// reply drops the marker; the stored row keeps it, so a history read drops it the same way. These
// are its English markers, the ones its prompt tells a Bot to use.
const MARKERS = new Set(["[SILENT]", "SILENT", "NO_REPLY", "NO REPLY"]);
// Longer than any marker could be, even with stray punctuation.
const MARKER_LENGTH_CAP = 64;

const canonical = (text: string): string =>
  text
    .replace(/\p{Cf}/gu, "")
    .trim()
    .toUpperCase()
    .split(/\s+/)
    .join(" ")
    .replace(/\[\s+/g, "[")
    .replace(/\s+\]/g, "]");

// Stray punctuation at the edges (`*NO_REPLY*`, `.NO_REPLY`); brackets stay, so `[SILENT` is no marker.
const withoutEdgePunctuation = (text: string): string =>
  text.replace(/^[^\P{P}[\]]+|[^\P{P}[\]]+$/gu, "").trim();

function isMarker(text: string): boolean {
  const stripped = text.trim();
  if (stripped.length === 0 || stripped.length > MARKER_LENGTH_CAP) return false;
  return [stripped, withoutEdgePunctuation(stripped)].some((form) => MARKERS.has(canonical(form)));
}

/**
 * The words of a Bot's finished reply that a person reads: none for a reply that is only a silence
 * marker, and a reply closed by a marker on its own line without that line. A marker inside prose
 * is prose.
 */
export function deliveredReply(text: string): string {
  if (isMarker(text)) return "";
  const trimmed = text.trimEnd();
  const cut = trimmed.lastIndexOf("\n");
  if (cut < 0) return text;
  const head = trimmed.slice(0, cut).trimEnd();
  return head.trim() && isMarker(trimmed.slice(cut + 1)) ? head : text;
}
