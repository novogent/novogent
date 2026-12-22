// The bridge Novogent puts in an app's page: the only way it reaches the company.

interface NovogentRecord<T> {
  id: string;
  data: T;
  /** Counts the record's writes; pass it to `put` so a change made since is not overwritten. */
  revision: number;
  createdAt: number;
  at: number;
  /** Whose record it is; null in a shared collection. */
  person: { id: string; name: string | null } | null;
}

interface NovogentCollection<T> {
  /** `person` keeps to one person's records of a managed collection. */
  list(options?: {
    person?: string;
    after?: string;
    limit?: number;
  }): Promise<{ records: NovogentRecord<T>[]; next: string | null }>;
  get(id: string): Promise<NovogentRecord<T>>;
  /** Without `id` the record is new; `revision: 0` refuses an id that is taken. */
  put(data: T, options?: { id?: string; revision?: number }): Promise<NovogentRecord<T>>;
  remove(id: string): Promise<{ removed: true }>;
  /**
   * Calls the listener with a page of the records now and again after each change, whoever made it.
   * `onError` hears a read that failed; the next change reads again. Returns its removal.
   */
  watch(
    listener: (page: { records: NovogentRecord<T>[]; next: string | null }) => void,
    options?: {
      person?: string;
      after?: string;
      limit?: number;
      onError?: (error: NovogentError) => void;
    },
  ): () => void;
}

/** A file people put into the app, kept in one of its collections. */
interface NovogentFile {
  id: string;
  collection: string;
  name: string;
  type: string;
  size: number;
  at: number;
  /** Whose file it is; null in a shared collection. */
  person: { id: string; name: string | null } | null;
}

interface NovogentFiles {
  /** Keeps a file of up to 25 MB. Store its `id` in the record it belongs to. */
  put(file: Blob, options?: { name?: string }): Promise<NovogentFile>;
  list(options?: {
    person?: string;
    after?: string;
    limit?: number;
  }): Promise<{ files: NovogentFile[]; next: string | null }>;
  open(id: string): Promise<File>;
  /** An address for `<img src>` or a download link, good only in this page while it is open. */
  url(id: string): Promise<string>;
  remove(id: string): Promise<{ removed: true }>;
}

/** A refused call or prompt: `code` says why, such as CONFLICT, FORBIDDEN or NOT_FOUND. */
interface NovogentError extends Error {
  code: string;
}

/**
 * The server part answered outside 2xx: `code` is BACKEND, with its status and body; the message is
 * the answer's `detail`, FastAPI's field errors as "field: message".
 */
interface NovogentBackendError extends NovogentError {
  status: number;
  body: unknown;
}

interface Novogent {
  /** Resolves once Novogent greeted the page; read nothing before it. */
  ready: Promise<Novogent>;
  app: { name: string; title: string; version: string } | null;
  person: { id: string; name: string } | null;
  locale: string;
  scheme: "light" | "dark";
  /** The app's page the person is on, as its address names it: "" for the home, or "orders/42". */
  page: string;
  /**
   * Shows another of the app's pages: the onPage listeners run with it, and Novogent's address and
   * rail follow, so Back returns to the page before. `replace` takes the last page's place instead.
   */
  openPage(page: string, options?: { replace?: boolean }): void;
  /**
   * Called with the page each time it changes: the person picked one on the rail, went Back, or the
   * app called openPage. Returns its removal.
   */
  onPage(listener: (page: string) => void): () => void;
  records<T = unknown>(collection: string): NovogentCollection<T>;
  /** The files kept in a collection, open to whoever has its records. */
  files(collection: string): NovogentFiles;
  /**
   * Opens Novogent's own camera or recorder and resolves to what the person took, or to null when
   * they close it. Call it from a click; the page itself never gets the camera or the microphone.
   */
  capture(kind: "photo" | "audio"): Promise<File | null>;
  /** Runs one of the actions the manifest names, as the person using the app. */
  call<T = unknown>(action: string, input?: unknown): Promise<T>;
  /**
   * Calls the app's server part at `path` (such as "orders/42"), as the person using the app, and
   * returns its JSON. An answer outside 2xx rejects with a NovogentBackendError.
   */
  backend<T = unknown>(
    path: string,
    options?: {
      method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
      query?: Record<string, string>;
      body?: unknown;
    },
  ): Promise<T>;
  /** Hands a short request to the app's Bot as a hidden turn; at most one a second. */
  send(prompt: string): Promise<null>;
  /**
   * Asks the model of the app's Bot one question and resolves to its answer as text, or, with a JSON
   * Schema, to the parsed answer that meets it. The manifest says `"ask": true`. Each call costs
   * money and counts toward the app's daily limits: past one it rejects with TOO_MANY_REQUESTS.
   */
  ask(prompt: string): Promise<string>;
  ask<T>(prompt: string, options: { schema: Record<string, unknown> }): Promise<T>;
  /** Opens a Novogent page, such as "/board". */
  navigate(path: string): void;
  storage: {
    get(key: string): string | null;
    set(key: string, value: string): void;
    remove(key: string): void;
  };
  /** Called with the scheme each time the person's theme changes; returns its removal. */
  onScheme(listener: (scheme: "light" | "dark") => void): () => void;
  format: {
    number(value: number, digits?: number): string;
    money(value: number, currency: string): string;
    percent(value: number, digits?: number): string;
    compact(value: number): string;
    date(value: number | string | Date): string;
  };
}

declare const novogent: Novogent;
