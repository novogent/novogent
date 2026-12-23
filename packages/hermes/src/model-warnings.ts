import { z } from "zod";

import type { HermesHub } from "./hub";

// `POST /api/model/set` answers `confirm_required` before it writes anything, with every reason in
// one text and no field naming them (`hermes_cli/model_selection_guards.py` joins the guards'
// messages). Each guard opens its message with a `!!! ... !!!` heading, the one part that names the
// reason and holds no price or model name, so the heading tells the kinds apart.

/** One reason Hermes asks before a model: its price, training on what is sent, or its own words. */
export type ModelWarning =
  | { kind: "cost" }
  | { kind: "training" }
  | { kind: "other"; message: string };

/** The reasons in Hermes's confirmation text; one Novogent does not know keeps Hermes's words. */
export function modelWarnings(text: string): ModelWarning[] {
  // Split on a captured group: the text before the first heading, then heading and body in turn.
  const [before = "", ...sections] = text.split(/^!!! (.+) !!!$/m);
  const warnings: ModelWarning[] = [];
  if (before.trim()) warnings.push({ kind: "other", message: before.trim() });
  for (let at = 0; at < sections.length; at += 2) {
    const heading = sections[at] ?? "";
    if (heading === "EXPENSIVE MODEL WARNING") warnings.push({ kind: "cost" });
    else if (heading.includes("TRAINS ON YOUR DATA")) warnings.push({ kind: "training" });
    else {
      const body = sections[at + 1]?.trim() ?? "";
      warnings.push({ kind: "other", message: `${heading}\n\n${body}`.trim() });
    }
  }
  return warnings.length > 0 ? warnings : [{ kind: "other", message: "" }];
}

const setSchema = z.object({
  ok: z.boolean(),
  confirm_required: z.boolean().nullish(),
  confirm_message: z.string().nullish(),
});

/** What `/api/model/set` writes: a Bot's own model, or the model of one of its helper jobs. */
type Assignment = { provider: string; model: string } & (
  | { scope: "main" }
  | { scope: "auxiliary"; task: string }
);

/**
 * Gives a profile a model. Returns the reasons Hermes asks for the person's yes first, with nothing
 * changed; an empty list means the model is set. `confirmed` says the person gave it.
 */
export async function assignModel(
  hub: HermesHub,
  profile: string,
  assignment: Assignment,
  confirmed: boolean,
): Promise<ModelWarning[]> {
  const result = await hub.api.request("POST", "/api/model/set", {
    profile,
    body: { ...assignment, confirm_expensive_model: confirmed },
    schema: setSchema,
  });
  if (!result.ok && result.confirm_required) return modelWarnings(result.confirm_message ?? "");
  if (!result.ok) throw new Error(`Hermes did not switch the ${assignment.scope} model`);
  return [];
}
