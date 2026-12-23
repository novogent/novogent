import {
  BUILT_IN_TOPICS,
  OWN_TOPIC,
  type BuiltInTopic,
  type OperatingPolicy,
} from "@novogent/api/schemas/company";
import { latinDigits } from "@novogent/api/schemas/fold-text";

// The operating policy's editor as data, shared by every client: the spending limit as the person
// types it, the closed list's own topics, and whether there is anything to save.

/** A built-in closed-list topic, by its id. */
export const isBuiltInTopic = (id: string): id is BuiltInTopic =>
  (BUILT_IN_TOPICS as readonly string[]).includes(id);

/** Dollars as the field shows them: whole when whole ("50"), else with cents ("12.50"). */
export function dollarsText(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

/**
 * Cents from what the person typed, in English or Turkish notation ("50", "12.5", "$1,200.00",
 * "12,50", "1.200,50"); null when it is not an amount. A comma with one or two digits after it
 * is the decimal comma; any other comma separates thousands.
 */
export function centsFrom(text: string): number | null {
  const typed = latinDigits(text)
    .trim()
    .replace(/^\$/, "")
    .replace(/\s/g, "")
    .replaceAll("٬", "")
    .replace("٫", ".");
  const plain = /,\d{1,2}$/.test(typed)
    ? typed.replaceAll(".", "").replace(",", ".")
    : typed.replaceAll(",", "");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(plain)) return null;
  return Math.round(Number(plain) * 100);
}

/** A topic id the API takes for a company's own topic: unique enough within one list. */
function ownTopicId(taken: readonly string[]): string {
  for (;;) {
    const id = `own-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    if (OWN_TOPIC.test(id) && !taken.includes(id)) return id;
  }
}

/** The policy with one more topic of the company's own, switched on; blank words add nothing. */
export function addTopic(policy: OperatingPolicy, text: string): OperatingPolicy {
  const words = text.trim();
  if (!words) return policy;
  const id = ownTopicId(policy.closedList.map((item) => item.id));
  return { ...policy, closedList: [...policy.closedList, { id, text: words, on: true }] };
}

/** Switches a topic on or off; built-in topics are only ever switched, never removed. */
export function switchTopic(policy: OperatingPolicy, id: string, on: boolean): OperatingPolicy {
  return {
    ...policy,
    closedList: policy.closedList.map((item) => (item.id === id ? { ...item, on } : item)),
  };
}

/** Removes one of the company's own topics. */
export function removeTopic(policy: OperatingPolicy, id: string): OperatingPolicy {
  if (isBuiltInTopic(id)) return policy;
  return { ...policy, closedList: policy.closedList.filter((item) => item.id !== id) };
}

/** A level's own words, or empty to keep Novogent's. */
export function setLevel(
  policy: OperatingPolicy,
  level: keyof OperatingPolicy["levels"],
  text: string,
): OperatingPolicy {
  const words = text.trim();
  return { ...policy, levels: { ...policy.levels, [level]: words ? text : null } };
}

/** Whether the draft differs from what is saved, so Save has something to do. */
export function policyChanged(saved: OperatingPolicy, draft: OperatingPolicy): boolean {
  return JSON.stringify(normalized(saved)) !== JSON.stringify(normalized(draft));
}

/** The draft as the API takes it: level words trimmed, so spaces alone never count as a change. */
export function normalized(policy: OperatingPolicy): OperatingPolicy {
  const trim = (text: string | null) => (text?.trim() ? text.trim() : null);
  return {
    ...policy,
    levels: { act: trim(policy.levels.act), record: trim(policy.levels.record) },
  };
}
