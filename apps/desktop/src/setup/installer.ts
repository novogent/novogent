/**
 * The installer view of the address page: shows what an installer flow running in the main process
 * says, step by step, with the output of the programs it runs folded under Details, and asks its
 * questions one at a time. Everything a flow or a program sends is shown as text, never as markup.
 */
import {
  FLOW_TITLES,
  isInstallEvent,
  type InstallEvent,
  type InstallFlow,
  type LineTone,
  type Question,
} from "../shared/install.ts";

export interface InstallBridge {
  start(flow: InstallFlow): Promise<unknown>;
  answer(answer: { id: number; value: string | boolean }): Promise<unknown>;
  cancel(): void;
  pickFolder(initial: string): Promise<unknown>;
  openLink(url: string): void;
  onEvent(next: (event: unknown) => void): () => void;
}

export interface InstallerOptions {
  bridge: InstallBridge;
  t: (key: string, values?: Record<string, string>) => string;
  /** Opens the installation this flow left; resolves the problem to show, or null once it opens. */
  open(): Promise<string | null>;
  /** Leaves the installer view. */
  close(): void;
  /** A flow ended; `ok` says whether it finished. */
  ended(flow: InstallFlow, ok: boolean): void;
}

/** How many program lines the Details box keeps. */
const OUTPUT_LINES = 400;
const SVG = "http://www.w3.org/2000/svg";

function element<T extends HTMLElement>(id: string, type: new () => T): T {
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`The installer page has no #${id}`);
  return found;
}

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A small mark before a line: a check, a cross, a warning or a dot, so tone is not colour alone. */
function mark(tone: LineTone | "running"): Element {
  if (tone === "running")
    return make(
      "span",
      "mt-0.5 size-4 shrink-0 rounded-full border-2 border-fill-3 border-t-ink motion-safe:animate-spin",
    );
  const icon = document.createElementNS(SVG, "svg");
  icon.setAttribute("viewBox", "0 0 16 16");
  icon.setAttribute("aria-hidden", "true");
  const paint = {
    ok: "text-success",
    fail: "text-danger",
    warn: "text-warning",
    step: "text-ink-3",
    info: "text-ink-3",
  }[tone];
  icon.setAttribute("class", `mt-0.5 size-4 shrink-0 ${paint}`);
  const path = document.createElementNS(SVG, "path");
  const shape = {
    ok: "M3.5 8.5l3 3 6-7",
    fail: "M4.5 4.5l7 7M11.5 4.5l-7 7",
    warn: "M8 3.5v5.5M8 11.5v1",
    step: "M8 6.5a1.5 1.5 0 1 1 0 3a1.5 1.5 0 1 1 0-3z",
    info: "M8 6.5a1.5 1.5 0 1 1 0 3a1.5 1.5 0 1 1 0-3z",
  }[tone];
  path.setAttribute("d", shape);
  path.setAttribute("fill", tone === "step" || tone === "info" ? "currentColor" : "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.75");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  icon.append(path);
  return icon;
}

