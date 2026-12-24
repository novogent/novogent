import type { DecisionOption } from "@novogent/db/schema/company";
import { z } from "zod";

import { accessFor, currentPerson } from "../access/access";
import { ownDeviceRefusal } from "../access/own-device";
import type { ServerContext } from "../context";
import { FROM_NOW_ON, lastingOf } from "../schemas/company";
import { SCAN_ACTIONS } from "../schemas/scan-requests";
import { writtenOut } from "../schemas/written-out";
import { activeBinding } from "./bindings";
import { ToolRefusal } from "./desk";
import { companyHomes, type CompanySource } from "./installations";
import { standingRows } from "./standing-permissions";
import { quoted } from "./turn";

// One of Novogent's actions a Bot asks the owners to allow (ADR-024). The escalation holds the exact
// call, an owner reads that call, and the server runs it once when they allow it, so no turn gets an
// owner's rights over words somebody else wrote. An owner may also allow the Bot that action from now
// on: it then runs that one action as this owner until somebody reverses the decision.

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
/**
 * Novogent's own answers: with a Bot's labels, an owner could allow by picking "No". `standing`
 * adds the one that lets the Bot run the action itself afterwards.
 */
export const ownerActionOptions = (standing: boolean): DecisionOption[] => [
  { id: ALLOW, label: "Allow once" },
  ...(standing ? [{ id: FROM_NOW_ON, label: "Allow from now on" }] : []),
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

/** Every action the answer `FROM_NOW_ON` to this row allows: its call's own, and those it asks for. */
export const standingActionsOf = (row: { data?: unknown }): string[] => [
  ...new Set([ownerActionOf(row)?.name ?? [], lastingOf(row)?.actions ?? []].flat()),
];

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

/**
 * Whether an owner decides who may ask for the action, by its builder or by its access policy, so
 * that a Bot may bring it to them. One an owner may give a person counts too.
 */
export async function isOwnersOnly({ name, access }: { name: string; access: string }) {
  const { policyNamed } = await import("../access/registry");
  const rule = policyNamed(name)?.rule;
  return access === "owner" || rule === "owner" || rule === "permitted";
}

/**
 * The actions owners allowed the Bot from now on, each with the owner who stands behind it: one who
 * is still an owner and may still talk with the Bot.
 */
export async function standingOwners(
  source: Pick<CompanySource, "db">,
  botId: string,
): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  for (const row of await standingRows(source.db, botId, "escalation")) {
    const actions = standingActionsOf(row).filter((name) => !found.has(name));
    if (actions.length === 0 || !row.settledBy) continue;
    const access = await accessFor(source, row.settledBy);
    if (!access.owner || !access.may(botId, "talk")) continue;
    for (const name of actions) found.set(name, row.settledBy);
  }
  return found;
}

/** Which owner stands behind the Bot doing the action from now on, or null. */
export async function standingOwner(
  source: Pick<CompanySource, "db">,
  botId: string,
  action: string,
): Promise<string | null> {
  return (await standingOwners(source, botId)).get(action) ?? null;
}

/** The action an owner may be asked to allow by this name; refused with words the Bot can act on. */
async function allowableAction(name: string) {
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
  return entry;
}

/** Whether the Bot runs on the company's own computer; on another it never acts as an owner (`Access.within`). */
async function onOwnComputer(source: CompanySource, botId: string): Promise<boolean> {
  const { installationId } = await activeBinding(source.db, botId);
  return (
    (await companyHomes(source.db)).find((each) => each.id === installationId)?.primary === true
  );
}

/** Refuses actions an owner could not allow the Bot from now on, or that need no owner. */
export async function checkStandingActions(
  source: CompanySource,
  botId: string,
  names: readonly string[],
): Promise<void> {
  for (const name of names)
    if (!(await isOwnersOnly((await allowableAction(name)).action)))
      throw new ToolRefusal(`${name}: it needs no owner, so leave it out and run it yourself.`);
  if (names.length > 0 && !(await onOwnComputer(source, botId)))
    throw new ToolRefusal(
      "You run on another computer, so no owner's action can be allowed to you. Leave the actions out.",
    );
}

/**
 * Refuses a call that could not run once an owner allows it, with words the Bot can act on. Answers
 * whether an owner may allow the action from now on, which only means something for an owner's one.
 */
export async function checkOwnerAction(
  source: CompanySource,
  botId: string,
  { name, input }: OwnerAction,
): Promise<{ standing: boolean }> {
  const entry = await allowableAction(name);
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
  const ownersOnly = await isOwnersOnly(entry.action);
  if (ownersOnly && !(await onOwnComputer(source, botId)))
    throw new ToolRefusal(
      `${name}: you run on another computer, so an owner does this in Novogent themselves. Escalate without the action and say what to do.`,
    );
  return { standing: ownersOnly };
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
