import type { ModelGroup, ModelInfo, ModelPick } from "@novogent/api/schemas/models";

/** Above this many models the picker offers a search field. */
export const MODEL_SEARCH_FROM = 12;

const WORDS: Record<string, string> = {
  gpt: "GPT",
  openai: "OpenAI",
  deepseek: "DeepSeek",
  glm: "GLM",
  xai: "xAI",
  qwen: "Qwen",
  minimax: "MiniMax",
  oss: "OSS",
  vl: "VL",
  ai: "AI",
};

/** How a downloaded model file was packed ("-Q4_K_M", "-BF16"): not part of what it is. */
const PACKING = /[-_.](?:UD[-_])?(?:I?Q\d(?:_[A-Z0-9]+)*|BF16|F16|F32)$/i;

/**
 * A model id as people read it: "gpt-6.1-sol" is "GPT‑6.1 Sol", "anthropic/claude-opus-5" is
 * "Claude Opus 5", "llama3.2:3b" is "Llama3.2 3B". Version pairs such as "4-5" read "4.5".
 */
export function prettyModel(id: string): string {
  const parts = (id.split("/").pop() ?? id)
    .replace(/:latest$/i, "")
    .replace(PACKING, "")
    .replace(/(\d)-(\d)(?=-|$)/g, "$1.$2")
    .split(/[-_:\s]+/)
    .filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i] ?? "";
    const lower = part.toLowerCase();
    const next = parts[i + 1] ?? "";
    if (lower === "gpt" && /^\d/.test(next)) {
      // A non-breaking hyphen keeps "GPT‑6.1" on one line.
      out.push(`GPT‑${next}`);
      i += 1;
    } else if (/^\d{8}$/.test(part)) {
      // A release date ("20251001") says nothing a person picks by.
    } else if (/^\d+(\.\d+)?[kmb]$/i.test(part) || /^[vr]\d/i.test(part)) {
      out.push(part.toUpperCase());
    } else if (/^o\d/.test(lower)) {
      out.push(lower);
    } else if (WORDS[lower]) {
      out.push(WORDS[lower]);
    } else {
      out.push(part.charAt(0).toUpperCase() + part.slice(1));
    }
  }
  return out.join(" ") || id;
}

export const pinKey = (pick: ModelPick) => `${pick.service}::${pick.model}`;

export const samePick = (a: ModelPick | null | undefined, b: ModelPick) =>
  a?.model === b.model && a.service === b.service;

/** A model with the service it comes from, for a list that mixes services. */
export interface ListedModel extends ModelInfo {
  service: string;
  serviceName: string;
}

/** A service's part of the list: the models shown, and how many a folded shortlist leaves out. */
export interface ListedGroup extends Omit<ModelGroup, "models" | "featured"> {
  models: ModelInfo[];
  hidden: number;
}

/**
 * The picker's list: pinned models in the order they were pinned, then every service's models (the
 * pinned ones too, to compare a service's range). A service with a shortlist of featured models
 * shows that and `keep` (the model in use) until it is in `open`; a search looks through every
 * model. Without a search the model in use leads its service, and that service the list. Models in `exclude` are not offered. `mixed` says the pins come from more than one service,
 * so each pinned row names its service.
 */
export function arrangeModels(
  groups: readonly ModelGroup[],
  pins: readonly string[],
  options: {
    query?: string;
    open?: ReadonlySet<string>;
    keep?: ModelPick | null;
    exclude?: readonly ModelPick[];
  } = {},
) {
  const q = (options.query ?? "").trim().toLocaleLowerCase();
  const offered = (service: string, id: string) =>
    !options.exclude?.some((e) => e.service === service && e.model === id);
  const matches = (id: string, service: string) =>
    !q || `${id} ${prettyModel(id)} ${service}`.toLocaleLowerCase().includes(q);
  const all = new Map<string, ListedModel>();
  for (const group of groups) {
    for (const model of group.models) {
      all.set(pinKey({ service: group.service, model: model.id }), {
        ...model,
        service: group.service,
        serviceName: group.name,
      });
    }
  }
  const lead = q ? null : options.keep;
  const pinned = pins.flatMap((key) => all.get(key) ?? []);
  return {
    pinned: pinned.filter(
      (model) => offered(model.service, model.id) && matches(model.id, model.serviceName),
    ),
    groups: groups
      .map((group): ListedGroup => {
        const { featured, models, ...rest } = group;
        const used = (m: ModelInfo) =>
          Number(samePick(lead, { service: group.service, model: m.id }));
        const found = models
          .filter((m) => offered(group.service, m.id) && matches(m.id, group.name))
          .sort((a, b) => used(b) - used(a));
        const folded = !q && featured.length > 0 && !options.open?.has(group.service);
        const shown = folded
          ? found.filter(
              (m) =>
                featured.includes(m.id) ||
                samePick(options.keep, { service: group.service, model: m.id }),
            )
          : found;
        return { ...rest, models: shown, hidden: found.length - shown.length };
      })
      .filter((group) => group.models.length + group.hidden > 0)
      .sort((a, b) => Number(b.service === lead?.service) - Number(a.service === lead?.service)),
    mixed: new Set(pinned.map((model) => model.service)).size > 1,
  };
}

export const modelCount = (groups: readonly ModelGroup[]) =>
  groups.reduce((sum, group) => sum + group.models.length, 0);

/** Whether the chosen model can think longer; unknown models are assumed to. */
export function canThink(groups: readonly ModelGroup[], current: ModelPick | null): boolean {
  if (!current) return false;
  const group = groups.find((g) => g.service === current.service);
  return group?.models.find((m) => m.id === current.model)?.reasoning ?? true;
}
