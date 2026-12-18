/** How full the chat is, as a whole percentage, when Hermes said. */
export function fullness(info: {
  contextPercent?: number;
  contextUsed?: number;
  contextMax?: number;
}): number | null {
  if (info.contextPercent !== undefined)
    return Math.max(0, Math.min(100, Math.round(info.contextPercent)));
  if (info.contextUsed !== undefined && info.contextMax) {
    return Math.max(0, Math.min(100, Math.round((100 * info.contextUsed) / info.contextMax)));
  }
  return null;
}
