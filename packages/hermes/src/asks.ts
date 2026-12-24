import { randomUUID } from "node:crypto";
import { z } from "zod";

import type { RawServerRequest } from "./gateway-module";
import type { PromptEvent } from "./events";

export type ApprovalChoice = "once" | "session" | "always" | "deny";

/** Hermes's own kinds of approval; `schedule` and `schedule_edit` are a routine to save or change. */
const APPROVAL_KINDS = ["command", "access", "network", "schedule", "schedule_edit"] as const;
export type ApprovalKind = (typeof APPROVAL_KINDS)[number];
/** An approval's kind as Hermes names it; one Novogent does not know is asked for as a command. */
export const approvalKind = z.enum(APPROVAL_KINDS).nullish().catch(null);

/** Something a Bot waits on a person for: an approval, a question or a value only a person has. */
export type Ask =
  | {
      kind: "approval";
      id: string;
      sessionId: string;
      choices: ApprovalChoice[];
      /** What the step touches; `screen` is an action on the Bot's own computer, `command` its line. */
      target: ApprovalKind | "screen";
      command?: string;
      description?: string;
      toolName?: string;
      path?: string;
      readWrite?: boolean;
      host?: string;
      label?: string;
      risk?: string;
      /** When Hermes stops waiting, in epoch milliseconds. */
      expiresAt?: number;
    }
  | {
      kind: "question";
      id: string;
      sessionId: string;
      questions: AskQuestion[];
      expiresAt?: number;
    }
  | { kind: "secret"; id: string; sessionId: string; name: string; prompt: string }
  | { kind: "password"; id: string; sessionId: string; purpose: "sudo" | "unlock"; detail?: string }
  | { kind: "code"; id: string; sessionId: string; site?: string; hint?: string }
  | { kind: "login"; id: string; sessionId: string; site: string; origin: string };

export interface AskQuestion {
  id: string;
  text: string;
  choices: string[];
  multiple: boolean;
  /** The choice the Bot suggests, by index. */
  recommended?: number;
}

/** A person's answer. `dismiss` declines whatever was asked ("not now"). */
export type AskAnswer =
  | { kind: "approval"; choice: ApprovalChoice; reason?: string }
  | { kind: "question"; answers: Record<string, string> }
  | { kind: "value"; value: string }
  | { kind: "dismiss" };

/** Where an ask came from decides how it is answered. */
export type AskSource =
  | { via: "request"; request: RawServerRequest }
  | { via: "prompt"; kind: "approval" | "clarify"; promptId: string; generation: number };

const CHOICES = new Set<ApprovalChoice>(["once", "session", "always", "deny"]);
/** Hermes marks its suggested clarify choice with this English suffix. */
const RECOMMENDED = / \(Recommended\)$/;

/** The choices without Hermes's suggestion marker, and which one it marked. */
function readChoices(raw: readonly string[]): { choices: string[]; recommended?: number } {
  const recommended = raw.findIndex((choice) => RECOMMENDED.test(choice));
  return {
    choices: raw.map((choice) => choice.replace(RECOMMENDED, "")),
    ...(recommended >= 0 ? { recommended } : {}),
  };
}
const nullishString = z.string().nullish();

const approvalParams = z.object({
  session_id: z.string(),
  request_id: nullishString,
  command: nullishString,
  description: nullishString,
  choices: z.array(z.string()).nullish(),
  allow_permanent: z.boolean().nullish(),
  allow_session: z.boolean().nullish(),
  tool_name: nullishString,
  kind: approvalKind,
  path: nullishString,
  access: z.enum(["read", "read_write"]).nullish(),
  host: nullishString,
  label: nullishString,
  risk: nullishString,
});
const clarifyParams = z.object({
  session_id: z.string(),
  questions: z.array(
    z.object({
      qid: z.string(),
      question: z.string(),
      choices: z.array(z.string()).nullish(),
      multi_select: z.boolean().nullish(),
    }),
  ),
});
const secretParams = z.object({ session_id: z.string(), env_var: z.string(), prompt: z.string() });
const sudoParams = z.object({ session_id: z.string(), command: nullishString });
const codeParams = z.object({ session_id: z.string(), site: nullishString, hint: nullishString });
const loginParams = z.object({ session_id: z.string(), origin: z.string(), site: z.string() });
const unlockParams = z.object({
  session_id: z.string(),
  backend: z.string(),
  display_name: z.string(),
});

function approvalChoices(
  offered: readonly string[] | null | undefined,
  allowSession?: boolean | null,
  allowPermanent?: boolean | null,
): ApprovalChoice[] {
  const listed = (offered ?? []).filter((c): c is ApprovalChoice =>
    CHOICES.has(c as ApprovalChoice),
  );
  if (listed.length > 0) return listed.includes("deny") ? listed : [...listed, "deny"];
  return [
    "once",
    ...(allowSession ? (["session"] as const) : []),
    ...(allowPermanent === false ? [] : (["always"] as const)),
    "deny",
  ];
}

// Hermes asks for a desktop action through its command gate, naming it "computer_use: <action>".
const SCREEN_ACTION = /^computer_use:\s*/;

