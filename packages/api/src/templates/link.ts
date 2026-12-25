import { templates } from "@novogent/hermes";

import { templateLinkPayloadSchema, type PrivateCount } from "../schemas/templates";

/** Where another Novogent reads a shared template, without a session: the token is the key. */
export const TEMPLATE_ROUTE = "/api/templates/:token";
export const TEMPLATE_TOKEN = /^[\w-]{43}$/;

const LINK_PATH = /\/api\/templates\/([\w-]{43})\/?$/;
const FETCH_TIMEOUT_MS = 20_000;
// The JSON around the files adds escapes; the files themselves are held to the template size.
const PAYLOAD_MAX_BYTES = templates.TEMPLATE_MAX_BYTES * 2;

/** A pasted link as an address; one written without a scheme is read as https. */
function addressOf(link: string): URL | null {
  const trimmed = link.trim();
  try {
    return new URL(/^[a-z][a-z\d+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
}

/** The body as text, refused once it passes `max` bytes. */
async function cappedText(response: Response, max: number): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new templates.TemplateError("too-big", "The template is larger than 4 MB");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function fetchShared(
  url: URL,
): Promise<{ files: templates.TemplateFile[]; replaced: PrivateCount[] }> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch (error) {
    throw new templates.TemplateError("unreachable", "The link could not be reached", {
      cause: error,
    });
  }
  if (response.status === 404) throw new templates.TemplateError("gone", "The link was stopped");
  if (!response.ok) {
    throw new templates.TemplateError("unreachable", `The link answered ${response.status}`);
  }
  let payload: unknown;
  try {
    payload = JSON.parse(await cappedText(response, PAYLOAD_MAX_BYTES));
  } catch (error) {
    if (error instanceof templates.TemplateError) throw error;
    throw new templates.TemplateError("not-template", "The link holds no template", {
      cause: error,
    });
  }
  const parsed = templateLinkPayloadSchema.safeParse(payload);
  if (!parsed.success)
    throw new templates.TemplateError("not-template", "The link holds no template");
  return { files: templates.templateFiles(parsed.data.files), replaced: parsed.data.replaced };
}

/**
 * The files behind a template link: another Novogent's shared template, or a Hermes distribution's
 * git repository (https only), with the names of what else the repository ships and what the
 * template's owner says they replaced.
 */
export async function readLink(link: string): Promise<{
  source: "novogent" | "hermes";
  files: templates.TemplateFile[];
  others: string[];
  replaced: PrivateCount[];
}> {
  const url = addressOf(link);
  if (!url || (url.protocol !== "https:" && url.protocol !== "http:")) {
    throw new templates.TemplateError("unreachable", "Not a web address");
  }
  if (LINK_PATH.test(url.pathname)) {
    return { source: "novogent", ...(await fetchShared(url)), others: [] };
  }
  return { source: "hermes", ...(await templates.cloneDistribution(url.href)), replaced: [] };
}
