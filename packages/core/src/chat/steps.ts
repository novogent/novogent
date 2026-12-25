/**
 * What a Bot's step is called in a chat. A step is one tool call; the person never sees the tool's
 * name, only a family's words ("Reading" while it runs, "Read" once done) and a short detail taken
 * from its arguments (a file name, a search, a site). Every client turns the key into its own
 * language through the `steps` translation group.
 */

import { ACTION_PAGES, type ActionPageEvent } from "@novogent/api/schemas/actions";

import { readableName } from "../knowledge/abilities.ts";
import { appPage, type AppPage } from "./pages.ts";

export type StepFamily =
  | "command"
  | "read"
  | "write"
  | "edit"
  | "searchFiles"
  | "webSearch"
  | "webRead"
  | "browser"
  | "look"
  | "image"
  | "helpers"
  | "plan"
  | "ask"
  | "memory"
  | "knowHow"
  | "skill"
  | "code"
  | "chats"
  | "routine"
  | "board"
  | "audio"
  | "message"
  | "findTool"
  | "computer"
  | "connect"
  | "takeover"
  | "review"
  | "secret"
  | "scan"
  | "settings"
  | "share"
  | "checkReply"
  | "workspace"
  | "newBot"
  | "decision"
  | "bring"
  | "precedent"
  | "goal"
  | "report"
  | "react"
  | "video"
  | "other";

export type StepPhase = "running" | "done" | "failed";

const FAMILIES: [RegExp, StepFamily][] = [
  [/^(terminal|process|process_manage|shell)$/, "command"],
  [/^read_file$/, "read"],
  [/^write_file$/, "write"],
  [/^(patch|edit_file|str_replace)$/, "edit"],
  [/^search_files$/, "searchFiles"],
  [/^(web_search|x_search)$/, "webSearch"],
  [/^web_extract$/, "webRead"],
  [/^browser/, "browser"],
  [/^vision_analyze$/, "look"],
  [/^image_generate$/, "image"],
  [/^delegate_task$/, "helpers"],
  [/^todo(_list)?$/, "plan"],
  [/^clarify$/, "ask"],
  [/^(memory|keep_notes)$/, "memory"],
  [/^skill_manage$/, "skill"],
  [/^skill/, "knowHow"],
  [/^execute_code$/, "code"],
  [/^session_search$/, "chats"],
  [/^cronjob/, "routine"],
  [/^(kanban_|assign_work$)/, "board"],
  [/^text_to_speech$/, "audio"],
  [/^(send_message|message_agent|ask_teammate)$/, "message"],
  [/^(tool_search|tool_describe|find_novogent_action)$/, "findTool"],
  [/^computer_use$/, "computer"],
  [/^manage_connections$/, "connect"],
  [/^ask_to_take_over$/, "takeover"],
  [/^ask_review$/, "review"],
  [/^request_secret$/, "secret"],
  [/^request_scan$/, "scan"],
  [/^offer_settings$/, "settings"],
  [/^memory_share$/, "share"],
  [/^check_reply$/, "checkReply"],
  [/^(run_novogent_action|update_directory)$/, "workspace"],
  [/^set_up_bot$/, "newBot"],
  [/^record_decision$/, "decision"],
  [/^(escalate|raise_card)$/, "bring"],
  [/^find_precedent$/, "precedent"],
  [/^report_metric$/, "goal"],
  [/^publish_report$/, "report"],
  [/^react_(with_emoji|to_message)$/, "react"],
  [/^video_generate$/, "video"],
];

/** The family a tool belongs to; an unknown tool (a connection's, a plugin's) is `other`. */
export function stepFamily(tool: string): StepFamily {
  for (const [pattern, family] of FAMILIES) if (pattern.test(tool)) return family;
  return "other";
}

type Args = Record<string, string | number | boolean | null> | undefined;

const MAX_DETAIL = 80;

const clip = (text: string) => {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > MAX_DETAIL ? `${line.slice(0, MAX_DETAIL - 1)}…` : line;
};

const fileName = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path;

/** What Hermes runs on the computer its `device` argument names. */
const ON_A_COMPUTER: ReadonlySet<StepFamily> = new Set([
  "command",
  "read",
  "write",
  "edit",
  "searchFiles",
]);

