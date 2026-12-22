/** What this browser keeps between visits, or null where it refuses storage (private mode). */
export function deviceStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
