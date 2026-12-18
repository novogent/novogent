#!/usr/bin/env node
/**
 * Stop: refuse, once per turn, to end a turn whose closing reply offers to fix
 * something instead of fixing it ("If you want, I can fix ...", "İstersen bunu
 * da düzeltirim"). A defect found during the task is fixed when found; asking
 * is for a reserved action or a product decision, which the reply then names.
 */
import { readFileSync } from "node:fs";

import { isEntryPoint, pass, readPayload, recordRefusal, ruleOf } from "./hook-io.mjs";

// An offer, then within the same sentence a repair verb. Turkish stems cover
// "düzeltirim", "düzelteyim", "düzeltebilirim"; English covers the modal forms.
const OFFERS = [
  /\b(?:want me to|would you like me to|shall i|should i|i can|i could|happy to)\b[^.?!\n]{0,120}\b(?:fix|repair|correct|address|resolve|patch)\b/iu,
  /\bif you (?:want|like|prefer)\b[^.?!\n]{0,120}\b(?:fix|repair|correct|address|resolve|patch)\b/iu,
  // Case folding does not map "İ" to "i", so the capitals are spelled out.
  /(?:^|[\s(*])(?:[iİI]stersen(?:iz)?|[dD]ilersen(?:iz)?)[\s,][^.?!\n]{0,120}(?:düzelt|onar|gider)/u,
];

export const REASON =
  'AGENTS.md "Keep edits attributable to the request": the reply offers to fix a defect instead of fixing it. Fix it now at its owner and commit it on its own; ask only when the fix needs a reserved action or a product decision, and name which one.';

// Quoted phrases and code are cited, not offered: a reply that names these
// patterns, or quotes a user, offers nothing.
const QUOTED = /```[\s\S]*?```|`[^`\n]*`|"[^"\n]*"|“[^”\n]*”|«[^»\n]*»/gu;

/** The offer sentence in `text`, or null when it offers no fix. */
export const deferredFix = (text) => {
  const prose = (text ?? "").replace(QUOTED, " ");
  for (const pattern of OFFERS) {
    const found = pattern.exec(prose);
    if (found) return found[0].trim();
  }
  return null;
};

/** The text of the last assistant entry in a Claude Code transcript (JSONL). */
export const lastAssistantText = (transcript) => {
  const lines = transcript.split("\n").filter(Boolean);
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    let entry;
    try {
      entry = JSON.parse(lines[index]);
    } catch {
      continue;
    }
    if (entry?.type !== "assistant") continue;
    const content = entry.message?.content;
    const text = Array.isArray(content)
      ? content
          .filter((part) => part?.type === "text")
          .map((part) => part.text)
          .join("\n")
      : typeof content === "string"
        ? content
        : "";
    if (text.trim()) return text;
  }
  return "";
};

const replyOf = (payload) => {
  if (typeof payload?.last_assistant_message === "string") return payload.last_assistant_message;
  if (!payload?.transcript_path) return "";
  try {
    return lastAssistantText(readFileSync(payload.transcript_path, "utf8"));
  } catch {
    return "";
  }
};

const main = async () => {
  const payload = await readPayload();
  // A turn already held once ends: the agent fixed the defect or named why it cannot.
  if (payload?.stop_hook_active) pass();
  const offer = deferredFix(replyOf(payload));
  if (offer === null) pass();
  recordRefusal({
    rule: ruleOf(REASON),
    hook: "stop-deferred-fix",
    session: payload?.session_id,
    subject: offer.slice(0, 200),
    reason: REASON,
  });
  process.stderr.write(`${REASON}\nOffer: ${offer}\n`);
  process.exit(2);
};

if (isEntryPoint(import.meta.url)) await main();
