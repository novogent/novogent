/**
 * The app's own page about Bots on this computer (ADR-031): the Bots the person answered about with
 * their switch, what ran since the app started, and the one press that ends all of it.
 */
import { directionOf } from "@novogent/i18n/languages";

import type { ComputerRun, ComputerState, ComputerWorkspace } from "../shared/computer.ts";

interface ComputerBridge {
  state(): Promise<ComputerState | null>;
  allow(workspace: string, bot: string, allowed: boolean): void;
  stop(): void;
  onChanged(next: () => void): void;
}

declare global {
  interface Window {
    novogentComputer?: ComputerBridge;
  }
}

/** How often "5 minutes ago" is written anew. */
const TIMES_MS = 30_000;

function element<T extends HTMLElement>(id: string, type: new () => T): T {
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`This window has no #${id}`);
  return found;
}

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  look: string,
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  made.className = look;
  made.append(...children);
  return made;
}

/** How long ago, in the person's language and without a clock, so no time zone can be wrong. */
function ago(at: number, language: string): string {
  const format = new Intl.RelativeTimeFormat(language, { numeric: "auto" });
  const seconds = Math.min(0, Math.round((at - Date.now()) / 1000));
  if (seconds > -60) return format.format(0, "second");
  if (seconds > -3600) return format.format(Math.round(seconds / 60), "minute");
  if (seconds > -86_400) return format.format(Math.round(seconds / 3600), "hour");
  return format.format(Math.round(seconds / 86_400), "day");
}

const ROW = "flex min-h-12 w-full items-center gap-3 ps-4 pe-3.5 py-2 text-start";
const ITEM = "not-first:separator-t";

/** The switch of `packages/ui`, drawn without React. */
function switchOf(label: string, on: boolean, change: () => void): HTMLButtonElement {
  const thumb = make(
    "span",
    "absolute top-0.5 left-0.5 size-6.75 rounded-full bg-elevated shadow-float transition-transform duration-200 ease-out group-aria-checked/switch:translate-x-5 rtl:right-0.5 rtl:left-auto rtl:group-aria-checked/switch:-translate-x-5 compact:size-4 compact:group-aria-checked/switch:translate-x-3.5 compact:rtl:group-aria-checked/switch:-translate-x-3.5",
  );
  const track = make(
    "span",
    "relative h-7.75 w-12.75 rounded-full bg-fill-3 transition-colors duration-200 group-aria-checked/switch:bg-accent compact:h-5 compact:w-8.5",
    thumb,
  );
  track.setAttribute("aria-hidden", "true");
  const button = make(
    "button",
    "group/switch grid h-11 w-13 shrink-0 place-items-center rounded-full compact:h-8 compact:w-10",
    track,
  );
  button.type = "button";
  button.setAttribute("role", "switch");
  button.setAttribute("aria-checked", String(on));
  button.setAttribute("aria-label", label);
  button.addEventListener("click", change);
  return button;
}

