import { readFileRef, type PreviewRef } from "@novogent/api/schemas/file-ref";

/**
 * Where each page a reply draws is read, by the name its line gives. One name can come several
 * times, from the stored history and the live reply; the address given last knows the page's last
 * change.
 */
export function previewPaths(
  lists: Iterable<readonly PreviewRef[] | undefined>,
): ReadonlyMap<string, string> {
  const paths = new Map<string, string>();
  const givenAt = (path: string) => readFileRef(path)?.at ?? 0;
  for (const list of lists)
    for (const { file, path } of list ?? []) {
      const held = paths.get(file);
      if (held === undefined || givenAt(path) >= givenAt(held)) paths.set(file, path);
    }
  return paths;
}
