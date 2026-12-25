/** One version of a file: its last change (ms) and size, null where it is not known. */
export interface FileVersion {
  at: number | null;
  size: number | null;
}

/** Whether two readings name one version; two readers of a disk may round its time differently. */
export const sameVersion = (one: FileVersion, other: FileVersion): boolean =>
  one.size === other.size &&
  (one.at === other.at ||
    (one.at !== null && other.at !== null && Math.abs(one.at - other.at) <= 1));

/** The version an open file shows, and when a newer one last took its place by itself. */
export interface VersionView {
  shown: FileVersion;
  /** The first look at the file is done; until then the newest version shows without a word. */
  opened: boolean;
  updatedAt: number | null;
}

/**
 * What an open file shows once `newest` is known. Text a person only reads takes the newer version
 * by itself; any other file, and one `held` by a comment on what it shows, waits to be asked.
 */
export function followVersion(
  view: VersionView,
  newest: FileVersion,
  how: { looked: boolean; inPlace: boolean; held: boolean; now: number },
): VersionView {
  const same = sameVersion(view.shown, newest);
  // A look that failed left the version unnamed, so naming it now is no change.
  if (!view.opened || view.shown.at === null)
    return same && how.looked === view.opened
      ? view
      : {
          shown: same ? view.shown : newest,
          opened: view.opened || how.looked,
          updatedAt: null,
        };
  if (same || how.held || !how.inPlace) return view;
  return { shown: newest, opened: true, updatedAt: how.now };
}