async function start(bridge: ComputerBridge): Promise<void> {
  const page = element("page", HTMLElement);
  const workspaces = element("workspaces", HTMLDivElement);
  const runs = element("runs", HTMLUListElement);
  const shell = element("shell", HTMLParagraphElement);
  const stop = element("stop", HTMLButtonElement);
  const said = element("said", HTMLParagraphElement);
  let state: ComputerState | null = null;
  /** The runs the person opened, which stay open when the list is drawn again. */
  const opened = new Set<number>();

  const t = (key: string, values: Record<string, string> = {}) =>
    (state?.strings[key] ?? key).replace(
      /\{\{(\w+)\}\}/g,
      (_match, name: string) => values[name] ?? "",
    );

  const botRow = (workspace: ComputerWorkspace, bot: ComputerWorkspace["bots"][number]) => {
    const name = bot.name ?? t("unnamed");
    const button = switchOf(t("allowed", { name }), bot.allowed, () => {
      said.textContent = "";
      bridge.allow(workspace.id, bot.id, !bot.allowed);
    });
    button.dataset.key = `${workspace.id}:${bot.id}`;
    // Without the workspace nobody can say yes for this sign-in; taking a yes back always works.
    button.disabled = !bot.allowed && workspace.standing !== "open";
    button.classList.toggle("opacity-50", button.disabled);
    const words = make("bdi", "min-w-0 flex-1 text-subhead break-words", name);
    return make("li", ITEM, make("div", ROW, words, button));
  };

  const section = (workspace: ComputerWorkspace) => {
    const title = make("h2", "px-1 text-footnote font-medium text-ink-2", workspace.host);
    const why = {
      open: "none",
      closed: "closed",
      here: "here",
      plain: "plain",
      away: "away",
    } as const;
    const note = t(why[workspace.standing], { host: workspace.host });
    const list = make("ul", "card overflow-hidden py-1");
    list.append(...workspace.bots.map((bot) => botRow(workspace, bot)));
    if (workspace.bots.length === 0)
      list.append(make("li", "px-4 py-3 text-subhead text-pretty text-ink-2", note));
    const made = make("section", "space-y-1.5", title, list);
    if (workspace.bots.length > 0 && workspace.standing !== "open")
      made.append(make("p", "px-1 text-footnote text-pretty text-ink-2", note));
    return made;
  };

  const runRow = (run: ComputerRun, language: string) => {
    const result =
      run.result === null
        ? t("running")
        : run.result === 0
          ? t("done")
          : t("ended", { code: String(run.result) });
    const about = [run.host, ago(run.at, language), result].filter(Boolean).join(" \u00b7 ");
    // Opens to what ran word for word, since the line above it is the workspace's own account.
    const command = make(
      "details",
      "font-mono text-footnote break-all",
      make("summary", "min-h-6 cursor-pointer", make("code", "select-text", run.command)),
      make("code", "mt-1.5 block whitespace-pre-wrap text-ink-2 select-text", run.script),
    );
    if (command.firstElementChild instanceof HTMLElement)
      command.firstElementChild.dataset.key = `run:${run.id}`;
    command.open = opened.has(run.id);
    command.addEventListener("toggle", () => {
      if (command.open) opened.add(run.id);
      else opened.delete(run.id);
    });
    return make(
      "li",
      `${ITEM} px-4 py-2.5`,
      make("bdi", "block text-subhead break-words", run.bot ?? t("unnamed")),
      command,
      make("span", "block text-footnote text-ink-2", about),
    );
  };

  const draw = () => {
    if (!state) return;
    const { language } = state;
    const held = document.activeElement;
    const key = held instanceof HTMLElement ? held.dataset.key : undefined;
    document.documentElement.lang = language;
    document.documentElement.dir = directionOf(language);
    document.title = t("title");
    element("title", HTMLHeadingElement).textContent = t("title");
    element("intro", HTMLParagraphElement).textContent = t("intro");
    element("ran", HTMLHeadingElement).textContent = t("ran");
    shell.textContent = t("shell");
    shell.hidden = state.shell;
    stop.textContent = t("stop");
    workspaces.replaceChildren(...state.workspaces.map(section));
    runs.replaceChildren(
      ...(state.runs.length > 0
        ? state.runs.map((run) => runRow(run, language))
        : [make("li", "px-4 py-3 text-subhead text-ink-2", t("nothing"))]),
    );
    page.hidden = false;
    // The rows are new; the keyboard stays on the switch or the command it was on.
    if (key !== undefined)
      for (const each of page.querySelectorAll<HTMLElement>("[data-key]"))
        if (each.dataset.key === key) each.focus();
  };

  const refresh = async () => {
    state = await bridge.state();
    draw();
  };
  stop.addEventListener("click", () => {
    bridge.stop();
    said.textContent = t("stopped");
  });
  bridge.onChanged(() => void refresh());
  setInterval(draw, TIMES_MS);
  await refresh();
}

if (window.novogentComputer) void start(window.novogentComputer);
