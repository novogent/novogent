import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { z } from "zod";

import { templateSlugSchema } from "../schemas/template-format";

// The settings of the records command (templates/commands/records.mjs): what a company keeps, its
// reports and its goal numbers. A role brings the part its job needs, so a company's settings are
// the parts of its roles with its own on top. The command itself says what is wrong with them.

const entries = z.record(templateSlugSchema, z.record(z.string(), z.unknown()));
/** `title` is the dataset's name for a person, in the company's language. */
const datasets = z.record(
  templateSlugSchema,
  z.looseObject({ title: z.string().trim().min(1).max(60).optional() }),
);

export const recordsPartSchema = z.strictObject({
  datasets: datasets.default({}),
  reports: entries.default({}),
  goals: entries.default({}),
  billing: z.record(z.string(), z.string()).optional(),
});
export type RecordsPart = z.infer<typeof recordsPartSchema>;

/** A company template's own records: the roles whose parts it takes, and what it adds or changes. */
export const companyRecordsSchema = recordsPartSchema.extend({
  from: z.array(templateSlugSchema).max(20).default([]),
});

/** The parts as one, a later part winning where two hold the same name. */
export function joinedRecords(list: readonly RecordsPart[]): RecordsPart {
  const billing = list.reduce<RecordsPart["billing"]>(
    (kept, part) => part.billing ?? kept,
    undefined,
  );
  return {
    datasets: Object.assign({}, ...list.map((part) => part.datasets)),
    reports: Object.assign({}, ...list.map((part) => part.reports)),
    goals: Object.assign({}, ...list.map((part) => part.goals)),
    ...(billing ? { billing } : {}),
  };
}

export const recordsText = (records: RecordsPart): string =>
  `${JSON.stringify(records, null, 2)}\n`;

const run = promisify(execFile);

/** What the command finds wrong with `records`, a sentence each. */
export async function recordsProblems(command: string, records: RecordsPart): Promise<string[]> {
  const folder = await mkdtemp(join(tmpdir(), "novogent-records-"));
  try {
    const file = join(folder, "records.json");
    await writeFile(file, recordsText(records));
    const { stdout } = await run(process.execPath, [command, "problems", "--config", file], {
      timeout: 15_000,
    });
    return z.array(z.string()).parse(JSON.parse(stdout));
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
