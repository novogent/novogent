import {
  APP_COLLECTIONS_MAX,
  APP_PROMPT_GAP_MS,
  APP_PROMPT_MAX,
  APP_UPLOAD_LIMITS,
  appAskInputSchema,
  appBackendInputSchema,
  appPagePathSchema,
  type OpenApp,
} from "@novogent/api/schemas/apps";
import type { AppRouterClient } from "@novogent/api/routers/index";

import type { FrameTheme, PageFontFace } from "../chat/frame.ts";
import { readPoint, type PointCommand, type PointReport } from "../chat/point.ts";
import { readerZone } from "../reader-clock.ts";

// A company app's page (ADR-028) runs in a frame of its own origin-less kind: it reaches the company
// only through this bridge, which its host (Novogent's page, the phone app through ./carrier)
// answers as the person looking at it. The server puts `APP_BRIDGE` (./bridge-script) first in the page's head;
// `createAppHost` is the host's half, the same on every client.

/** What a page may ask the person to take with Novogent's own camera or recorder. */
export type AppCapture = "photo" | "audio";

/** A message the app's page posts to its host. */
export type AppMessage =
  | { type: "novogent:ready" }
  | { type: "novogent:call"; id: number; action: string; input: unknown }
  | {
      type: "novogent:backend";
      id: number;
      method: string;
      path: string;
      query: unknown;
      body: unknown;
    }
  | { type: "novogent:send"; id: number; prompt: string }
  /** The page asks the model of the app's Bot and waits for its answer. */
  | { type: "novogent:ask"; id: number; prompt: string; schema: unknown }
  /** The page puts a file into one of its collections. */
  | { type: "novogent:upload"; id: number; collection: string; name: string; file: Blob }
  /** The page reads a file kept in the app. */
  | { type: "novogent:file"; id: number; file: string }
  /** The page asks the person for a photo or a voice recording, which Novogent takes. */
  | { type: "novogent:capture"; id: number; kind: AppCapture }
  /** The page hands over a file to download, where the frame it is in cannot download by itself. */
  | { type: "novogent:save"; name: string; file: Blob }
  /** The page follows a collection's records from now on, or no longer with `on` false. */
  | { type: "novogent:watch"; collection: string; on: boolean }
  | { type: "novogent:navigate"; to: string }
  | { type: "novogent:page"; page: string; replace: boolean }
  | { type: "novogent:storage"; key: string; value: string | null }
  /** The page holds words the person typed and did not save, or with `on` false no longer. */
  | { type: "novogent:typed"; on: boolean }
  /** The person points at a part of the page, for a comment to the app's Bot. */
  | PointReport
  | { type: "novogent:problem"; kind: "error" | "call"; message: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The bridge's message in `data`, or null for anything else a page could post. */
export function readAppMessage(data: unknown): AppMessage | null {
  let value = data;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!isRecord(value)) return null;
  const { id } = value;
  const counted = typeof id === "number" && Number.isSafeInteger(id);
  switch (value.type) {
    case "novogent:ready":
      return { type: value.type };
    case "novogent:call":
      return counted && typeof value.action === "string"
        ? { type: value.type, id: id as number, action: value.action, input: value.input }
        : null;
    case "novogent:backend":
      return counted && typeof value.method === "string" && typeof value.path === "string"
        ? {
            type: value.type,
            id: id as number,
            method: value.method,
            path: value.path,
            query: value.query,
            body: value.body,
          }
        : null;
    case "novogent:send":
      return counted && typeof value.prompt === "string"
        ? { type: value.type, id: id as number, prompt: value.prompt }
        : null;
    case "novogent:ask":
      return counted && typeof value.prompt === "string"
        ? { type: value.type, id: id as number, prompt: value.prompt, schema: value.schema }
        : null;
    case "novogent:upload":
      return counted &&
        typeof value.collection === "string" &&
        typeof value.name === "string" &&
        value.file instanceof Blob
        ? {
            type: value.type,
            id: id as number,
            collection: value.collection,
            name: value.name,
            file: value.file,
          }
        : null;
    case "novogent:file":
      return counted && typeof value.file === "string"
        ? { type: value.type, id: id as number, file: value.file }
        : null;
    case "novogent:capture":
      return counted && (value.kind === "photo" || value.kind === "audio")
        ? { type: value.type, id: id as number, kind: value.kind }
        : null;
    case "novogent:save":
      return typeof value.name === "string" && value.file instanceof Blob
        ? { type: value.type, name: value.name, file: value.file }
        : null;
    case "novogent:watch":
      return typeof value.collection === "string"
        ? { type: value.type, collection: value.collection, on: value.on === true }
        : null;
    case "novogent:navigate":
      return typeof value.to === "string" ? { type: value.type, to: value.to } : null;
    case "novogent:page":
      return typeof value.page === "string"
        ? { type: value.type, page: value.page, replace: value.replace === true }
        : null;
    case "novogent:storage":
      return typeof value.key === "string" &&
        (typeof value.value === "string" || value.value === null)
        ? { type: value.type, key: value.key, value: value.value }
        : null;
    case "novogent:typed":
      return typeof value.on === "boolean" ? { type: value.type, on: value.on } : null;
    case "novogent:problem":
      return (value.kind === "error" || value.kind === "call") && typeof value.message === "string"
        ? { type: value.type, kind: value.kind, message: value.message }
        : null;
    default:
      return readPoint(value);
  }
}

