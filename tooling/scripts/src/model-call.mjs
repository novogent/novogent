/**
 * The one Messages API request the evaluation runners make: a single user
 * prompt under a system prompt, answered as text. Raw `fetch` keeps this
 * package dependency-free; `fetchImpl` lets tests stub the transport.
 */
export const endpoint = "https://api.anthropic.com/v1/messages";
export const defaultModel = "claude-sonnet-5-5";
/** Room for adaptive thinking before the short JSON answer; an answer cut off here is an error, not a guess. */
export const maxTokens = 2048;

/**
 * Sampling parameters are left at their defaults because current models
 * reject non-default values; the reply cache, not temperature, keeps reruns
 * stable.
 */
export async function callModel({ model, system, prompt, apiKey, fetchImpl = globalThis.fetch }) {
  const response = await fetchImpl(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!response.ok)
    throw new Error(`Messages API ${response.status}: ${(await response.text()).slice(0, 200)}`);
  const payload = await response.json();
  if (payload?.stop_reason === "refusal")
    throw new Error(
      `Messages API refused the case (${payload.stop_details?.category ?? "no category"})`,
    );
  if (payload?.stop_reason === "max_tokens")
    throw new Error(`Messages API reply hit max_tokens (${maxTokens}) before the answer ended`);
  return (Array.isArray(payload?.content) ? payload.content : [])
    .filter((block) => block?.type === "text")
    .map((block) => block.text)
    .join("")
    .trim();
}
