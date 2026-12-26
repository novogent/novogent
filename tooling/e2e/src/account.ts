import { randomBytes } from "node:crypto";

import type { StackUrls } from "./stack/stack.ts";

/** The cookie shape Playwright's `storageState` takes. */
export interface StateCookie {
  readonly name: string;
  readonly value: string;
  readonly domain: string;
  readonly path: string;
  readonly expires: number;
  readonly httpOnly: boolean;
  readonly secure: boolean;
  readonly sameSite: "Strict" | "Lax" | "None";
}

export interface StorageState {
  readonly cookies: StateCookie[];
  readonly origins: { origin: string; localStorage: { name: string; value: string }[] }[];
}

export interface Credentials {
  readonly name: string;
  readonly email: string;
  /** Not enumerable, so printing or serializing the object leaves it out. */
  readonly password: string;
}

/**
 * The run's superadmin: the first account of the stack's empty database. A spec may create it
 * through the owner sign-up page; otherwise the first `session()` signs it up through the API.
 */
export interface Owner extends Credentials {
  /** The signed-in browser state, after the first Bot list has attached the development Hermes. */
  session(): Promise<StorageState>;
}

/** Why the stack refused an auth request: the HTTP status and the field-free code. */
export class Refused extends Error {
  readonly status: number;
  readonly code: string | undefined;
  constructor(status: number, code: string | undefined) {
    super(`The smoke stack refused the request (${status} ${code ?? "no code"}).`);
    this.status = status;
    this.code = code;
  }
}

const withPassword = <T extends object>(value: T, password: string): T & { password: string } => {
  Object.defineProperty(value, "password", { value: password, enumerable: false });
  return value as T & { password: string };
};

/**
 * Random credentials for one run. They exist only in this process's memory and
 * in the temporary database the stack deletes; nothing prints or stores them.
 */
export function newCredentials(name = "Smoke check"): Credentials {
  const tag = randomBytes(6).toString("hex");
  return withPassword(
    { name, email: `smoke-${tag}@example.test` },
    randomBytes(24).toString("base64url"),
  );
}

const OWNER_EMAIL = "E2E_OWNER_EMAIL";
const OWNER_PASSWORD = "E2E_OWNER_PASSWORD";

/**
 * Hands the run's owner credentials to the workers. A worker restarts after a failed test and
 * must sign the same owner in again, and the global setup's environment is the one channel
 * Playwright gives it; like the stack's per-run auth secret, it is never written to a file.
 */
export function shareOwner(credentials: Credentials): void {
  process.env[OWNER_EMAIL] = credentials.email;
  process.env[OWNER_PASSWORD] = credentials.password;
}

export function sharedOwner(): Credentials {
  const email = process.env[OWNER_EMAIL];
  const password = process.env[OWNER_PASSWORD];
  if (!email || !password)
    throw new Error(
      "No owner credentials: run specs through `pnpm smoke`, whose global setup creates them.",
    );
  return withPassword({ name: "Smoke check", email }, password);
}

async function codeOf(response: Response): Promise<string | undefined> {
  const body: unknown = await response.json().catch(() => null);
  return typeof body === "object" &&
    body !== null &&
    "code" in body &&
    typeof body.code === "string"
    ? body.code
    : undefined;
}