/** Why a call or a prompt did not reach its end, as the page's `error.code` reads it. */
export interface AppCallError {
  code: string;
  message: string;
}

/** A message the host posts to the app's page. */
export type AppHostMessage =
  | {
      type: "novogent:hello";
      app: { name: string; title: string; version: string };
      person: { id: string; name: string };
      locale: string;
      /** The reader's time zone, which the page's dates are written in. */
      timeZone: string;
      theme: FrameTheme;
      /** The app's page the person is on, `""` for its home. */
      page: string;
      storage: Record<string, string>;
      fonts: PageFontFace[];
      /** The host takes the page's downloads, which its frame cannot keep. */
      saves: boolean;
    }
  | { type: "novogent:theme"; theme: FrameTheme }
  /** The person opened another of the app's pages from Novogent: its rail, Back or an address. */
  | { type: "novogent:page"; page: string }
  /** Records of a collection the page follows changed; it reads them again. */
  | { type: "novogent:records"; collection: string }
  /** Lets the person point at a part of the page, or shows them one. */
  | PointCommand
  | { type: "novogent:result"; id: number; ok: true; value: unknown }
  | { type: "novogent:result"; id: number; ok: false; error: AppCallError };

/**
 * The parts of Novogent a page may lead the person to: where work is read and answered. The rest is
 * out, because an address can carry what a person then approves: a device's code, an invitation, a
 * template link, a setting.
 */
const OPEN_TO_PAGES: ReadonlySet<string> = new Set([
  "",
  "apps",
  "board",
  "bots",
  "company",
  "files",
  "groups",
  "routines",
  "waiting",
]);
const PREFILLED = /^\/bots\/(?:new|from-link)(?:\/|$)/;
/**
 * What an address may choose on those pages: which item, view or period is shown. A key that fills
 * in what the person then sends or saves (`text`, `people`, `add`) is dropped.
 */
const SHOWN_BY_SEARCH: ReadonlySet<string> = new Set([
  "all",
  "app",
  "bot",
  "card",
  "column",
  "day",
  "days",
  "goal",
  "kind",
  "open",
  "path",
  "routine",
  "skill",
  "sort",
  "span",
  "view",
  "week",
  "when",
]);

/** Where in Novogent `to` leads, for a page that asks to go there; null for a place it may not name. */
export function appDestination(to: string): string | null {
  if (!/^\/(?![/\\])[^\s\\]*$/.test(to) || to.length > 512) return null;
  try {
    // Read as a browser will, so `/board/../device` is `/device` here too.
    const { pathname, searchParams, hash } = new URL(to, "https://novogent.invalid");
    if (pathname.startsWith("//")) return null;
    // The router tells neither capitals nor doubled slashes apart, so neither does this.
    const path = decodeURIComponent(pathname)
      .toLowerCase()
      .replace(/\/{2,}/g, "/");
    if (!OPEN_TO_PAGES.has(path.split("/")[1] ?? "") || PREFILLED.test(path)) return null;
    const kept = [...searchParams].filter(([key]) => SHOWN_BY_SEARCH.has(key));
    const search = kept.length > 0 ? `?${new URLSearchParams(kept)}` : "";
    return `${pathname}${search}${hash}`;
  } catch {
    return null;
  }
}

/** Where a host keeps one app's storage for this person on this device. */
export interface AppStorage {
  read(): Record<string, string>;
  write(values: Record<string, string>): void;
}

/** The most an app keeps in its storage on one device, in characters. */
export const APP_STORAGE_MAX = 256 * 1024;

/** The most problems one opening of an app reports, so a page that throws in a loop is heard once. */
const PROBLEMS_PER_OPEN = 20;
/** How long problems gather before they are reported together. */
const PROBLEM_BATCH_MS = 2_000;

