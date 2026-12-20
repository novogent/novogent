import { existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

import {
  roleManifestSchema,
  TEMPLATE_FORMAT,
  templateInstructionsSchema,
  type RoleManifest,
  type TemplateLanguage,
} from "../schemas/template-format";
import { NOVOGENT_VERSION } from "../version";
import {
  filesUnder,
  jsonAt,
  manifestOf,
  parsed,
  readView,
  skillFiles,
  TemplateBroken,
  textAt,
  textsOf,
  type ReadyView,
  type TemplateFile,
} from "./folder";
import { readPlan, type Plan } from "./plan";
import { recordsPartSchema, type RecordsPart } from "./records";

// The one way a template is read (templates/README.md): from the folder this Novogent was packaged
// with. Screens, Bots and the install engine ask here, so another source later changes this file
// alone.

/** A ready-made Bot with everything its job needs. */
export interface Role {
  manifest: RoleManifest;
  instructions: string;
  /** For the main Bot: when the role fits, what it needs and the mistakes it makes. */
  guide: string;
  skills: ReadonlyMap<string, readonly TemplateFile[]>;
  /** What it keeps with the records command; null when its job keeps no records. */
  records: RecordsPart | null;
}

/** A company template as a plan, with what helps the main Bot choose and adapt it. */
export interface CompanyTemplate {
  plan: Plan;
  guide: string;
  /** The template adapted to one company, with the reason for each change. */
  examples: readonly TemplateFile[];
}

const COMMANDS = "commands";
/** The records command's place in the working folder, the same in every company. */
export const RECORDS_COMMAND = "company/bin/records.mjs";

const parts = (version: string) => version.split(".").map(Number);

/** Whether `version` is at least `least`, both as 1.2.3. */
export function atLeast(version: string, least: string): boolean {
  const [have, want] = [parts(version), parts(least)];
  for (const [index, number] of want.entries())
    if ((have[index] ?? 0) !== number) return (have[index] ?? 0) > number;
  return true;
}

/** `list` in the order a person looks a name up in, in the language its titles are in. */
const byTitle = <Each>(
  list: readonly Each[],
  language: TemplateLanguage,
  title: (each: Each) => string,
): Each[] => list.toSorted((a, b) => title(a).localeCompare(title(b), language));

/** Whether this Novogent reads the template in `folder`: its format, and the version it needs. */
function readable(folder: string, file: string): boolean {
  const head = jsonAt(folder, file);
  if (typeof head !== "object" || head === null) return false;
  const { format, needs } = head as { format?: unknown; needs?: unknown };
  return (
    typeof format === "number" &&
    format <= TEMPLATE_FORMAT &&
    (typeof needs !== "string" || atLeast(NOVOGENT_VERSION, needs))
  );
}

/** Where the templates are when the server was given no folder: the repository's own. */
const REPOSITORY = resolve(import.meta.dirname, "../../../../templates");

/** The templates of one folder, each read once per language. */
export class TemplateCatalog {
  private readonly read = new Map<string, unknown>();

  constructor(readonly root: string) {}

  private once<T>(key: string, make: () => T): T {
    if (this.read.has(key)) return this.read.get(key) as T;
    try {
      const made = make();
      this.read.set(key, made);
      return made;
    } catch (error) {
      if (!(error instanceof TemplateBroken)) throw error;
      throw new TemplateBroken(error.problems.map((problem) => `${key}: ${problem}`));
    }
  }

  private ids(kind: "companies" | "roles" | "views"): string[] {
    return this.once(kind, () => {
      const folder = join(this.root, kind);
      if (!existsSync(folder)) return [];
      const file = kind === "views" ? "view.json" : "template.json";
      return readdirSync(folder)
        .sort()
        .filter((id) => existsSync(join(folder, id, file)) && readable(join(folder, id), file));
    });
  }

  roles(language: TemplateLanguage): Role[] {
    const roles = this.ids("roles").map((id) => this.mustRole(id, language));
    return byTitle(roles, language, (role) => role.manifest.title);
  }

  role(id: string, language: TemplateLanguage): Role | null {
    return this.ids("roles").includes(id) ? this.mustRole(id, language) : null;
  }

  private mustRole(id: string, language: TemplateLanguage): Role {
    return this.once(`role ${id} ${language}`, () => {
      const folder = join(this.root, "roles", id);
      const texts = textsOf(folder, language);
      const manifest = manifestOf(folder, "template.json", roleManifestSchema, texts);
      if (manifest.id !== id) throw new TemplateBroken([`roles/${id} calls itself ${manifest.id}`]);
      return {
        manifest,
        instructions: parsed(
          templateInstructionsSchema,
          textAt(folder, "instructions.md") ?? "",
          "instructions.md",
        ),
        guide: textAt(folder, "guide.md") ?? "",
        skills: skillFiles(filesUnder(join(folder, "skills"))),
        records: existsSync(join(folder, "records.json"))
          ? manifestOf(folder, "records.json", recordsPartSchema, texts)
          : null,
      };
    });
  }

  /** The files of a role's skill, whichever role brings it; null when none does. */
  skill(name: string): readonly TemplateFile[] | null {
    for (const role of this.roles("en")) {
      const files = role.skills.get(name);
      if (files) return files;
    }
    return null;
  }

  views(language: TemplateLanguage): ReadyView[] {
    const views = this.ids("views").map((id) => this.mustView(id, language));
    return byTitle(views, language, (view) => view.manifest.title);
  }

  view(id: string, language: TemplateLanguage): ReadyView | null {
    return this.ids("views").includes(id) ? this.mustView(id, language) : null;
  }

  private mustView(id: string, language: TemplateLanguage): ReadyView {
    return this.once(`view ${id} ${language}`, () =>
      readView(join(this.root, "views", id), textsOf(join(this.root, "views", id), language)),
    );
  }

  companies(language: TemplateLanguage): CompanyTemplate[] {
    const companies = this.ids("companies").map((id) => this.mustCompany(id, language));
    return byTitle(companies, language, (company) => company.plan.title);
  }

  company(id: string, language: TemplateLanguage): CompanyTemplate | null {
    return this.ids("companies").includes(id) ? this.mustCompany(id, language) : null;
  }

  private mustCompany(id: string, language: TemplateLanguage): CompanyTemplate {
    return this.once(`company ${id} ${language}`, () => {
      const folder = join(this.root, "companies", id);
      return {
        plan: readPlan(folder, this, language),
        guide: textAt(folder, "guide.md") ?? "",
        examples: filesUnder(join(folder, "examples")),
      };
    });
  }

  /** The records command as a company's working folder holds it. */
  recordsCommand(): TemplateFile {
    return {
      path: RECORDS_COMMAND,
      content: textAt(join(this.root, COMMANDS), "records.mjs") ?? "",
    };
  }
}

const catalogs = new Map<string, TemplateCatalog>();

/** The catalog of the server's templates folder; the repository's when it was given none. */
export function templateCatalog(root: string = REPOSITORY): TemplateCatalog {
  const known = catalogs.get(root);
  if (known) return known;
  const catalog = new TemplateCatalog(root);
  catalogs.set(root, catalog);
  return catalog;
}