async function authRequest(urls: StackUrls, path: string, body: object): Promise<StateCookie[]> {
  const response = await fetch(`${urls.server}/api/auth/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: urls.web },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Refused(response.status, await codeOf(response));
  const host = new URL(urls.server).hostname;
  const cookies = response.headers.getSetCookie().map((header) => parseSetCookie(header, host));
  if (cookies.length === 0) throw new Error(`The smoke stack answered ${path} but set no cookie.`);
  return cookies;
}

/**
 * Signs `credentials` up, through an invitation when one is given, else with the run's owner code
 * as the first account's sign-up needs; returns the session cookies.
 */
export function signUp(
  urls: StackUrls,
  credentials: Credentials,
  invitation?: string,
): Promise<StateCookie[]> {
  return authRequest(urls, "sign-up/email", {
    name: credentials.name,
    email: credentials.email,
    password: credentials.password,
    ...(invitation ? { invitation } : { ownerCode: urls.ownerCode }),
  });
}

export function signIn(urls: StackUrls, credentials: Credentials): Promise<StateCookie[]> {
  return authRequest(urls, "sign-in/email", {
    email: credentials.email,
    password: credentials.password,
  });
}

/** A desktop sign-in code as the desktop app gets it: the one to show and the one to poll with. */
export interface DesktopCode {
  readonly userCode: string;
  readonly deviceCode: string;
}

/** Asks for a desktop sign-in code the way the desktop app does. */
export async function requestDesktopCode(urls: StackUrls): Promise<DesktopCode> {
  const response = await fetch(`${urls.server}/api/auth/device/code`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: urls.web },
    body: JSON.stringify({ client_id: "novogent-desktop" }),
  });
  const body: unknown = await response.json().catch(() => null);
  if (
    !response.ok ||
    typeof body !== "object" ||
    body === null ||
    !("user_code" in body) ||
    typeof body.user_code !== "string" ||
    !("device_code" in body) ||
    typeof body.device_code !== "string"
  )
    throw new Refused(response.status, undefined);
  return { userCode: body.user_code, deviceCode: body.device_code };
}

/** Approves or declines a desktop sign-in code as the signed-in person in `cookies`. */
export async function answerDesktopCode(
  urls: StackUrls,
  cookies: readonly StateCookie[],
  userCode: string,
  approve: boolean,
): Promise<void> {
  const headers = {
    origin: urls.web,
    cookie: cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join("; "),
  };
  // Reading the code while signed in ties it to the account, which answering requires.
  const seen = await fetch(
    `${urls.server}/api/auth/device?user_code=${encodeURIComponent(userCode)}`,
    { headers },
  );
  if (!seen.ok) throw new Refused(seen.status, await codeOf(seen));
  const answered = await fetch(`${urls.server}/api/auth/device/${approve ? "approve" : "deny"}`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ userCode }),
  });
  if (!answered.ok) throw new Refused(answered.status, await codeOf(answered));
}

const payloadOf = (body: unknown): unknown =>
  typeof body === "object" && body !== null && "json" in body ? body.json : body;

const payloadCode = (payload: unknown): string | undefined =>
  typeof payload === "object" && payload !== null && "code" in payload
    ? String(payload.code)
    : undefined;

/**
 * The last event of a procedure that streams its progress (oRPC's `event: message` and `done`
 * blocks), read to its end; an `event: error` block is the refusal it ended with.
 */
function lastEvent(stream: string): unknown {
  let last: unknown = null;
  for (const block of stream.split("\n\n")) {
    const lines = block.split("\n");
    const event = lines
      .find((line) => line.startsWith("event:"))
      ?.slice(6)
      .trim();
    const data = lines
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!event || !data) continue;
    const envelope: unknown = JSON.parse(data);
    // oRPC ends a generator that returned void with an empty envelope after its last yield.
    if (
      event === "done" &&
      typeof envelope === "object" &&
      envelope !== null &&
      !("json" in envelope)
    )
      continue;
    const payload = payloadOf(envelope);
    if (event === "error") {
      const status =
        typeof payload === "object" && payload !== null && "status" in payload
          ? Number(payload.status)
          : 500;
      throw new Refused(status, payloadCode(payload));
    }
    last = payload;
  }
  return last;
}

/**
 * Calls an oRPC procedure the way the RPC link does and returns its JSON payload; for a procedure
 * that streams its progress, its last event once the stream ends.
 */
export async function rpc(
  urls: StackUrls,
  path: string,
  input: unknown,
  cookies: readonly StateCookie[] = [],
  timeoutMs = 30_000,
): Promise<unknown> {
  const response = await fetch(`${urls.server}/rpc/${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: urls.web,
      cookie: cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join("; "),
    },
    body: JSON.stringify(input === undefined ? {} : { json: input }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (response.ok && (response.headers.get("content-type") ?? "").includes("text/event-stream"))
    return lastEvent(await response.text());
  const body: unknown = await response.json().catch(() => null);
  const payload = payloadOf(body);
  // The Bot's last reply ended as the message arrived, and nothing was sent: the next one starts a turn.
  if (path === "bots/send" && payloadCode(payload) === "NOT_TAKEN")
    return rpc(urls, path, input, cookies, timeoutMs);
  if (!response.ok) throw new Refused(response.status, payloadCode(payload));
  return payload;
}

/** A well-formed ID for testing a missing Bot. */
export const MISSING_BOT_ID = "b~00000000000000000000000000000000";

function rosterBot(value: unknown) {
  if (
    typeof value !== "object" ||
    value === null ||
    !("id" in value) ||
    typeof value.id !== "string" ||
    !/^b~[a-f0-9]{32}$/.test(value.id) ||
    !("name" in value) ||
    typeof value.name !== "string" ||
    !("profileName" in value) ||
    typeof value.profileName !== "string" ||
    !("isDefault" in value) ||
    typeof value.isDefault !== "boolean"
  )
    throw new Error("The company returned a Bot without a valid identity.");
  return {
    id: value.id,
    name: value.name,
    profileName: value.profileName,
    isDefault: value.isDefault,
  };
}

export async function listedBots(urls: StackUrls, cookies: readonly StateCookie[]) {
  const rows = await rpc(urls, "bots/list", undefined, cookies, 120_000);
  if (!Array.isArray(rows)) throw new Error("Expected the company roster.");
  return rows.map(rosterBot);
}

/** The smoke stack enrolls one development home. Never guess between duplicate profile names. */
export function botByProfile(bots: readonly ReturnType<typeof rosterBot>[], profileName: string) {
  const matches = bots.filter((bot) => bot.profileName === profileName);
  if (matches.length !== 1 || !matches[0])
    throw new Error(`Expected one development Bot for ${profileName}, found ${matches.length}.`);
  return matches[0];
}

export async function developmentBots(stack: StackUrls, owner: Owner) {
  const bots = await listedBots(stack, (await owner.session()).cookies);
  const main = bots.filter((bot) => bot.isDefault);
  if (main.length !== 1 || !main[0]) throw new Error("Expected one main Bot.");
  return {
    main: main[0].id,
    ada: botByProfile(bots, "ada").id,
    bora: botByProfile(bots, "bora").id,
    nameOf(id: string) {
      const bot = bots.find((candidate) => candidate.id === id);
      if (!bot) throw new Error("Missing development Bot.");
      return bot.name;
    },
  };
}

/** The profile name belongs to Hermes. The company assigns the ID used for every later call. */
export async function createBot(
  stack: StackUrls,
  draft: {
    profileName: string;
    name: string;
    hue: number;
    role: string;
    soul: string;
    answerStyle?: { tone: string; length: string; rules: string };
  },
  cookies: readonly StateCookie[],
): Promise<string> {
  const event = await rpc(
    stack,
    "botAdmin/create",
    { ...draft, home: "primary" },
    cookies,
    300_000,
  );
  if (
    typeof event !== "object" ||
    event === null ||
    !("type" in event) ||
    event.type !== "made" ||
    !("saved" in event) ||
    typeof event.saved !== "object" ||
    event.saved === null ||
    !("bot" in event.saved)
  )
    throw new Error("Bot creation ended without a saved Bot.");
  const bot = rosterBot(event.saved.bot);
  if (bot.profileName !== draft.profileName)
    throw new Error("Bot creation returned a different profile.");
  return bot.id;
}

/** Keep the whole operating policy and the revision returned by the same read. */
export async function policyNow(stack: StackUrls, cookies: readonly StateCookie[]) {
  const view = await rpc(stack, "company/policy", undefined, cookies);
  const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);
  if (
    !isRecord(view) ||
    !isRecord(view.policy) ||
    (view.updatedAt !== null && typeof view.updatedAt !== "number")
  )
    throw new Error("The company returned an invalid policy or revision.");
  return { policy: view.policy, updatedAt: view.updatedAt };
}

/** Undo fixture changes against the revision we just compared, even after several edits. */
export async function restorePolicy(
  stack: StackUrls,
  cookies: readonly StateCookie[],
  policy: Record<string, unknown>,
): Promise<void> {
  const current = await policyNow(stack, cookies);
  if (JSON.stringify(current.policy) !== JSON.stringify(policy))
    await rpc(
      stack,
      "company/setPolicy",
      { policy, updatedAt: current.updatedAt },
      cookies,
      120_000,
    );
}

/**
 * Puts a person's appearance back to choices not made, so later tests follow their browser's
 * language and theme again. Take the pages signed in as them to about:blank first: an open app
 * gives its own choices back to the account when it reads it again.
 */
export async function resetAppearance(
  urls: StackUrls,
  cookies: readonly StateCookie[],
): Promise<void> {
  await rpc(
    urls,
    "settings/setAppearance",
    {
      theme: null,
      textSize: null,
      language: null,
      speechLanguage: null,
      timeZone: null,
      listWidth: null,
      listFolded: false,
      railFolded: false,
      columnsHidden: false,
      chatWidth: "usual",
      stepsOpen: false,
      panelWidth: null,
      sectionOrder: [],
      foldedSections: [],
      pinnedChats: [],
    },
    cookies,
  );
}

/** Whether the installation still takes its first account's sign-up. */
export async function takesOwnerSignUp(urls: StackUrls): Promise<boolean> {
  const status = await rpc(urls, "access/status", undefined);
  return typeof status === "object" && status !== null && "signUp" in status
    ? status.signUp === "owner"
    : false;
}

type Right = "message" | "share" | "assign" | "manage";
export type InvitedBots = { botId: string; rights: Record<Right, boolean> }[];

/**
 * A new invitation link's token, created as the signed-in superadmin whose cookies are given. The
 * account it makes works with every Bot of the stack, unless `bots` names what it gets.
 */
export async function createInvitationToken(
  urls: StackUrls,
  cookies: readonly StateCookie[],
  label?: string,
  bots?: InvitedBots,
): Promise<string> {
  const all = { message: true, share: true, assign: true, manage: true };
  const given =
    bots ??
    ((await rpc(urls, "bots/list", undefined, cookies)) as { id: string }[]).map(({ id }) => ({
      botId: id,
      rights: all,
    }));
  const input = { bots: given, ...(label ? { label } : {}) };
  const created = await rpc(urls, "invitations/create", input, cookies);
  if (typeof created !== "object" || created === null || !("token" in created))
    throw new Error("The smoke stack created an invitation without a token.");
  return String(created.token);
}

/**
 * The run's owner. Its session signs in, or signs the owner up when the installation still takes
 * the owner sign-up, then lists the Bots once: the first list starts the development Hermes
 * gateway, which can take longer than a spec's wait.
 */
export function createOwner(urls: StackUrls, credentials: Credentials): Owner {
  let pending: Promise<StorageState> | undefined;
  const open = async (): Promise<StorageState> => {
    let cookies: StateCookie[];
    try {
      cookies = await signIn(urls, credentials);
    } catch (error) {
      if (!(error instanceof Refused) || !(await takesOwnerSignUp(urls))) throw error;
      cookies = await signUp(urls, credentials);
    }
    await rpc(urls, "bots/list", undefined, cookies, 120_000);
    // "Not now" to the app's notification offer, which otherwise lands over a later test's page.
    const answered = { name: "novogent:notifications:v2", value: "off" };
    return { cookies, origins: [{ origin: urls.web, localStorage: [answered] }] };
  };
  const owner = {
    name: credentials.name,
    email: credentials.email,
    session: () => {
      pending ??= open().catch((error: unknown) => {
        pending = undefined;
        throw error;
      });
      return pending;
    },
  };
  return withPassword(owner, credentials.password);
}

function parseSetCookie(header: string, host: string): StateCookie {
  const [pair = "", ...attributes] = header.split(";").map((part) => part.trim());
  const split = pair.indexOf("=");
  const cookie = {
    name: pair.slice(0, split),
    value: pair.slice(split + 1),
    domain: host,
    path: "/",
    expires: -1,
    httpOnly: false,
    secure: false,
    sameSite: "Lax" as StateCookie["sameSite"],
  };
  for (const attribute of attributes) {
    const [key = "", value = ""] = attribute.split("=", 2);
    switch (key.toLowerCase()) {
      case "path":
        cookie.path = value || "/";
        break;
      case "httponly":
        cookie.httpOnly = true;
        break;
      case "secure":
        cookie.secure = true;
        break;
      case "samesite": {
        const normalized = value.toLowerCase();
        cookie.sameSite =
          normalized === "none" ? "None" : normalized === "strict" ? "Strict" : "Lax";
        break;
      }
      case "max-age":
        cookie.expires = Math.floor(Date.now() / 1000) + Number(value);
        break;
      case "expires":
        if (cookie.expires === -1) cookie.expires = Math.floor(Date.parse(value) / 1000);
        break;
    }
  }
  return cookie;
}