/** Whether a step was for the person's own computer, linked through the desktop app. */
export const onPersonsComputer = ({ tool, args }: { tool: string; args?: Args }): boolean =>
  args?.device === "user" && ON_A_COMPUTER.has(stepFamily(tool));

/** The host of a web address, without "www.". */
export function siteOf(url: string): string | undefined {
  try {
    return new URL(url).hostname.replace(/^www\./, "") || undefined;
  } catch {
    return undefined;
  }
}

const text = (args: Args, ...keys: string[]): string | undefined => {
  for (const key of keys) {
    const value = args?.[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return undefined;
};

/** The short detail a step shows after its words, from its arguments or Hermes's own context. */
export function stepDetail(step: {
  tool: string;
  args?: Args;
  context?: string;
  label?: string;
}): string | undefined {
  const { args } = step;
  const detail = (() => {
    switch (stepFamily(step.tool)) {
      case "command":
        return text(args, "command");
      case "read":
      case "write":
      case "edit": {
        const path = text(args, "path", "file_path", "file");
        return path ? fileName(path) : step.context;
      }
      case "searchFiles":
        return text(args, "pattern", "query");
      case "webSearch":
        return text(args, "query", "q");
      case "webRead":
      case "browser": {
        const url = text(args, "url", "urls");
        return (url && siteOf(url.split(",")[0] ?? url)) ?? step.context;
      }
      case "look": {
        const image = text(args, "image_url");
        return image ? (siteOf(image) ?? fileName(image)) : undefined;
      }
      case "image":
      case "video":
        return text(args, "prompt");
      // The words being said; Hermes's own label for the tool is in Hermes's language, not the person's.
      case "audio":
        return text(args, "text");
      case "ask":
        return text(args, "question") ?? step.context;
      case "knowHow":
      case "skill":
        return text(args, "name", "skill");
      case "chats":
      case "precedent":
        return text(args, "query");
      case "routine":
      case "newBot":
        return text(args, "name");
      case "message":
        return text(args, "to", "agent", "target");
      case "takeover":
        return text(args, "step");
      case "review":
      case "decision":
      case "bring":
      case "report":
        return text(args, "title");
      case "secret":
      case "scan":
      case "settings":
        return text(args, "reason");
      case "plan":
      case "helpers":
      case "share":
      // What these name (a Novogent action, a goal, a message) is an id, not words for a person.
      case "findTool":
      case "workspace":
      case "goal":
      case "react":
        return undefined;
      default:
        return step.label ?? step.context;
    }
  })();
  return detail ? clip(detail) : undefined;
}

/** A step's words: the translation key for its family and phase, and its detail. */
export function stepLabel(
  step: { tool: string; args?: Args; context?: string; label?: string },
  phase: StepPhase,
): { key: `steps.${StepFamily}.${StepPhase}`; detail?: string } {
  const detail = stepDetail(step);
  return { key: `steps.${stepFamily(step.tool)}.${phase}`, ...(detail ? { detail } : {}) };
}

/** What a tool did, for a list of finished calls; a connection's own tool keeps its name. */
export function doneLabel(
  tool: string,
  failed: boolean,
): { key: `steps.${StepFamily}.${"done" | "failed"}` } | { name: string } {
  const family = stepFamily(tool);
  if (family === "other") return { name: readableName(tool) };
  return { key: `steps.${family}.${failed ? "failed" : "done"}` };
}

/** A duration as a chat shows it: seconds under a minute, then minutes, then hours and minutes. */
export function durationParts(seconds: number): { unit: "s" | "m" | "h"; value: number }[] {
  if (seconds < 59.5) return [{ unit: "s", value: Math.max(1, Math.round(seconds)) }];
  const minutes = Math.round(seconds / 60);
  const parts = [
    { unit: "h" as const, value: Math.floor(minutes / 60) },
    { unit: "m" as const, value: minutes % 60 },
  ];
  return parts.filter(({ value }) => value > 0);
}

/** Something a step made that the company keeps, shown in the chat as an event of its own. */
export interface StepEvent {
  event:
    | "routine"
    | "task"
    | "plan"
    | "setup"
    | "escalation"
    | "draft"
    | "takeover"
    | "review"
    | "secret"
    | "scan"
    | "settings"
    | "share"
    | "lesson"
    | ActionPageEvent;
  /** The routine's or the task's name, or the name a Bot gave itself, when the step named one. */
  title: string | null;
  /**
   * The decision an escalation, a held send or a takeover request recorded, which the chat shows
   * waiting or answered.
   */
  decision?: string;
  /** The call a request, an offer or a question on a card was made with, which names it to the server. */
  call?: string;
  /** The page that shows what a Novogent action changed, which the line opens. */
  page?: AppPage;
  /** The lesson a Bot ended, whose card shows what it kept. */
  lesson?: string;
  /** When work in parts was handed over (ms), which tells one plan from a later one of its name. */
  at?: number;
}

const actionPages: Readonly<Record<string, { event: ActionPageEvent; path: string }>> =
  ACTION_PAGES;

/**
 * The line or the card a Novogent action's step shows; of the input the step keeps a new routine's
 * name and an ended lesson's id alone.
 */
function actionEvent(args: Args): StepEvent | null {
  const action = args?.action;
  if (action === "lessons.finish")
    return typeof args?.lesson === "string"
      ? { event: "lesson", title: null, lesson: args.lesson }
      : null;
  const known = typeof action === "string" && Object.hasOwn(actionPages, action);
  const entry = known ? actionPages[action] : undefined;
  const page = entry ? appPage(entry.path) : null;
  return entry && page ? { event: entry.event, title: named(args?.name), page } : null;
}

const named = (value: unknown) => (typeof value === "string" && value.trim() ? clip(value) : null);

/**
 * A finished step that created a routine, opened a task, handed work over in parts, set a Bot made by chat up as the Bot it
 * proposed (Novogent's plugin tool `set_up_bot`), brought a decision to a person (its `escalate`
 * tool), asked a person to take its computer over (`ask_to_take_over`), was held as a draft for
 * a person to send, asked a person for a secret (`request_secret`) or to scan a code with their
 * phone (`request_scan`), offered a person settings (`offer_settings`), asked whether
 * others may know a sentence (`memory_share`), or changed through a Novogent action what a page of the company shows
 * (`ACTION_PAGES`); null for every other step.
 */
export function stepEvent(step: {
  id?: string;
  tool: string;
  status: string;
  at?: number;
  args?: Args;
  decision?: string;
}): StepEvent | null {
  // A request to have the computer taken over shows its card while it runs: the Bot ends its turn.
  if (step.tool === "ask_to_take_over" && step.decision)
    return { event: "takeover", title: named(step.args?.step), decision: step.decision };
  if (step.tool === "ask_review" && step.decision)
    return { event: "review", title: named(step.args?.title), decision: step.decision };
  // A send the company holds ends as a refused call that recorded a draft for a person.
  if (step.decision && step.tool !== "escalate")
    return { event: "draft", title: null, decision: step.decision };
  if (step.status !== "done") return null;
  if (step.tool === "escalate" && step.decision)
    return { event: "escalation", title: named(step.args?.title), decision: step.decision };
  if (step.tool === "request_secret" && step.id)
    return { event: "secret", title: named(step.args?.reason), call: step.id };
  if (step.tool === "request_scan" && step.id)
    return { event: "scan", title: named(step.args?.reason), call: step.id };
  if (step.tool === "offer_settings" && step.id)
    return { event: "settings", title: named(step.args?.reason), call: step.id };
  if (step.tool === "memory_share" && step.id)
    return { event: "share", title: null, call: step.id };
  if (step.tool === "set_up_bot") return { event: "setup", title: named(step.args?.name) };
  if (step.tool === "cronjob_manage" && step.args?.action === "create")
    return { event: "routine", title: named(step.args.name) ?? named(step.args.prompt) };
  if (step.tool === "kanban_create") return { event: "task", title: named(step.args?.title) };
  // Work handed over in parts names its Bots in the parts, which a step does not keep.
  if (step.tool === "assign_work" && typeof step.args?.title === "string" && !step.args.assignee)
    return {
      event: "plan",
      title: step.args.title.trim(),
      ...(step.at ? { at: step.at } : {}),
    };
  if (step.tool === "run_novogent_action") return actionEvent(step.args);
  return null;
}