/** What an approval is about, with its command or the action on the Bot's computer Hermes's line names. */
function approvalAsk(
  kind: ApprovalKind | null | undefined,
  command: string | null | undefined,
): { target: ApprovalKind | "screen"; command?: string } {
  // A routine's line is Hermes's name for its own tool; the description says what would be saved.
  if (kind === "schedule" || kind === "schedule_edit") return { target: kind };
  if (kind && kind !== "command") return { target: kind, ...(command ? { command } : {}) };
  if (command && SCREEN_ACTION.test(command))
    return { target: "screen", command: command.replace(SCREEN_ACTION, "") };
  return { target: "command", ...(command ? { command } : {}) };
}

/** Reads a server→client request as an ask; null for a request Novogent does not show a person. */
export function askFromRequest(request: RawServerRequest): Ask | null {
  const id = randomUUID();
  switch (request.method) {
    case "approval": {
      const p = approvalParams.safeParse(request.params);
      if (!p.success) return null;
      return {
        kind: "approval",
        id,
        sessionId: p.data.session_id,
        choices: approvalChoices(p.data.choices, p.data.allow_session, p.data.allow_permanent),
        ...approvalAsk(p.data.kind, p.data.command),
        ...(p.data.description ? { description: p.data.description } : {}),
        ...(p.data.tool_name ? { toolName: p.data.tool_name } : {}),
        ...(p.data.path ? { path: p.data.path } : {}),
        ...(p.data.access ? { readWrite: p.data.access === "read_write" } : {}),
        ...(p.data.host ? { host: p.data.host } : {}),
        ...(p.data.label ? { label: p.data.label } : {}),
        ...(p.data.risk ? { risk: p.data.risk } : {}),
      };
    }
    case "clarify": {
      const p = clarifyParams.safeParse(request.params);
      if (!p.success || p.data.questions.length === 0) return null;
      return {
        kind: "question",
        id,
        sessionId: p.data.session_id,
        questions: p.data.questions.map((q) => ({
          id: q.qid,
          text: q.question,
          ...readChoices(q.choices ?? []),
          multiple: q.multi_select ?? false,
        })),
      };
    }
    case "secret": {
      const p = secretParams.safeParse(request.params);
      return p.success
        ? {
            kind: "secret",
            id,
            sessionId: p.data.session_id,
            name: p.data.env_var,
            prompt: p.data.prompt,
          }
        : null;
    }
    case "sudo": {
      const p = sudoParams.safeParse(request.params);
      return p.success
        ? {
            kind: "password",
            id,
            sessionId: p.data.session_id,
            purpose: "sudo",
            ...(p.data.command ? { detail: p.data.command } : {}),
          }
        : null;
    }
    case "vault.unlock_prompt": {
      const p = unlockParams.safeParse(request.params);
      return p.success
        ? {
            kind: "password",
            id,
            sessionId: p.data.session_id,
            purpose: "unlock",
            detail: p.data.display_name,
          }
        : null;
    }
    case "vault.code": {
      const p = codeParams.safeParse(request.params);
      return p.success
        ? {
            kind: "code",
            id,
            sessionId: p.data.session_id,
            ...(p.data.site ? { site: p.data.site } : {}),
            ...(p.data.hint ? { hint: p.data.hint } : {}),
          }
        : null;
    }
    case "vault.save_login": {
      const p = loginParams.safeParse(request.params);
      return p.success
        ? {
            kind: "login",
            id,
            sessionId: p.data.session_id,
            site: p.data.site,
            origin: p.data.origin,
          }
        : null;
    }
    default:
      return null;
  }
}

/** Reads an owner-published prompt event (approval or question) as an ask. */
export function askFromPrompt(sessionId: string, prompt: PromptEvent, now = Date.now()): Ask {
  const id = randomUUID();
  const expiresAt = prompt.timeoutS != null ? { expiresAt: now + prompt.timeoutS * 1000 } : {};
  if (prompt.kind === "approval") {
    return {
      kind: "approval",
      id,
      sessionId,
      choices: approvalChoices(prompt.choices),
      ...approvalAsk(prompt.approvalKind, prompt.command),
      ...(prompt.description ? { description: prompt.description } : {}),
      ...expiresAt,
    };
  }
  return {
    kind: "question",
    id,
    sessionId,
    questions: [
      {
        id: "answer",
        text: prompt.question ?? "",
        ...readChoices(prompt.choices),
        multiple: prompt.multiSelect ?? false,
      },
    ],
    ...expiresAt,
  };
}

/** The JSON-RPC result a server request expects for an answer. */
export function requestResult(ask: Ask, answer: AskAnswer): Record<string, unknown> {
  if (answer.kind === "dismiss") {
    if (ask.kind === "approval") return { choice: "deny" };
    if (ask.kind === "question") return { answers: {}, outcome: "cancelled" };
    return { value: "" };
  }
  if (ask.kind === "approval" && answer.kind === "approval") {
    return { choice: answer.choice, ...(answer.reason ? { reason: answer.reason } : {}) };
  }
  if (ask.kind === "question" && answer.kind === "question") {
    return { answers: answer.answers, outcome: "submitted" };
  }
  if (ask.kind !== "approval" && ask.kind !== "question" && answer.kind === "value") {
    return { value: answer.value };
  }
  throw new Error(`An answer of kind ${answer.kind} does not fit a ${ask.kind} ask`);
}
