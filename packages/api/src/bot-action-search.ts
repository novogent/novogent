import MiniSearch from "minisearch";

/** What the search reads of an action. */
export interface FindableAction {
  name: string;
  /** What the action does, in the words people ask for it with. */
  does: string;
  /** What its area holds. */
  area: string;
  /** The input as JSON Schema; its field names and descriptions are searched too. */
  input: unknown;
}

/** Words a request uses for the same thing, each group indexed as its first word. */
const SAME_MEANING = [
  ["create", "add", "make", "new"],
  ["delete", "remove", "erase"],
  ["change", "set", "update", "edit", "modify", "configure"],
  ["read", "get", "show", "see"],
  ["connect", "link", "integrate"],
  ["cost", "spending", "spend", "spent", "expense"],
  ["card", "task"],
  ["person", "people", "member", "user"],
  ["picture", "image", "photo"],
  ["turn", "enable", "disable", "activate", "deactivate", "switch"],
  ["copy", "clone", "duplicate"],
  ["run", "execute", "trigger"],
  ["now", "immediately"],
  ["owner", "admin", "administrator"],
];
const MEANS = new Map(SAME_MEANING.flatMap(([kept = "", ...rest]) => rest.map((w) => [w, kept])));

/** Words that say nothing about which action is meant. */
const EMPTY = new Set(
  "a an the my your our their i me we you it its this that of for to in at by with and or is are be do does can how what which who whom when where please want need".split(
    " ",
  ),
);

/** The words of a text; one written together, as in `setSchedule` or `WhatsApp`, also in its parts. */
function wordsOf(text: string): string[] {
  const apart = text.replace(/([a-z])([A-Z])/g, "$1 $2");
  return [
    ...new Set(
      `${text} ${apart}`
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((word) => word.length > 1),
    ),
  ];
}

/** A word as it is indexed: singular, and one word for all that mean the same; null for none. */
function termOf(word: string): string | null {
  if (EMPTY.has(word)) return null;
  const one = word.endsWith("ies")
    ? `${word.slice(0, -3)}y`
    : /[^su]s$/.test(word)
      ? word.slice(0, -1)
      : word;
  return MEANS.get(word) ?? MEANS.get(one) ?? one;
}

/** The field names and descriptions of a JSON Schema. */
function schemaText(schema: unknown): string {
  if (!schema || typeof schema !== "object") return "";
  const parts: string[] = [];
  for (const [key, value] of Object.entries(schema)) {
    if (key === "properties" && value && typeof value === "object")
      parts.push(...Object.keys(value));
    if (key === "description" && typeof value === "string") parts.push(value);
    if (value && typeof value === "object") parts.push(schemaText(value));
  }
  return parts.join(" ");
}

/** The most actions one search gives; each brings its whole input. */
const FOUND_MAX = 8;
/** A match this much weaker than the best one is left out: it would only fill the Bot's turn. */
const WEAKEST = 0.25;

/**
 * A search over `actions` by the words of a request. A word few actions hold counts for more than
 * one that most of them hold, such as `bot`, and what an action does for more than its area.
 */
export function actionSearch(actions: readonly FindableAction[]): (words: string) => string[] {
  const index = new MiniSearch<FindableAction>({
    idField: "name",
    fields: ["name", "does", "area", "input"],
    extractField: (action, field) =>
      field === "input" ? schemaText(action.input) : action[field as keyof FindableAction],
    tokenize: wordsOf,
    processTerm: termOf,
    searchOptions: {
      boost: { name: 2, does: 3, area: 0.5, input: 0.5 },
      prefix: (term) => term.length > 2,
    },
  });
  index.addAll(actions);
  return (words) => {
    const found = index.search(words);
    const least = (found[0]?.score ?? 0) * WEAKEST;
    return found
      .filter(({ score }) => score >= least)
      .slice(0, FOUND_MAX)
      .map(({ id }) => String(id));
  };
}
