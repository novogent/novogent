type ChangedLine = { is: "same" | "added" | "removed"; text: string };
export type DifferencePart = { kind: "line"; line: ChangedLine } | { kind: "same"; count: number };

/** The changed lines with `around` unchanged ones beside them, and a count for each longer gap. */
export function differenceParts(lines: readonly ChangedLine[], around = 2): DifferencePart[] {
  const near = lines.map((_, at) =>
    lines.slice(Math.max(0, at - around), at + around + 1).some((line) => line.is !== "same"),
  );
  const parts: DifferencePart[] = [];
  for (const [at, line] of lines.entries()) {
    const last = parts.at(-1);
    if (near[at]) parts.push({ kind: "line", line });
    else if (last?.kind === "same") last.count += 1;
    else parts.push({ kind: "same", count: 1 });
  }
  return parts;
}
