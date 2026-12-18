import { VIEW_DATA_MAX, VIEW_NAME_MAX, VIEW_NAME_PATTERN } from "@novogent/api/schemas/views";

/**
 * A reply's view: a ```view <name> fence whose body is the data, as JSON, that the registered view
 * `name` draws. `problem` says what kept a fence from being read (its name, its JSON, its size),
 * in words for the Bot that wrote it; the reply then shows the view's empty card.
 */
export interface ViewUse {
  name: string;
  data: unknown;
  problem: string | null;
}

/** The view a ```view fence names in its info string, after the word `view`, and its data. */
export function readViewFence(info: string, body: string): ViewUse {
  const name = info.trim().split(/\s+/)[1] ?? "";
  const fail = (problem: string): ViewUse => ({ name, data: null, problem });
  if (!name || name.length > VIEW_NAME_MAX || !VIEW_NAME_PATTERN.test(name))
    return fail(
      `\`\`\`view ${name} names no view: write \`\`\`view <name> with a name views.list gives`,
    );
  if (body.length > VIEW_DATA_MAX)
    return fail(`\`\`\`view ${name} holds more than ${VIEW_DATA_MAX} characters of data`);
  try {
    return { name, data: JSON.parse(body), problem: null };
  } catch {
    return fail(`\`\`\`view ${name} holds no JSON: its body is the data, as one JSON value`);
  }
}

/** The version of a view live at `at`, from its history oldest first; null when none was then. */
export function viewVersionAt(
  history: readonly { id: string; at: number; removed: boolean }[],
  at: number,
): string | null {
  let live: string | null = null;
  for (const version of history) {
    if (version.at > at) break;
    live = version.removed ? null : version.id;
  }
  return live;
}

/** A view's data as words, for a reply read as plain text: each value on a line under its name. */
export function viewText(data: unknown): string {
  const lines: string[] = [];
  const walk = (value: unknown, label: string) => {
    if (value === null || value === undefined) return;
    if (Array.isArray(value)) {
      for (const item of value)
        if (item !== null && typeof item === "object") {
          const row = Object.values(item as Record<string, unknown>)
            .filter((each) => each === null || typeof each !== "object")
            .map(String)
            .join(", ");
          if (row) lines.push(label ? `${label}: ${row}` : row);
        } else walk(item, label);
      return;
    }
    if (typeof value === "object") {
      for (const [key, inner] of Object.entries(value as Record<string, unknown>)) walk(inner, key);
      return;
    }
    lines.push(label ? `${label}: ${String(value)}` : String(value));
  };
  walk(data, "");
  return lines.join("\n");
}
