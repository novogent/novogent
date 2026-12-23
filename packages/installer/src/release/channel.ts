import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

/**
 * Where releases are published: the GitHub repository Novogent's desktop app already updates from.
 * The package is not taken from npm, whose name `novogent` is not registered: whoever registered it
 * would decide what the address serves. The signature holds wherever the files lie.
 */
export const RELEASE_REPOSITORY = "https://github.com/novogent/novogent";

/** The envelope's file name in a release; the newest release's is what installations ask for. */
export const ENVELOPE_NAME = "novogent-release.json";
export const CHANNEL_URL = `${RELEASE_REPOSITORY}/releases/latest/download/${ENVELOPE_NAME}`;

export const packageName = (version: string): string => `novogent-${version}.tgz`;
export const packageUrl = (version: string): string =>
  `${RELEASE_REPOSITORY}/releases/download/v${version}/${packageName(version)}`;

/** GitHub and the storage it sends a release's files from; nothing else is asked. */
const HOSTS: ReadonlySet<string> = new Set([
  "github.com",
  "release-assets.githubusercontent.com",
  "objects.githubusercontent.com",
]);
const MAX_REDIRECTS = 5;

/** The channel did not answer, or answered with something that is not taken. */
export class ChannelError extends Error {
  override name = "ChannelError";
  constructor(
    readonly reason: "unreachable" | "host" | "size" | "hash",
    detail?: string,
  ) {
    super(detail ?? `The release channel failed: ${reason}`);
  }
}

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

function allowed(address: string): string {
  const url = URL.canParse(address) ? new URL(address) : null;
  if (
    !url ||
    url.protocol !== "https:" ||
    !HOSTS.has(url.hostname) ||
    url.port !== "" ||
    url.username !== "" ||
    url.password !== ""
  )
    throw new ChannelError("host");
  return url.href;
}

/**
 * Asks for a file of a release and follows redirects only among `HOSTS`. The request says nothing
 * about the installation: no version, no id, and the same words from every one.
 */
async function ask(address: string, signal: AbortSignal, fetcher: Fetch): Promise<Response> {
  let url = allowed(address);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    let response: Response;
    try {
      response = await fetcher(url, {
        redirect: "manual",
        signal,
        credentials: "omit",
        headers: { accept: "application/octet-stream", "user-agent": "Novogent" },
      });
    } catch (error) {
      throw new ChannelError("unreachable", error instanceof Error ? error.message : String(error));
    }
    if (response.status < 300 || response.status >= 400) {
      if (response.ok && response.body) return response;
      await response.body?.cancel();
      throw new ChannelError("unreachable", `The release channel answered ${response.status}`);
    }
    await response.body?.cancel();
    const next = response.headers.get("location");
    if (!next || !URL.canParse(next, url)) throw new ChannelError("host");
    url = allowed(new URL(next, url).href);
  }
  throw new ChannelError("host");
}

/** A response's bytes, refused as soon as there are more than `max`, whatever its headers say. */
async function* bounded(response: Response, max: number): AsyncGenerator<Uint8Array> {
  let size = 0;
  for await (const chunk of response.body!) {
    size += chunk.byteLength;
    if (size > max) throw new ChannelError("size");
    yield chunk;
  }
}

/** A broken connection is the channel's failure; anything else (a full disk) keeps its own words. */
const asChannelError = (error: unknown): unknown =>
  error instanceof TypeError || (error instanceof Error && /^(Abort|Timeout)/.test(error.name))
    ? new ChannelError("unreachable", error.message)
    : error;

/** Reads a small file of the channel as text. */
export async function readChannel(
  url: string,
  maxBytes: number,
  fetcher: Fetch = fetch,
): Promise<string> {
  try {
    const response = await ask(url, AbortSignal.timeout(30_000), fetcher);
    const parts: Uint8Array[] = [];
    for await (const chunk of bounded(response, maxBytes)) parts.push(chunk);
    return Buffer.concat(parts).toString("utf8");
  } catch (error) {
    throw asChannelError(error);
  }
}

/** Downloads a release's package to `file` and refuses it unless it is the one that was signed. */
export async function downloadPackage(
  signed: { url: string; sha512: string; bytes: number },
  file: string,
  fetcher: Fetch = fetch,
): Promise<void> {
  const hash = createHash("sha512");
  let size = 0;
  try {
    const response = await ask(signed.url, AbortSignal.timeout(30 * 60_000), fetcher);
    await pipeline(
      Readable.from(bounded(response, signed.bytes)),
      async function* (source: AsyncIterable<Uint8Array>) {
        for await (const chunk of source) {
          hash.update(chunk);
          size += chunk.byteLength;
          yield chunk;
        }
      },
      createWriteStream(file, { mode: 0o600, flags: "wx" }),
    );
  } catch (error) {
    throw asChannelError(error);
  }
  if (size !== signed.bytes) throw new ChannelError("size");
  if (hash.digest("hex") !== signed.sha512) throw new ChannelError("hash");
}
