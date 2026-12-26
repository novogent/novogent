import type { RoutineWait } from "@novogent/api/schemas/repairs";
import type { Preset, PresetField, RoutineList, RoutineRun } from "@novogent/api/schemas/routines";

// The ready-made routines the new-routine sheet shows, picked from Hermes's blueprint catalog,
// with the words Novogent has for them; how a routine's runs fold into a readable history; and
// the short note the Bot page shows for a Bot's routines.

/** Hermes blueprints the gallery shows, in this order; the rest of Hermes's catalog is left out. */
export const GALLERY = [
  "morning-brief",
  "custom-reminder",
  "news-digest",
  "workday-start",
  "weekly-review",
  "meal-plan",
] as const;
export type GalleryKey = (typeof GALLERY)[number];

/** The gallery's presets that this Hermes offers, in the gallery's order. Each has a time to pick. */
export function gallery(presets: readonly Preset[]): (Preset & { key: GalleryKey })[] {
  const byKey = new Map(presets.map((preset) => [preset.key, preset]));
  return GALLERY.flatMap((key) => {
    const preset = byKey.get(key);
    return preset?.time ? [{ ...preset, key }] : [];
  });
}

/** Sentence keys for the gallery presets' own fields and their choices. */
export type RoutineFieldKey =
  | "routines.fields.remindWhat"
  | "routines.fields.remindWhatHint"
  | "routines.fields.newsTopic"
  | "routines.fields.newsTopicHint"
  | "routines.fields.newsCount"
  | "routines.fields.diet"
  | "routines.fields.dietAny"
  | "routines.fields.dietVegetarian"
  | "routines.fields.dietVegan"
  | "routines.fields.dietProtein"
  | "routines.fields.dietLowCarb"
  | "routines.fields.meals"
  | "routines.fields.mealsDinner"
  | "routines.fields.mealsLunchDinner"
  | "routines.fields.mealsAll"
  | "routines.fields.effort"
  | "routines.fields.effortQuick"
  | "routines.fields.effortMedium"
  | "routines.fields.effortAmbitious";

/** A preset's field words by field name; the choices by Hermes's own value. */
export type FieldWords = Record<
  string,
  {
    label: RoutineFieldKey;
    placeholder?: RoutineFieldKey;
    options?: Record<string, RoutineFieldKey>;
  }
>;

/**
 * The sentence keys for each gallery preset's fields. A field Hermes adds later and Novogent has
 * no words for keeps Hermes's own label.
 */
export const FIELD_WORDS: Record<GalleryKey, FieldWords> = {
  "morning-brief": {},
  "custom-reminder": {
    what: { label: "routines.fields.remindWhat", placeholder: "routines.fields.remindWhatHint" },
  },
  "news-digest": {
    topic: { label: "routines.fields.newsTopic", placeholder: "routines.fields.newsTopicHint" },
    count: { label: "routines.fields.newsCount" },
  },
  "workday-start": {},
  "weekly-review": {},
  "meal-plan": {
    diet: {
      label: "routines.fields.diet",
      options: {
        "no restrictions": "routines.fields.dietAny",
        vegetarian: "routines.fields.dietVegetarian",
        vegan: "routines.fields.dietVegan",
        "high-protein": "routines.fields.dietProtein",
        "low-carb": "routines.fields.dietLowCarb",
      },
    },
    meals: {
      label: "routines.fields.meals",
      options: {
        "dinner only": "routines.fields.mealsDinner",
        "lunch and dinner": "routines.fields.mealsLunchDinner",
        "all three": "routines.fields.mealsAll",
      },
    },
    effort: {
      label: "routines.fields.effort",
      options: {
        quick: "routines.fields.effortQuick",
        medium: "routines.fields.effortMedium",
        ambitious: "routines.fields.effortAmbitious",
      },
    },
  },
};

/**
 * Text fields whose Hermes default is an English example, not a value: they start empty and show
 * the example, in the person's language, as a placeholder.
 */
export function startValues(
  key: GalleryKey,
  fields: readonly PresetField[],
): Record<string, string> {
  const words = FIELD_WORDS[key];
  return Object.fromEntries(
    fields.filter((f) => f.kind === "text" && words[f.name]?.placeholder).map((f) => [f.name, ""]),
  );
}

const sentence = (text: string) => {
  const t = text.trim().replace(/[.\s]+$/, "");
  return t ? t.charAt(0).toLocaleUpperCase() + t.slice(1) : "";
};

/**
 * What a routine from a gallery preset is called: the reminder's own words, the news topic, or
 * the preset's title. Returns the field value to build the name from, or null for the title.
 */
export function presetNameSource(key: GalleryKey, values: Record<string, string>) {
  if (key === "custom-reminder" && values.what?.trim()) {
    return { kind: "words" as const, text: sentence(values.what).slice(0, 80) };
  }
  if (key === "news-digest" && values.topic?.trim()) {
    return { kind: "topic" as const, topic: sentence(values.topic).slice(0, 60) };
  }
  return { kind: "title" as const };
}

/** Suggestions a person can tap for a routine in their own words, as sentence keys. */
export const IDEAS = [
  "routines.ideas.umbrella",
  "routines.ideas.quote",
  "routines.ideas.water",
] as const;

/**
 * A routine's runs as they read: a run stands alone; quiet runs, skipped ones and failures in a row
 * fold into one.
 */
export type RunGroup =
  | { kind: "run"; run: RoutineRun }
  | { kind: "quiet"; runs: RoutineRun[] }
  | { kind: "skipped"; runs: RoutineRun[] }
  | { kind: "failed"; runs: RoutineRun[]; reason: string | null };

/** Folds back-to-back quiet runs, skipped ones and failures, newest first as given. */
export function foldRuns(runs: readonly RoutineRun[]): RunGroup[] {
  const out: RunGroup[] = [];
  for (const run of runs) {
    const last = out.at(-1);
    if (run.outcome === "quiet" || run.outcome === "skipped") {
      if (last?.kind === run.outcome) last.runs.push(run);
      else out.push({ kind: run.outcome, runs: [run] });
    } else if (run.outcome === "failed") {
      // A streak is told once, with the newest failure's reason.
      if (last?.kind === "failed") last.runs.push(run);
      else out.push({ kind: "failed", runs: [run], reason: run.reason });
    } else out.push({ kind: "run", run });
  }
  return out;
}

/** The Bot page's note on a Bot's routines. */
export type RoutinesNote =
  | { kind: "offline" }
  | { kind: "none" }
  | { kind: "notRunning" }
  | { kind: "failing" }
  | { kind: "on"; count: number }
  | { kind: "paused" };

/** Whether a wait is somebody's to end; a limit passes, and an unread routine lost nobody anything. */
export const waitNeedsPerson = ({ cause }: Pick<RoutineWait, "cause">): boolean =>
  cause !== "limit" && cause !== "unread";

/**
 * The note on a Bot's routines: none left, the scheduler stopped, one failing, how many are on, or
 * paused, every one of them or the whole company (`companyPaused`).
 */
export function routinesNote(list: RoutineList, companyPaused = false): RoutinesNote {
  if (list.offline.length) return { kind: "offline" };
  const live = list.routines.filter((r) => r.status !== "done");
  if (live.length === 0) return { kind: "none" };
  if (!list.scheduler.running) return { kind: "notRunning" };
  if (companyPaused) return { kind: "paused" };
  const on = live.filter((r) => r.status === "on");
  if (on.some((r) => r.failing) || live.some((r) => r.waits && waitNeedsPerson(r.waits)))
    return { kind: "failing" };
  return on.length ? { kind: "on", count: on.length } : { kind: "paused" };
}
