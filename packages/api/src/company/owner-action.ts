import type { DecisionOption } from "@novogent/db/schema/company";
import { z } from "zod";

import { currentPerson } from "../access/access";
import { ownDeviceRefusal } from "../access/own-device";
import type { ServerContext } from "../context";
import { SCAN_ACTIONS } from "../schemas/scan-requests";
import { writtenOut } from "../schemas/written-out";
import { activeBinding } from "./bindings";
import { ToolRefusal } from "./desk";
import { companyHomes, type CompanySource } from "./installations";
import { quoted } from "./turn";

// One of Novogent's actions a Bot asks the owners to allow (ADR-024). The escalation holds the exact
// call, an owner reads that call, and the server runs it once when they allow it, so no turn gets an
// owner's rights over words somebody else wrote.

/**
 * An action's dotted name as a Bot writes it. Nothing is trimmed away: the plugin decides by the
 * name it read whether a turn may call it, so both sides have to read the same one.
 */
export const actionNameSchema = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9.]*$/)
  .max(100);

/** The call an escalation asks to have run, by its name in the API and its whole input. */
export const ownerActionSchema = z.object({
  name: z.string(),
  input: z.record(z.string(), z.unknown()),
});
export type OwnerAction = z.infer<typeof ownerActionSchema>;

export const ALLOW = "allow";
export const DECLINE = "decline";
/** Novogent's own answers: with a Bot's labels, an owner could allow by picking "No". */
export const OWNER_ACTION_OPTIONS: DecisionOption[] = [
  { id: ALLOW, label: "Allow once" },
  { id: DECLINE, label: "Don't allow" },
];

/** The longest input an owner is asked to read, in characters of JSON. */
const INPUT_MAX = 8_000;
/**
 * Calls whose input only points at what they do: a record's id, or files and text a Bot wrote and may
 * change after the owner read the call. A server part and a check are code the server itself runs, so
 * only an owner's own message starts those (ADR-028).
 */
export const NOT_IN_INPUT: ReadonlySet<string> = new Set([
  "abilities.setPlugin",
  "abilities.setSkillForNewBots",
  "abilities.shareSkill",
  "abilities.undoSkillChange",
  "apps.publish",
  "apps.restore",
  "backups.restore",
  "company.answer",
  "company.answerReview",
  "company.reverse",
  "company.undo",
  "files.restore",
  "memory.undoChange",
  "plans.apply",
  "routines.setCheck",
]);

/** The call an escalation row holds; null for one that only asks for an answer. */
export function ownerActionOf(row: { data?: unknown }): OwnerAction | null {
  const data = z.object({ action: ownerActionSchema }).safeParse(row.data);
  return data.success ? data.data.action : null;
}

/**
 * The call as people read it on the decision, above the Bot's own words: its name and its whole
 * input. A character that shows as nothing or turns the line around is written out.
 */
export function ownerActionText({ name, input }: OwnerAction): string {
  const json = writtenOut(JSON.stringify(input, null, 2));
  return `**\`${name}\`**\n\n\`\`\`json\n${json}\n\`\`\``;
}

const fieldsOf = (value: unknown) => z.record(z.string(), z.unknown()).safeParse(value).data ?? {};

/** Whether `input` fills the secret at `path`, whose last part is `*` where every key holds one. */
const filledAt = (input: unknown, path: string): boolean => {
  const keys = path.split(".");
  const last = keys.pop() ?? "";
  const parent = fieldsOf(keys.reduce<unknown>((at, key) => fieldsOf(at)[key], input));
  return (last === "*" ? Object.values(parent) : [parent[last]]).some(
    (value) => value !== undefined && value !== null && value !== "",
  );
};

/** Refuses a call that could not run once an owner allows it, with words the Bot can act on. */
export async function checkOwnerAction(
  source: CompanySource,
  botId: string,
  { name, input }: OwnerAction,
): Promise<void> {
  // Both modules import the routers, which import the decision desk.
  const [{ actionsOf }, { appRouter }] = await Promise.all([
    import("../bot-calls"),
    import("../routers"),
  ]);
  const entry = actionsOf(appRouter).get(name);
  if (!entry)
    throw new ToolRefusal(`No action named ${name}. Find it with find_novogent_action first.`);
  if (!("action" in entry)) throw new ToolRefusal(`${name}: ${entry.refusal}`);
  if (NOT_IN_INPUT.has(name) || SCAN_ACTIONS.some((each) => each === name))
    throw new ToolRefusal(
      `${name}: its input does not show what it would do, so nobody can allow it from there. Escalate without the action and say what you need: an owner does it in Novogent, or asks you for it in their own message.`,
    );
  const own = ownDeviceRefusal(entry.procedure, input);
  if (own) throw new ToolRefusal(`${name}: ${own.message}`);
  const secret = entry.action.secrets?.find((path) => filledAt(input, path));
  if (secret)
    throw new ToolRefusal(`${name}: leave ${secret} out. A person types a secret in Novogent.`);
  if (JSON.stringify(input).length > INPUT_MAX)
    throw new ToolRefusal(`${name}: the input is too long for an owner to read. Shorten it.`);
  const schema = entry.procedure["~orpc"].inputSchema;
  if (schema instanceof z.ZodType) {
    const fits = await schema.safeParseAsync(input);
    if (!fits.success)
      throw new ToolRefusal(`${name}: the input does not fit: ${z.prettifyError(fits.error)}`);
  }
  // A Bot on another computer never acts as an owner (`Access.within`), whoever allows the call.
  const { installationId } = await activeBinding(source.db, botId);
  const home = (await companyHomes(source.db)).find((each) => each.id === installationId);
  if (entry.action.access === "owner" && !home?.primary)
    throw new ToolRefusal(
      `${name}: you run on another computer, so an owner does this in Novogent themselves. Escalate without the action and say what to do.`,
    );
}

/** Runs the call as the owner who allowed it, and says in one line for the Bot how it went. */
export async function runOwnerAction(
  server: ServerContext,
  botId: string,
  { name, input }: OwnerAction,
  ownerId: string,
): Promise<string> {
  const person = await currentPerson(server, ownerId);
  if (person?.superadmin !== true)
    return "It did not run: whoever allowed it is no owner any more.";
  const { runAction } = await import("../bot-calls");
  try {
    const { result } = await runAction(server, { profile: botId, person }, { action: name, input });
    return `It ran and answered ${writtenOut(JSON.stringify(result ?? null))}.`;
  } catch (error) {
    if (error instanceof ToolRefusal) return `It did not go through: ${quoted(error.message)}.`;
    throw error;
  }
}
