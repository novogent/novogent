import { styleText } from "node:util";

import * as prompts from "@clack/prompts";
import { Cancelled, NeedsAnswer, type Choice, type Translate, type Ui } from "@novogent/installer";

import { runAttached, terminalQr } from "./terminal";

/** A prompt's answer, or `Cancelled` when the person left the question. */
function unwrap<T extends string | boolean>(value: T | typeof prompts.CANCEL_SYMBOL): T {
  if (prompts.isCancel(value)) throw new Cancelled();
  return value;
}

/**
 * The installer's `Ui` in a terminal. An attended run asks with prompts; an unattended run
 * (`--yes`, or no terminal) takes each question's default and says what it chose.
 */
export function createUi(t: Translate, attended: boolean): Ui {
  const plain = (mark: string, message: string) => process.stdout.write(`${mark} ${message}\n`);
  const attach: Ui["attach"] = (command, args, options) =>
    runAttached(command, args, options ?? {});
  if (!attended) {
    const pick = <T>(message: string, value: T | undefined, shown: string): T => {
      if (value === undefined) throw new NeedsAnswer(message);
      plain("-", `${message} ${styleText("dim", shown)}`);
      return value;
    };
    return {
      attended,
      t,
      intro: (title) => plain(">", title),
      outro: (message) => plain(">", message),
      step: (message) => plain("-", message),
      info: (message) => plain("-", message),
      ok: (message) => plain("+", message),
      warn: (message) => plain("!", message),
      fail: (message) => plain("x", message),
      note: (body, title) => process.stdout.write(`${title ? `${title}\n` : ""}${body}\n`),
      address: (url, title) => process.stdout.write(`${title}\n${url}\n`),
      attach,
      select: async (message, choices, initial) => {
        const value = initial ?? choices[0]?.value;
        const label = choices.find((choice) => choice.value === value)?.label ?? String(value);
        return pick(message, value, label);
      },
      confirm: async (message, initial) =>
        pick(message, initial, initial ? t("common.yes") : t("common.no")),
      text: async (message, options) => {
        const value = options?.initial;
        const problem = value === undefined ? undefined : options?.validate?.(value);
        if (problem) throw new NeedsAnswer(`${message} ${problem}`);
        return pick(message, value, value ?? "");
      },
      secret: async (message) => {
        throw new NeedsAnswer(message);
      },
      task: async (message, work, done) => {
        plain("-", message);
        const result = await work();
        plain("+", done ? done(result) : message);
        return result;
      },
    };
  }

  return {
    attended,
    t,
    intro: (title) => prompts.intro(styleText(["bold"], title)),
    outro: (message) => prompts.outro(message),
    step: (message) => prompts.log.step(message),
    info: (message) => prompts.log.info(message),
    ok: (message) => prompts.log.success(message),
    warn: (message) => prompts.log.warn(message),
    fail: (message) => prompts.log.error(message),
    note: (body, title) => prompts.note(body, title),
    address: (url, title) => prompts.note(`${url}\n\n${terminalQr(url)}`, title),
    attach,
    select: async <T extends string>(message: string, choices: Choice<T>[], initial?: T) =>
      unwrap<T>(
        await prompts.select<T>({
          message,
          options: choices.map(({ value, label, hint }) => ({
            value,
            label,
            ...(hint ? { hint } : {}),
          })) as Parameters<typeof prompts.select<T>>[0]["options"],
          ...(initial === undefined ? {} : { initialValue: initial }),
        }),
      ),
    confirm: async (message, initial) =>
      unwrap<boolean>(
        await prompts.confirm({
          message,
          initialValue: initial,
          active: t("common.yes"),
          inactive: t("common.no"),
        }),
      ),
    text: async (message, options) =>
      unwrap<string>(
        await prompts.text({
          message,
          ...(options?.initial === undefined ? {} : { initialValue: options.initial }),
          ...(options?.placeholder === undefined ? {} : { placeholder: options.placeholder }),
          validate: (value) => options?.validate?.(value ?? ""),
        }),
      ),
    secret: async (message, validate) =>
      unwrap<string>(
        await prompts.password({ message, validate: (value) => validate?.(value ?? "") }),
      ),
    task: async (message, work, done) => {
      const spinner = prompts.spinner();
      spinner.start(message);
      try {
        const result = await work();
        spinner.stop(done ? done(result) : message);
        return result;
      } catch (error) {
        spinner.error(message);
        throw error;
      }
    },
  };
}
