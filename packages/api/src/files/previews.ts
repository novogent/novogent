const LINE = /^::preview\{([^}\n]*)\}/;
const FILE = /(?:^|\s)file\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+))/;

const named = (line: string): string | null => {
  const match = FILE.exec(LINE.exec(line)?.[1] ?? "");
  return (match?.[1] ?? match?.[2] ?? match?.[3])?.trim() || null;
};

/** The files a text's `::preview` lines name, each once. */
export const previewFiles = (text: string): string[] => [
  ...new Set(
    text.includes("::preview{") ? text.split("\n").flatMap((line) => named(line) ?? []) : [],
  ),
];

/** Finds the preview lines of a reply while it is written, each as soon as its line is whole. */
export class PreviewLines {
  private line = "";
  private readonly seen = new Set<string>();

  /** The files the reply names for the first time with this much more of it. */
  read(text: string): string[] {
    const lines = (this.line + text).split("\n");
    this.line = lines.at(-1) ?? "";
    return lines.flatMap((line) => {
      const file = named(line);
      if (!file || this.seen.has(file)) return [];
      this.seen.add(file);
      return [file];
    });
  }

  /** The next words start a line of their own. */
  break(): void {
    this.line = "";
  }
}
