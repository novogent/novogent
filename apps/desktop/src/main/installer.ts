import type { ChildProcess } from "node:child_process";

import {
  Cancelled,
  connect,
  control,
  doctor,
  logs,
  onboard,
  pairCompanion,
  relayLines,
  repair,
  rollback,
  status,
  uninstall,
  update,
  type Translate,
  type Ui,
} from "@novogent/installer";
import type { Language } from "@novogent/i18n";
import { z } from "zod";

import type {
  AnswerResult,
  InstallEvent,
  InstallFlow,
  LineTone,
  Question,
} from "../shared/install.ts";
import { adoptLoginShell } from "./login-shell.ts";

/** How many program lines a run keeps for a page that loads again while it runs. */
const KEPT_OUTPUT = 400;
const MAX_ANSWER = 4096;

const answerSchema = z.object({
  id: z.number().int().positive(),
  value: z.union([z.string().max(MAX_ANSWER), z.boolean()]),
});

interface Pending {
  id: number;
  secret: boolean;
  /** The answer as the flow takes it, or the problem the page shows under the question. */
  accept(
    value: string | boolean,
  ): { ok: true; value: string | boolean } | { ok: false; problem: string };
  resolve(value: string | boolean): void;
  reject(error: Error): void;
}

/**
 * One run of an installer flow for a window's installer page. It is the flow's `Ui`: every message
 * becomes an event for the page, and every question waits for the page's answer, which is checked
 * against the question here, where the flow's own validation runs.
 */
export class InstallSession {
  readonly ui: Ui;
  private readonly history: InstallEvent[] = [];
  private readonly children = new Set<ChildProcess>();
  private pending: Pending | null = null;
  private nextId = 1;
  private outputs = 0;
  private cancelled = false;
  private ended = false;

  constructor(
    t: Translate,
    private readonly send: (event: InstallEvent) => void,
  ) {
    this.ui = this.createUi(t);
  }

  get running(): boolean {
    return !this.ended;
  }

  /** Everything the run showed so far, for a page that loaded again. */
  replay(): void {
    for (const event of this.history) this.send(event);
  }

  emit(event: InstallEvent): void {
    if (event.kind === "end") this.ended = true;
    this.history.push(event);
    if (event.kind === "output" && ++this.outputs > KEPT_OUTPUT) {
      this.history.splice(
        this.history.findIndex((each) => each.kind === "output"),
        1,
      );
      this.outputs -= 1;
    }
    this.send(event);
  }

  /** The page's answer to the open question; anything else is refused. */
  answer(raw: unknown): AnswerResult {
    const parsed = answerSchema.safeParse(raw);
    const pending = this.pending;
    if (!parsed.success || !pending || pending.id !== parsed.data.id)
      return { ok: false, problem: "" };
    const checked = pending.accept(parsed.data.value);
    if (!checked.ok) return checked;
    this.pending = null;
    this.emit({ kind: "answered", id: pending.id, value: pending.secret ? "" : checked.value });
    pending.resolve(checked.value);
    return { ok: true };
  }

  /** Leaves the open question and stops the programs the flow runs; the flow then ends. */
  cancel(): void {
    this.cancelled = true;
    const pending = this.pending;
    this.pending = null;
    if (pending) {
      this.emit({ kind: "answered", id: pending.id, value: null });
      pending.reject(new Cancelled());
    }
    for (const child of this.children) child.kill();
  }