type AppClient = Pick<AppRouterClient, "apps">;

/**
 * The host's half of the bridge for one opened app: it greets the page, runs its calls through
 * `apps.call`, hands its prompts to the app's Bot, keeps its storage, keeps the app's page and
 * Novogent's address in step, and reports its problems.
 */
export function createAppHost({
  client,
  app,
  person,
  locale,
  page: opened,
  post: deliver,
  pressed,
  pressedInside,
  navigate,
  openPage,
  storage,
  fonts,
  followRecords,
  capture,
  save,
  typed,
  onPoint,
}: {
  client: AppClient;
  app: OpenApp & { name: string };
  person: { id: string; name: string };
  locale: string;
  /** The app's page the person opened, `""` for its home. */
  page: string;
  /** Posts a message into the frame. */
  post: (message: AppHostMessage) => void;
  /**
   * Whether the person pressed something just now. A page that only opened does not take them
   * elsewhere; a device that cannot tell answers true. `what` is what the page would do then: the
   * place it opens or the name of the file it saves.
   */
  pressed: (what: string) => boolean | Promise<boolean>;
  /** The same of a press inside the app's own frame, which writing `prompt` to its Bot takes. */
  pressedInside: (prompt: string) => Promise<boolean>;
  navigate: (to: string) => void;
  /** Moves Novogent's address to the app's page the app shows, in place of the last with `replace`. */
  openPage: (page: string, replace: boolean) => void;
  storage: AppStorage;
  fonts: () => Promise<PageFontFace[]>;
  /** Follows the app's records (`followAppRecords`), a collection or, with null, all of them. */
  followRecords: (onChange: (collection: string | null) => void) => () => void;
  /**
   * Takes a photo or a recording in Novogent's own window and resolves to it, or to null when the
   * person closes it. The page never holds the camera or the microphone: browsers refuse both to a
   * frame without an origin, and what the person has not confirmed never reaches the app.
   */
  capture: (kind: AppCapture) => Promise<File | null>;
  /** Takes a file the page downloads, for a host whose frame downloads nothing by itself. */
  save?: (name: string, file: Blob) => void;
  /** Hears whether the page holds words the person typed and did not save. */
  typed?: (unsaved: boolean) => void;
  /** Hears the page while the person points at a part of it: a claim of the page, to be shown first. */
  onPoint?: (report: PointReport) => void;
}) {
  let theme: FrameTheme | null = null;
  const bridge = {
    app: app.name,
    grant: app.grant,
    // Named only on purpose: a page left open past a publish must be opened again.
    ...(app.earlier ? { version: app.version } : {}),
  };
  let closed = false;
  const post = (message: AppHostMessage) => {
    if (!closed) deliver(message);
  };
  // The page the app shows, which the address follows; one the address moves to is handed over.
  let page = opened;
  let ready = false;
  let greeted = false;
  /** What the page's picker was asked before the page was greeted. */
  let asked: PointCommand | null = null;
  let lastPrompt = 0;
  let reported = 0;
  let batch: { kind: "error" | "call"; message: string }[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  const values = storage.read();
  const watched = new Set<string>();
  let unfollow: (() => void) | null = null;

  const watch = (collection: string, on: boolean) => {
    if (on) watched.add(collection);
    else watched.delete(collection);
    if (watched.size === 0) {
      unfollow?.();
      unfollow = null;
    } else
      unfollow ??= followRecords((changed) => {
        for (const each of watched)
          if (changed === null || changed === each)
            post({ type: "novogent:records", collection: each });
      });
  };

  const flush = () => {
    timer = null;
    const problems = batch;
    batch = [];
    if (problems.length > 0)
      void client.apps.report({ ...bridge, version: app.version, problems }).catch(() => undefined);
  };
  const problem = (kind: "error" | "call", message: string) => {
    if (closed || reported >= PROBLEMS_PER_OPEN) return;
    reported += 1;
    batch.push({ kind, message: message.trim().slice(0, 500) || "Unknown error" });
    if (batch.length >= 10) flush();
    else timer ??= setTimeout(flush, PROBLEM_BATCH_MS);
  };

  const fail = (id: number, code: string, message: string) =>
    post({ type: "novogent:result", id, ok: false, error: { code, message } });

  const greet = async () => {
    if (!theme) return;
    greeted = true;
    post({
      type: "novogent:hello",
      app: { name: app.name, title: app.title, version: app.version },
      person,
      locale,
      timeZone: readerZone(),
      theme,
      page,
      storage: values,
      fonts: await fonts().catch(() => []),
      saves: save !== undefined,
    });
    if (asked) post(asked);
    asked = null;
  };

  const run = async (id: number, action: string, input: unknown) => {
    try {
      const value = await client.apps.call({ ...bridge, action, input });
      post({ type: "novogent:result", id, ok: true, value: value.result });
    } catch (error) {
      const code =
        isRecord(error) && typeof error.code === "string" ? error.code : "INTERNAL_SERVER_ERROR";
      const message = error instanceof Error ? error.message : String(error);
      problem("call", `${action}: ${code} ${message}`);
      fail(id, code, message);
    }
  };

  // The answer comes back with its status; the page's bridge rejects one outside 2xx.
  const backend = async (message: Extract<AppMessage, { type: "novogent:backend" }>) => {
    const where = `${message.method} /${message.path}`;
    const request = appBackendInputSchema.safeParse({
      ...bridge,
      method: message.method.toUpperCase(),
      path: message.path.replace(/^\/+/, ""),
      query: message.query ?? undefined,
      body: message.body ?? undefined,
    });
    if (!request.success) {
      const issue = request.error.issues[0];
      return fail(message.id, "BAD_REQUEST", `${issue?.path.join(".")}: ${issue?.message}`);
    }
    try {
      const answer = await client.apps.backend(request.data);
      post({ type: "novogent:result", id: message.id, ok: true, value: answer });
    } catch (error) {
      const code =
        isRecord(error) && typeof error.code === "string" ? error.code : "INTERNAL_SERVER_ERROR";
      const text = error instanceof Error ? error.message : String(error);
      problem("call", `server part ${where}: ${code} ${text}`);
      fail(message.id, code, text);
    }
  };

  const ask = async (message: Extract<AppMessage, { type: "novogent:ask" }>) => {
    const { id } = message;
    const request = appAskInputSchema.safeParse({
      ...bridge,
      prompt: message.prompt,
      schema: message.schema ?? undefined,
    });
    if (!request.success) {
      const issue = request.error.issues[0];
      return fail(id, "BAD_REQUEST", `${issue?.path.join(".")}: ${issue?.message}`);
    }
    try {
      const { text, data } = await client.apps.ask(request.data);
      post({ type: "novogent:result", id, ok: true, value: request.data.schema ? data : text });
    } catch (error) {
      const code =
        isRecord(error) && typeof error.code === "string" ? error.code : "INTERNAL_SERVER_ERROR";
      const text = error instanceof Error ? error.message : String(error);
      // A limit is the app working as set, not a fault for its Bot to fix.
      if (code !== "TOO_MANY_REQUESTS") problem("call", `ask: ${code} ${text}`);
      fail(id, code, text);
    }
  };

  const answer = async (id: number, what: string, work: () => Promise<unknown>) => {
    try {
      post({ type: "novogent:result", id, ok: true, value: await work() });
    } catch (error) {
      const code =
        isRecord(error) && typeof error.code === "string" ? error.code : "INTERNAL_SERVER_ERROR";
      const text = error instanceof Error ? error.message : String(error);
      problem("call", `${what}: ${code} ${text}`);
      fail(id, code, text);
    }
  };

  const upload = (message: Extract<AppMessage, { type: "novogent:upload" }>) => {
    const { id, collection, name, file } = message;
    if (file.size > APP_UPLOAD_LIMITS.fileBytes)
      return fail(
        id,
        "PAYLOAD_TOO_LARGE",
        `A file holds at most ${APP_UPLOAD_LIMITS.fileBytes / 1024 ** 2} MB.`,
      );
    void answer(id, `files("${collection}").put`, () =>
      client.apps.files.put({
        ...bridge,
        collection,
        // A phone's file is an address, not bytes, so one that has its name stays as it is.
        file:
          file instanceof File && file.name === name
            ? file
            : new File([file], name, { type: file.type }),
      }),
    );
  };

  /** Does `work` when the person pressed something just now; else the app's Bot hears why not. */
  const onPress = async (what: string, call: string, work: () => void) => {
    const pressing = await pressed(what);
    if (closed) return;
    if (pressing) work();
    else problem("error", `${call}: call it from a press, such as a button's click.`);
  };

  let capturing = false;
  const take = async (id: number, kind: AppCapture) => {
    if (capturing)
      return fail(id, "TOO_MANY_REQUESTS", "The person is still taking the one before.");
    capturing = true;
    try {
      await answer(id, `capture("${kind}")`, () => capture(kind));
    } finally {
      capturing = false;
    }
  };

  const send = async (id: number, prompt: string) => {
    const text = prompt.trim();
    if (!text) return fail(id, "BAD_REQUEST", "The prompt is empty.");
    if (text.length > APP_PROMPT_MAX)
      return fail(id, "BAD_REQUEST", `A prompt holds at most ${APP_PROMPT_MAX} characters.`);
    if (!(await pressedInside(text)))
      return fail(id, "NEEDS_PRESS", "Call send from a press, such as a button's click.");
    const wait = lastPrompt + APP_PROMPT_GAP_MS - Date.now();
    if (wait > 0) return fail(id, "TOO_MANY_REQUESTS", `Wait ${wait} ms before the next prompt.`);
    lastPrompt = Date.now();
    try {
      await client.apps.prompt({ ...bridge, prompt: text });
      post({ type: "novogent:result", id, ok: true, value: null });
    } catch (error) {
      fail(id, "UNDELIVERED", error instanceof Error ? error.message : String(error));
    }
  };

  const keep = (key: string, value: string | null) => {
    if (value === null) delete values[key];
    else values[key] = value;
    if (JSON.stringify(values).length > APP_STORAGE_MAX) {
      delete values[key];
      problem("error", `The app's storage holds at most ${APP_STORAGE_MAX} characters.`);
      return;
    }
    storage.write(values);
  };

  return {
    /** Takes a message the frame posted; anything the bridge does not send is dropped. */
    receive(data: unknown): void {
      if (closed) return;
      const message = readAppMessage(data);
      if (!message || (!ready && message.type !== "novogent:ready")) return;
      switch (message.type) {
        case "novogent:ready":
          if (ready) return;
          ready = true;
          void greet();
          return;
        case "novogent:call":
          void run(message.id, message.action, message.input);
          return;
        case "novogent:backend":
          void backend(message);
          return;
        case "novogent:send":
          void send(message.id, message.prompt);
          return;
        case "novogent:ask":
          void ask(message);
          return;
        case "novogent:upload":
          upload(message);
          return;
        case "novogent:file":
          void answer(message.id, "files.open", () =>
            client.apps.files.open({ ...bridge, id: message.file }),
          );
          return;
        case "novogent:capture":
          void take(message.id, message.kind);
          return;
        case "novogent:watch":
          // A manifest names at most this many, so a page cannot grow the set without end.
          if (!message.on || watched.size < APP_COLLECTIONS_MAX)
            watch(message.collection, message.on);
          return;
        case "novogent:navigate": {
          const to = appDestination(message.to);
          const call = `navigate("${message.to.slice(0, 200)}")`;
          if (to === null) problem("error", `${call}: an app does not open this page.`);
          else void onPress(to, call, () => navigate(to));
          return;
        }
        case "novogent:save": {
          const { name, file } = message;
          if (save)
            void onPress(name, `Download of "${name.slice(0, 200)}"`, () => save(name, file));
          return;
        }
        case "novogent:page": {
          const shown = appPagePathSchema.safeParse(message.page);
          if (!shown.success) {
            problem(
              "error",
              `openPage("${message.page.slice(0, 200)}"): ${shown.error.issues[0]?.message}`,
            );
            return;
          }
          if (shown.data === page) return;
          page = shown.data;
          openPage(page, message.replace);
          return;
        }
        case "novogent:storage":
          if (message.key.length <= 256) keep(message.key, message.value);
          return;
        case "novogent:typed":
          typed?.(message.on);
          return;
        case "novogent:pointing":
        case "novogent:pointed":
          onPoint?.(message);
          return;
        case "novogent:problem":
          problem(message.kind, message.message);
      }
    },
    /** Hands the page the theme of the place it sits in, now and each time it changes. */
    setTheme(next: FrameTheme): void {
      theme = next;
      if (greeted) post({ type: "novogent:theme", theme: next });
      else if (ready) void greet();
    },
    /** Hands the page the app's page Novogent's address moved to, unless the app shows it already. */
    setPage(next: string): void {
      if (next === page) return;
      page = next;
      if (greeted) post({ type: "novogent:page", page: next });
    },
    /** Hands the page a command for its picker, once the page is greeted. */
    point(command: PointCommand): void {
      if (greeted) post(command);
      else asked = command.do === "show" || command.do === "on" ? command : null;
    },
    /** Reports what gathered before the app closes. */
    close(): void {
      closed = true;
      unfollow?.();
      if (timer) clearTimeout(timer);
      flush();
    },
  };
}
