import { createHash } from "node:crypto";

import { templates, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { profileNameSchema } from "../schemas/bots";
import { wholeStarters, type Starter } from "../schemas/starters";
import {
  templateChoiceSchema,
  templateLinkPayloadSchema,
  templateSourcesSchema,
  type TemplateChoiceInput,
} from "../schemas/templates";
import { BindingError } from "./bindings";

const privateFile =
  /(?:^|[-_. /])(?:auth|oauth|credentials?|tokens?|secrets?|private|passwords?|api[-_]?key|id_rsa|id_ed25519|env)(?:$|[-_. /])|\.(?:pem|p12|pfx|key|keystore)$/i;

const credentials = [
  templates.PRIVATE_KEY,
  /(?:api[-_ ]?key|token|password|passwd|passphrase|secret|credentials?|authorization|cookie|signature|ticket|private[-_ ]?key|session[-_ ]?id|auth|[?&](?:key|sig|code))\\?["']?\s*[:=]\s*\S/i,
  /\bbearer\s+\S|--(?:password|token|secret|api-key)\s+|:\/\/[^\s/]+@/i,
  /\b(?:sk-|gh[pousr]_|github_pat_|xox[baprs]-|AKIA|AIza|eyJ)[\w.-]{8,}/,
];

function publicText(text: string) {
  return (
    !text.includes("\0") &&
    Buffer.from(text).toString() === text &&
    !credentials.some((pattern) => pattern.test(text))
  );
}

const filesSchema = templateLinkPayloadSchema.shape.files.refine((files) => {
  const paths = new Set<string>();
  let bytes = 0;
  for (const { path, content } of files) {
    const key = path.toLowerCase();
    bytes += Buffer.byteLength(content);
    if (
      bytes > templates.TEMPLATE_MAX_BYTES ||
      paths.has(key) ||
      !templates.templatePath(path) ||
      !/^(?:distribution\.yaml|SOUL\.md|cron\/jobs\.json|skills\/[^/]+\/.+)$/.test(path) ||
      path.split("/").some((part) => /[. ]$/.test(part)) ||
      privateFile.test(path) ||
      !publicText(path) ||
      !publicText(content)
    )
      return false;
    paths.add(key);
  }
  return files.some(({ path }) => path === "distribution.yaml");
});

const sources = templateSourcesSchema
  .strict()
  .extend({
    skills: z.array(templateSourcesSchema.shape.skills.element.strict()),
    routines: z.array(templateSourcesSchema.shape.routines.element.strict()),
  })
  .refine((value) => publicText(JSON.stringify(value)));

export const templateAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("sources") }),
  z.strictObject({ op: z.literal("snapshot"), choice: templateChoiceSchema.strict() }),
  z.strictObject({ op: z.literal("install"), files: filesSchema }),
]);
export type TemplateAction = z.infer<typeof templateAction>;

export const templateResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("sources"), value: sources }),
  z.strictObject({
    op: z.literal("snapshot"),
    value: z.union([
      z.strictObject({ files: filesSchema }),
      z.strictObject({
        problem: z.enum(["unknown-part", "too-big", "not-template", "unreachable", "gone"]),
      }),
    ]),
  }),
  z.strictObject({ op: z.literal("install"), installed: z.boolean() }),
]);
export type TemplateResult = z.infer<typeof templateResult>;

const invalid = () =>
  new templates.TemplateError("not-template", "The template cannot be shared safely.");

/**
 * What names a template's whole content, so an install brings in the one a person read: a link can
 * answer differently each time it is read.
 */
export function templateDigest(files: readonly templates.TemplateFile[]): string {
  const parts = files
    .map(({ path, content }) => [path, content] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

/** Rebuild the distribution from the chosen parts before it leaves its host. No link, config
 * or unselected text goes to the installer. Hermes owns the list of portable job fields. The Bot's
 * `starters` go with its instructions; left out, they are the ones the files name. */
export function selectedTemplateFiles(
  files: templates.TemplateFile[],
  selection?: TemplateChoiceInput,
  starters?: readonly Starter[],
): templates.TemplateFile[] {
  if (new Set(files.map(({ path }) => path.toLowerCase())).size !== files.length) throw invalid();
  const template = templates.readTemplate(files);
  const ways = starters ?? wholeStarters(template.starters);
  const choice = selection ?? {
    instructions:
      template.instructions !== null ||
      ways.length > 0 ||
      Object.values(template.answerStyle).some(Boolean),
    skills: template.skills.map(({ name }) => name),
    routines: template.routines.map(({ id }) => id),
  };
  const skills = template.skills.filter(({ name }) => choice.skills.includes(name));
  const jobs = templates.routineRecords(files, "default", choice.routines);
  const names = new Map(template.routines.map(({ id, name }) => [id, name]));
  if (
    choice.skills.some((name) => !skills.some((skill) => skill.name === name)) ||
    choice.routines.some((id) => !names.has(id))
  )
    throw new templates.TemplateError("unknown-part", "A chosen part is missing.");
  if (
    skills.length !== new Set(choice.skills).size ||
    jobs.length !== new Set(choice.routines).size
  )
    throw invalid();

  const selected = [
    {
      path: "distribution.yaml",
      content: JSON.stringify({
        name: template.name,
        version: template.version,
        description: template.description,
        ...(choice.instructions
          ? { answer_style: template.answerStyle, ...(ways.length > 0 ? { starters: ways } : {}) }
          : {}),
      }),
    },
  ];
  if (choice.instructions && template.instructions) {
    selected.push({ path: "SOUL.md", content: template.instructions });
  }
  for (const skill of skills) {
    if (template.skills.some((other) => other.folder.startsWith(skill.folder + "/")))
      throw invalid();
    for (const file of skill.files)
      selected.push({ path: skill.folder + "/" + file.path, content: file.content });
  }
  for (const job of jobs) job.name = names.get(String(job.id));
  if (jobs.length) selected.push({ path: "cron/jobs.json", content: JSON.stringify({ jobs }) });
  const clean = filesSchema.safeParse(templates.templateFiles(selected));
  if (!clean.success || clean.data.length !== selected.length) throw invalid();
  return clean.data;
}

export async function executeTemplate(
  hub: HermesHub,
  profile: string,
  action: TemplateAction,
): Promise<TemplateResult> {
  const parsed = templateAction.safeParse(action);
  if (!profileNameSchema.safeParse(profile).success || !parsed.success)
    throw new BindingError("mismatch");
  const input = parsed.data;
  const { op } = input;
  switch (op) {
    case "sources": {
      const { instructions, skills, routines } = await templates.templateSources(hub, profile);
      const value = sources.safeParse({ instructions, skills, routines });
      if (!value.success) throw new BindingError("mismatch");
      return { op, value: value.data };
    }
    case "snapshot":
      try {
        const files = await templates.snapshotTemplate(hub, profile, input.choice);
        return { op, value: { files: selectedTemplateFiles(files, input.choice) } };
      } catch (error) {
        return {
          op,
          value: {
            problem: error instanceof templates.TemplateError ? error.problem : "unreachable",
          },
        };
      }
    case "install":
      try {
        const files = selectedTemplateFiles(input.files);
        const template = templates.readTemplate(files);
        await templates.installTemplate(hub, profile, files, {
          skills: template.skills.map(({ name }) => name),
          routines: template.routines.map(({ id }) => id),
        });
        return { op, installed: true };
      } catch {
        return { op, installed: false };
      }
  }
}
