import type { Translate } from "./strings";

export interface Choice<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

/** The person stopped the flow at a question (Ctrl+C, Escape, or the desktop's Cancel). */
export class Cancelled extends Error {
  override name = "Cancelled";
}

/** A question had no answer: the run is unattended and no flag or default gave one. */
export class NeedsAnswer extends Error {
  override name = "NeedsAnswer";
}

/** A flow ended at something the person settles first; the message says what. */
export class Stop extends Error {
  override name = "Stop";
}

export interface AttachOptions {
  env?: NodeJS.ProcessEnv;
  cwd?: string;
}

export interface TextOptions {
  initial?: string;
  placeholder?: string;
  validate?: (value: string) => string | undefined;
  /** The answer is a folder on this computer, which a desktop can offer to pick. */
  folder?: boolean;
}

/**
 * How a flow talks to the person: the `novogent` command in a terminal, or the desktop app's
 * installer page. An attended run asks; an unattended one (`novogent --yes`) takes each question's
 * default and says what it chose.
 */
export interface Ui {
  readonly attended: boolean;
  readonly t: Translate;
  intro(title: string): void;
  outro(message: string): void;
  step(message: string): void;
  info(message: string): void;
  ok(message: string): void;
  warn(message: string): void;
  fail(message: string): void;
  note(body: string, title?: string): void;
  /** Shows an address the person opens, on this computer or with a phone's camera. */
  address(url: string, title: string): void;
  select<T extends string>(message: string, choices: Choice<T>[], initial?: T): Promise<T>;
  confirm(message: string, initial: boolean): Promise<boolean>;
  text(message: string, options?: TextOptions): Promise<string>;
  secret(message: string, validate?: (value: string) => string | undefined): Promise<string>;
  /** Runs `work` while showing that it runs, then how it ended. */
  task<T>(message: string, work: () => Promise<T>, done?: (result: T) => string): Promise<T>;
  /**
   * Runs a program whose progress and questions the person follows (Hermes's installer and update,
   * a browser sign-in that prints its link, a log that keeps coming) and resolves its exit code.
   */
  attach(command: string, args: readonly string[], options?: AttachOptions): Promise<number>;
}