/** A web address in a program's line, which the page offers to open in the browser. */
const LINK = /\bhttps?:\/\/[^\s"'<>]+/;

export function createInstaller({ bridge, t, open, close, ended }: InstallerOptions) {
  const view = element("installer", HTMLElement);
  const title = element("installer-title", HTMLHeadingElement);
  const intro = element("installer-intro", HTMLParagraphElement);
  const log = element("log", HTMLOListElement);
  const details = element("details", HTMLDetailsElement);
  const detailsLast = element("details-last", HTMLSpanElement);
  const output = element("output", HTMLPreElement);
  const form = element("question", HTMLFormElement);
  const cancel = element("cancel", HTMLButtonElement);
  const closeButton = element("close", HTMLButtonElement);
  const openButton = element("open", HTMLButtonElement);

  element("details-label", HTMLSpanElement).textContent = t("details");
  cancel.textContent = t("cancel");
  closeButton.textContent = t("close");
  openButton.textContent = t("openNovogent");

  let flow: InstallFlow | null = null;
  let asking: number | null = null;
  const questions = new Map<number, Question>();
  const tasks = new Map<number, HTMLLIElement>();
  const outputLines: string[] = [];

  const add = (item: HTMLLIElement) => {
    log.append(item);
    item.scrollIntoView({ block: "nearest" });
  };

  const lineItem = (tone: LineTone | "running", text: string) => {
    const item = make("li", "flex gap-2.5 text-subhead");
    item.append(mark(tone), make("span", "min-w-0 break-words", text));
    return item;
  };

  const linkButton = (url: string) => {
    const button = make(
      "button",
      "pressable mt-2 min-h-11 rounded-full bg-fill-2 px-4 text-footnote font-medium",
      t("openLink"),
    );
    button.type = "button";
    button.addEventListener("click", () => bridge.openLink(url));
    return button;
  };

  const showOutput = (text: string) => {
    outputLines.push(text);
    if (outputLines.length > OUTPUT_LINES) outputLines.splice(0, outputLines.length - OUTPUT_LINES);
    output.textContent = outputLines.join("\n");
    output.scrollTop = output.scrollHeight;
    detailsLast.textContent = text;
    details.hidden = false;
    const link = LINK.exec(text)?.[0];
    // A sign-in link a program printed (Cloudflare's) is offered once, in the steps.
    if (link && !log.querySelector(`[data-link="${CSS.escape(link)}"]`)) {
      const item = lineItem("info", link);
      item.dataset.link = link;
      item.lastElementChild?.append(linkButton(link));
      add(item);
    }
  };

  /** What the person answered, kept in the steps as a terminal keeps it. */
  const answered = (question: Question, value: string | boolean) => {
    const shown =
      typeof value === "boolean"
        ? t(value ? "yes" : "no")
        : question.type === "select"
          ? (question.choices.find((choice) => choice.value === value)?.label ?? value)
          : value;
    const item = make("li", "flex gap-2.5 text-subhead");
    const words = make("span", "min-w-0 break-words");
    words.append(make("span", "block text-ink-2", question.message));
    if (shown) words.append(make("span", "block font-medium break-all", shown));
    item.append(mark("ok"), words);
    add(item);
  };

  const ask = (id: number, question: Question) => {
    asking = id;
    questions.set(id, question);
    form.replaceChildren();
    const message = make("p", "text-body font-medium", question.message);
    message.id = `question-${id}`;
    const problem = make("p", "rounded-lg bg-danger-soft px-4 py-3 text-subhead empty:hidden");
    problem.setAttribute("role", "alert");
    form.append(message);

    let read: () => string | boolean = () => "";
    const submit = make(
      "button",
      "pressable h-12 w-full rounded-full bg-accent text-body font-medium text-accent-ink disabled:bg-fill-3 disabled:text-ink-2",
      t("continue"),
    );
    submit.type = "submit";
    let first: HTMLElement | null = null;

    if (question.type === "select") {
      const group = make("div", "space-y-2");
      group.setAttribute("role", "radiogroup");
      group.setAttribute("aria-labelledby", message.id);
      for (const choice of question.choices) {
        const label = make(
          "label",
          "flex min-h-11 items-start gap-3 rounded-lg bg-fill-2 px-3 py-2.5 has-checked:ring-2 has-checked:ring-accent",
        );
        const input = make("input", "mt-1 size-4 shrink-0 accent-accent");
        input.type = "radio";
        input.name = `choice-${id}`;
        input.value = choice.value;
        input.checked = choice.value === question.initial;
        const words = make("span", "min-w-0");
        words.append(make("span", "block text-subhead font-medium", choice.label));
        if (choice.hint)
          words.append(make("span", "block text-footnote break-words text-ink-2", choice.hint));
        label.append(input, words);
        group.append(label);
        if (input.checked || !first) first = input;
      }
      form.append(group, problem, submit);
      read = () =>
        form.querySelector<HTMLInputElement>(`input[name="choice-${id}"]:checked`)?.value ?? "";
    } else if (question.type === "confirm") {
      const row = make("div", "flex gap-3");
      for (const value of [true, false]) {
        const button = make(
          "button",
          `pressable h-12 flex-1 rounded-full text-body font-medium ${
            value === question.initial ? "bg-accent text-accent-ink" : "bg-fill-2"
          }`,
          t(value ? "yes" : "no"),
        );
        button.type = "button";
        button.addEventListener("click", () => send(value));
        row.append(button);
        if (value === question.initial) first = button;
      }
      form.append(row, problem);
    } else {
      const input = make(
        "input",
        "h-12 w-full min-w-0 rounded-lg bg-bg px-4 text-body ring-danger outline-offset-2 aria-invalid:ring-1",
      );
      input.type = question.type === "secret" ? "password" : "text";
      input.autocomplete = "off";
      input.spellcheck = false;
      input.setAttribute("aria-labelledby", message.id);
      if (question.type === "text") {
        input.value = question.initial;
        input.placeholder = question.placeholder;
      }
      const row = make("div", "flex gap-2");
      row.append(input);
      if (question.type === "text" && question.folder) {
        const pick = make(
          "button",
          "pressable h-12 shrink-0 rounded-full bg-fill-2 px-4 text-subhead font-medium",
          t("chooseFolder"),
        );
        pick.type = "button";
        pick.addEventListener("click", () => {
          void bridge.pickFolder(input.value).then((picked) => {
            if (typeof picked === "string") input.value = picked;
            input.focus();
          });
        });
        row.append(pick);
      }
      form.append(row, problem, submit);
      read = () => input.value;
      first = input;
      input.addEventListener("input", () => {
        problem.textContent = "";
        input.removeAttribute("aria-invalid");
      });
    }

    const send = (value: string | boolean) => {
      if (asking !== id) return;
      submit.disabled = true;
      void bridge.answer({ id, value }).then((result) => {
        submit.disabled = false;
        if (typeof result !== "object" || result === null || !("ok" in result) || result.ok) return;
        const text =
          "problem" in result && typeof result.problem === "string" ? result.problem : "";
        problem.textContent = text || t("answerInvalid");
        form.querySelector("input:not([type=radio])")?.setAttribute("aria-invalid", "true");
        first?.focus();
      });
    };
    form.onsubmit = (event) => {
      event.preventDefault();
      send(read());
    };
    form.hidden = false;
    form.scrollIntoView({ block: "nearest" });
    first?.focus();
  };

  const finish = (event: Extract<InstallEvent, { kind: "end" }>) => {
    form.hidden = true;
    asking = null;
    if (event.message) add(lineItem(event.ok ? "ok" : "fail", event.message));
    cancel.hidden = true;
    closeButton.hidden = false;
    openButton.hidden = !event.open;
    (event.open ? openButton : closeButton).focus();
    if (flow) ended(flow, event.ok);
  };

  const show = (event: InstallEvent) => {
    switch (event.kind) {
      case "title":
        intro.textContent = event.text;
        break;
      case "line":
        add(lineItem(event.tone, event.text));
        break;
      case "note": {
        const item = make("li", "space-y-1.5");
        if (event.title)
          item.append(make("p", "text-footnote font-medium text-ink-2", event.title));
        item.append(
          make(
            "pre",
            "overflow-x-auto rounded-lg bg-fill-1 p-3 font-mono text-caption break-words whitespace-pre-wrap",
            event.body,
          ),
        );
        add(item);
        break;
      }
      case "address": {
        const item = make("li", "space-y-1");
        item.append(
          make("p", "text-footnote font-medium text-ink-2", event.title),
          make("p", "font-mono text-subhead break-all select-all", event.url),
          linkButton(event.url),
        );
        add(item);
        break;
      }
      case "task": {
        const item = lineItem(
          event.state === "running" ? "running" : event.state === "done" ? "ok" : "fail",
          event.text,
        );
        const before = tasks.get(event.id);
        if (before) before.replaceWith(item);
        else add(item);
        tasks.set(event.id, item);
        break;
      }
      case "output":
        showOutput(event.text);
        break;
      case "question":
        ask(event.id, event.question);
        break;
      case "answered": {
        if (asking === event.id) {
          asking = null;
          form.hidden = true;
        }
        const question = questions.get(event.id);
        if (question && event.value !== null) answered(question, event.value);
        break;
      }
      case "end":
        finish(event);
        break;
    }
  };

  bridge.onEvent((event) => {
    if (isInstallEvent(event) && !view.hidden) show(event);
  });
  cancel.addEventListener("click", () => {
    cancel.disabled = true;
    bridge.cancel();
  });
  closeButton.addEventListener("click", () => close());
  openButton.addEventListener("click", () => {
    openButton.disabled = true;
    void open().then((problem) => {
      openButton.disabled = false;
      if (problem) add(lineItem("fail", problem));
    });
  });

  return {
    /** Shows the view and has the main process run `next` (or show the one that runs). */
    run(next: InstallFlow): void {
      flow = next;
      asking = null;
      questions.clear();
      tasks.clear();
      outputLines.length = 0;
      log.replaceChildren();
      output.textContent = "";
      detailsLast.textContent = "";
      details.hidden = true;
      form.hidden = true;
      intro.textContent = "";
      title.textContent = t(FLOW_TITLES[next]);
      document.title = title.textContent;
      cancel.hidden = false;
      cancel.disabled = false;
      closeButton.hidden = true;
      openButton.hidden = true;
      view.hidden = false;
      void bridge.start(next);
    },
    hide(): void {
      view.hidden = true;
    },
  };
}
