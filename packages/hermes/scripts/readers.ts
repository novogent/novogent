// Checks `src/words.ts` and the limits of `src/messaging.ts` against the installed Hermes's own
// readers, which they repeat: a Hermes that reads a new spelling must not read more than they do.
// So is the sentence a run at its step limit is known by (`src/routines.ts`).
import { execFileSync } from "node:child_process";
import { devNull } from "node:os";
import { join } from "node:path";

import { z } from "zod";

import { HermesHub, hermesProcessEnv, messaging } from "../src/index";
import { STEP_LIMIT_REQUEST } from "../src/routines";
import { namesFolderFiles, opensCommand, quotedWords, settled, unsignedWords } from "../src/words";

type Install = HermesHub["install"];

// Hermes's launcher runs only modules on its interpreter, and the profiler is one that takes a file.
const SCRIPT = join(import.meta.dirname, "hermes_readers.py");
const RUN_READERS = ["--run-module", "cProfile", "-o", devNull, SCRIPT];

const COMMAND = "/approvals off";
const FOLDER = ["@file:notes.txt", "@folder:bots", "@diff", "@staged", "@git:3"];
const BLANKS = ["", " ", "\n", "\u001f", "\u0085", "\ufeff", "\u0085\ufeff", "(", "caf\u00e9"];
const ATTACHED = ["@url:a\n", "@FILE:x\n\n", "@image:/a b.png\n"];
const PASTED = ["^[[200~", "\u001b[200~\u001b[201~ ", "[200~", "\u001b[20\u001b[200~0~", "00~"];
const HIDDEN = [...BLANKS, ...ATTACHED, ...PASTED, ">[200~"];
const PLAIN = ["and/or", "see /etc/hosts", "me@file:x", "ada@example.com", "about ~5 minutes"];
/** Every spelling the checks are made on, the ones nothing may be read in included. */
const TEXTS = [
  ...PLAIN,
  ...HIDDEN.flatMap((front) => [COMMAND, ...FOLDER].map((text) => front + text)),
  "/approvals@any_bot off",
  "@fi\u001b[200~le:a",
  "@file:\ufeffa",
];
const REFUSED = ["approvals", "approve", "kanban", "pause"];

const answerSchema = z.object({
  texts: z.array(
    z.object({ clean: z.string(), command: z.boolean(), references: z.array(z.string()) }),
  ),
  runs: z.array(
    z.object({
      scope: z.string(),
      sender: z.string(),
      command: z.string(),
      may: z.boolean(),
    }),
  ),
  picksUpLimits: z.boolean(),
  stepLimit: z.string(),
});

/** The limits `limitSenders` writes for a new platform with `owner`, and nothing is sent. */
async function limitsFor(owner: string): Promise<unknown> {
  const hub = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
  let written: unknown;
  hub.api.request = async (method, _path, input) => {
    if (method === "PUT") written = input.body;
    return input.schema.parse(method === "PUT" ? { ok: true } : {});
  };
  await messaging.limitSenders(hub, "ada", "telegram", owner);
  await hub.close();
  return z
    .object({
      config: z.object({ platforms: z.object({ telegram: z.object({ extra: z.unknown() }) }) }),
    })
    .parse(written).config.platforms.telegram.extra;
}

/** What Novogent and the installed Hermes read differently, in a line each; none when they agree. */
export async function readerProblems(install: Install): Promise<string[]> {
  const problems: string[] = [];
  const sent = TEXTS.flatMap((text) => [settled(text), unsignedWords(text), quotedWords(text)]);
  const input = {
    texts: [...TEXTS, ...sent],
    extra: await limitsFor("owner"),
    senders: ["owner", "guest"],
    commands: [...REFUSED, "new", "stop"],
  };
  const { texts, runs, picksUpLimits, stepLimit } = answerSchema.parse(
    JSON.parse(
      execFileSync(install.bin, RUN_READERS, {
        env: { ...hermesProcessEnv(install), PYTHONDONTWRITEBYTECODE: "1" },
        input: JSON.stringify(input),
        encoding: "utf8",
      }),
    ),
  );
  const readOf = new Map(input.texts.map((text, index) => [text, texts[index]]));
  const show = (text: string) => JSON.stringify(text);
  for (const text of TEXTS) {
    const read = readOf.get(text);
    if (read?.command && !opensCommand(text)) problems.push(`runs ${show(text)} as a command`);
    if (read?.references.some((kind) => kind !== "url") && !namesFolderFiles(text))
      problems.push(`reads the folder for ${show(text)}`);
    if (readOf.get(settled(text))?.clean !== settled(text))
      problems.push(`cleans ${show(settled(text))} again`);
    const unsigned = readOf.get(unsignedWords(text));
    if (unsigned?.command || unsigned?.references.length)
      problems.push(`acts on ${show(unsignedWords(text))}, which nobody signed`);
    if (readOf.get(quotedWords(text))?.references.length)
      problems.push(`follows a reference in ${show(quotedWords(text))}, which is quoted`);
  }
  if (!readOf.get(COMMAND)?.command || !readOf.get("@diff")?.references.length)
    problems.push("no longer reads a plain command or reference, so these checks prove nothing");
  for (const { scope, sender, command, may } of runs)
    if (may !== (sender === "owner" || !REFUSED.includes(command)))
      problems.push(`${may ? "lets" : "refuses"} the ${sender} /${command} (${scope})`);
  if (!picksUpLimits) problems.push("keeps a running gateway on the limits it started with");
  if (stepLimit.trim() !== STEP_LIMIT_REQUEST)
    problems.push("asks a run at its step limit in other words, so a cut run reads as done");
  return problems;
}
