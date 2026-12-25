import type { ToolArgs } from "@novogent/hermes";

// Whether a step may have reached somebody outside: sent, posted, ordered or paid. Hermes says
// nothing of the kind about a tool, so this reads its name and arguments, and what it cannot read
// counts as outside. A wrong yes asks a person once more; a wrong no could send something twice.

/** Hermes's and Novogent's own tools that read, or change only the workspace itself. */
const INSIDE =
  /^(?:read_file|write_file|patch|edit_file|str_replace|search_files|web_search|x_search|web_extract|vision_analyze|image_generate|video_(?:analyze|generate)|text_to_speech|delegate_task|todo|todo_list|clarify|memory(?:_\w+)?|keep_notes|skill\w*|session_search|cronjob\w*|kanban_\w+|assign_work|process|process_manage|message_agent|ask_teammate|tool_(?:search|describe)|find_novogent_action|update_directory|manage_connections|ask_to_take_over|ask_review|request_(?:secret|scan)|offer_settings|check_reply|set_up_bot|record_decision|escalate|raise_card|find_precedent|report_metric|publish_report|react_(?:with_emoji|to_message))$/;

/** A command or a program that talks to another computer. */
const NETWORK =
  /https?:|\b(?:curl|wget|ssh|scp|sftp|rsync|s?mail|sendmail|mailx|mutt|smtp\w*|himalaya|gh|git\s+push|publish|deploy|requests|urllib\w*|httpx|aiohttp|axios|fetch|socket|stripe|twilio|slack|telegram|aws|gcloud|kubectl)\b/i;

/** What acts on a page or in an app; everything else there only looks. */
const PRESSES =
  /click|type|press|fill|submit|select|check|drag|key|set_value|evaluate|enter|run_steps/i;

const OUTWARD_VERB =
  /(?:^|[_\W])(?:send|reply|forward|post|publish|share|invite|submit|pay|charge|refund|order|buy|book|create|update|delete|remove|cancel|add|set|write|call|execute|run)(?:$|[_\W])/i;
const READING_VERB =
  /(?:^|[_\W])(?:get|list|search|read|fetch|find|query|view|show|look|lookup|describe|check|count|status|download)(?:$|[_\W])/i;
/** The actions of Novogent itself that leave the workspace. */
const OUTWARD_ACTION = /(?:send|publish|post|invite|share|submit|pay)/i;

/** Whether `text` matches; an argument that is missing or was cut may hold what decides it. */
const says = (pattern: RegExp, text: ToolArgs[string] | undefined) =>
  typeof text !== "string" || text.endsWith("…") || pattern.test(text);

/** `get_messages` as `getMessages`, so both spellings read as the same words. */
const words = (name: string) => name.replace(/([a-z\d])([A-Z])/g, "$1_$2");

export function mayReachOutside({
  tool,
  args,
}: {
  tool: string;
  args?: ToolArgs | undefined;
}): boolean {
  if (INSIDE.test(tool)) return false;
  if (tool === "terminal" || tool === "shell") return says(NETWORK, args?.command);
  if (tool === "execute_code") return says(NETWORK, args?.code);
  if (tool === "computer_use") return says(PRESSES, args?.action) || args?.action === "program";
  if (tool === "browser_exec") return says(PRESSES, args?.code);
  if (tool.startsWith("browser"))
    return !/navigate|snapshot|scroll|back|vision|console|image/.test(tool);
  if (tool === "run_novogent_action") return says(OUTWARD_ACTION, args?.action);
  const name = words(tool);
  return OUTWARD_VERB.test(name) || !READING_VERB.test(name);
}