  private ask<T extends string | boolean>(
    question: Question,
    accept: Pending["accept"],
  ): Promise<T> {
    if (this.cancelled) return Promise.reject(new Cancelled());
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending = {
        id,
        secret: question.type === "secret",
        accept,
        resolve: (value) => resolve(value as T),
        reject,
      };
      this.emit({ kind: "question", id, question });
    });
  }

  private line(tone: LineTone, text: string): void {
    this.emit({ kind: "line", tone, text });
  }

  private attach(
    command: string,
    args: readonly string[],
    options: { env?: NodeJS.ProcessEnv; cwd?: string } = {},
  ): Promise<number> {
    if (this.cancelled) return Promise.resolve(130);
    const { child, exit } = relayLines(command, args, options, (text) =>
      this.emit({ kind: "output", text }),
    );
    this.children.add(child);
    return exit.finally(() => this.children.delete(child));
  }

  private createUi(t: Translate): Ui {
    let tasks = 0;
    return {
      attended: true,
      t,
      intro: (text) => this.emit({ kind: "title", text }),
      outro: (text) => this.line("ok", text),
      step: (text) => this.line("step", text),
      info: (text) => this.line("info", text),
      ok: (text) => this.line("ok", text),
      warn: (text) => this.line("warn", text),
      fail: (text) => this.line("fail", text),
      note: (body, title) => this.emit({ kind: "note", title: title ?? null, body }),
      address: (url, title) => this.emit({ kind: "address", title, url }),
      select: (message, choices, initial) =>
        this.ask(
          {
            type: "select",
            message,
            choices: choices.map(({ value, label, hint }) => ({
              value,
              label,
              hint: hint ?? null,
            })),
            initial: initial ?? choices[0]?.value ?? null,
          },
          (value) =>
            typeof value === "string" && choices.some((choice) => choice.value === value)
              ? { ok: true, value }
              : { ok: false, problem: "" },
        ),
      confirm: (message, initial) =>
        this.ask({ type: "confirm", message, initial }, (value) =>
          typeof value === "boolean" ? { ok: true, value } : { ok: false, problem: "" },
        ),
      text: (message, options) =>
        this.ask(
          {
            type: "text",
            message,
            initial: options?.initial ?? "",
            placeholder: options?.placeholder ?? "",
            folder: options?.folder ?? false,
          },
          (value) => {
            if (typeof value !== "string") return { ok: false, problem: "" };
            const problem = options?.validate?.(value);
            return problem ? { ok: false, problem } : { ok: true, value };
          },
        ),
      secret: (message, validate) =>
        this.ask({ type: "secret", message }, (value) => {
          if (typeof value !== "string") return { ok: false, problem: "" };
          const problem = validate?.(value);
          return problem ? { ok: false, problem } : { ok: true, value };
        }),
      task: async (text, work, done) => {
        const id = ++tasks;
        this.emit({ kind: "task", id, text, state: "running" });
        try {
          const result = await work();
          this.emit({ kind: "task", id, text: done ? done(result) : text, state: "done" });
          return result;
        } catch (error) {
          this.emit({ kind: "task", id, text, state: "failed" });
          throw error;
        }
      },
      attach: (command, args, options) => this.attach(command, args, options),
    };
  }
}

export interface FlowContext {
  /** The installation's folder (`NOVOGENT_HOME`). */
  home: string;
  /** The `novogent` package the app carries. */
  source: string;
  language: Language;
}

let loginShell: Promise<void> | null = null;

/**
 * Runs `flow` on `session` and ends it: true when it finished, which for `onboard` means an
 * installation now answers and for `repair` that it reaches its Hermes.
 */
export async function runFlow(
  flow: InstallFlow,
  session: InstallSession,
  context: FlowContext,
): Promise<boolean> {
  const { ui } = session;
  const { home, source, language } = context;
  let ok = false;
  let message: string | null = null;
  try {
    // Every flow finds programs as a terminal would, and writes that PATH for the server.
    await (loginShell ??= adoptLoginShell());
    switch (flow) {
      case "onboard": {
        const done = await onboard(ui, {
          home,
          source,
          language,
          service: true,
          gatewayService: true,
          maintainer: "app",
          skipBrowser: false,
        });
        ok = done !== null && done.running;
        break;
      }
      case "companion":
        ok = (await pairCompanion(ui, { home, source })) === 0;
        break;
      case "status":
        ok = (await status(ui, home)) === 0;
        break;
      case "start":
      case "stop":
      case "restart":
        ok = (await control(ui, home, flow)) === 0;
        break;
      case "update":
        ok = (await update(ui, home, source, false, { maintainer: "app" })) === 0;
        break;
      case "connect":
        ok = (await connect(ui, home, {})) === 0;
        break;
      case "logs":
        ok = (await logs(ui, home, false, "server")) === 0;
        break;
      case "rollback":
        ok = (await rollback(ui, home)) === 0;
        break;
      case "doctor":
        ok = (await doctor(ui, home)) === 0;
        break;
      case "repair":
        ok = (await repair(ui, home, { restart: true }))?.reachable === true;
        break;
      case "uninstall":
        ok = (await uninstall(ui, home, false)) === 0;
        break;
    }
  } catch (error) {
    message =
      error instanceof Cancelled
        ? ui.t("common.cancelled")
        : error instanceof Error
          ? error.message
          : String(error);
  }
  session.emit({ kind: "end", ok, message, open: ok && flow === "onboard" });
  return ok;
}
