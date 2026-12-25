import { BindingError } from "../company/bindings";
import { budgetDesk } from "../company/budget";
import { runMessage } from "../company/chat-dispatch";
import type { CompanySource } from "../company/installations";

/**
 * Asks a chat's own agent a side question with the server's words, which costs a model call. Null
 * when it gave no answer, or while a pause or a budget keeps the Bot from working.
 */
export async function askBeside(
  source: CompanySource,
  botId: string,
  topic: string | null,
  text: string,
): Promise<string | null> {
  if (!(await budgetDesk(source).canStart(botId))) return null;
  const result = await runMessage(source, botId, { op: "lookout", topic, text });
  if (result.op !== "lookout") throw new BindingError("mismatch");
  return result.text;
}
