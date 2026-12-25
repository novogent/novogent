/**
 * The address page: the first screen of a new desktop app, and where "Add company…", "Change
 * address…" and an unanswered Novogent lead. It asks the main process for its words and the host
 * it relates to, and hands what the person types back to it; the main process checks the address
 * and opens it.
 */
import { MARK_PATHS } from "@novogent/avatar";
import { directionOf } from "@novogent/i18n/languages";

import { isInstallFlow } from "../shared/install.ts";
import {
  retryDelay,
  type ConnectProblem,
  type ConnectResult,
  type SetupMode,
  type SetupState,
  type SetupWorkspace,
} from "../shared/setup.ts";
import { element, make } from "../shared/page.ts";
import { workspaceTile } from "../shared/tile.ts";
import { createInstaller, type InstallBridge } from "./installer.ts";

interface SetupBridge {
  state(): Promise<unknown>;
  /** `openAtLogin` is the first run's answer, null where the page did not ask. */
  connect(address: string, openAtLogin: boolean | null): Promise<unknown>;
  back(): void;
  /** Opens another workspace of the app in place of this page. */
  switchTo(id: string): void;
  /** Asks the company that did not answer again; true when it answered and its page opens. */
  check(): Promise<unknown>;
  /** Leaves this page for the page of this computer's Novogent that creates a workspace. */
  createWorkspace(): void;
  /** Opens the Novogent installed on this computer in this window. */
  openLocal(openAtLogin: boolean | null): Promise<unknown>;
  install: InstallBridge;
}

declare global {
  interface Window {
    novogentSetup?: SetupBridge;
  }
}

const MODES: ReadonlySet<unknown> = new Set(["first", "add", "change", "offline", "crashed"]);

function isWorkspace(value: unknown): value is SetupWorkspace {
  if (typeof value !== "object" || value === null) return false;
  const { id, name, hue, colour, logo } = value as Record<string, unknown>;
  return (
    typeof id === "string" &&
    typeof name === "string" &&
    (hue === null || typeof hue === "number") &&
    (colour === null || typeof colour === "string") &&
    (logo === null || typeof logo === "string")
  );
}

function isState(value: unknown): value is SetupState {
  if (typeof value !== "object" || value === null) return false;
  const state = value as Record<string, unknown>;
  return (
    typeof state.language === "string" &&
    MODES.has(state.mode) &&
    (state.host === null || typeof state.host === "string") &&
    typeof state.prefill === "string" &&
    (state.openAtLogin === null || typeof state.openAtLogin === "boolean") &&
    (state.flow === null || isInstallFlow(state.flow)) &&
    typeof state.installedHere === "boolean" &&
    typeof state.createHere === "boolean" &&
    typeof state.localHere === "boolean" &&
    Array.isArray(state.workspaces) &&
    state.workspaces.every(isWorkspace) &&
    typeof state.strings === "object" &&
    state.strings !== null &&
    Object.values(state.strings).every((text) => typeof text === "string")
  );
}

/** Each mode's title and introduction in the `desktop.setup` group. */
const HEADINGS: Record<SetupMode, readonly [title: string, intro: string]> = {
  first: ["title", "intro"],
  add: ["addTitle", "addIntro"],
  change: ["changeTitle", "changeIntro"],
  offline: ["offlineTitle", "offlineIntro"],
  crashed: ["crashedTitle", "crashedIntro"],
};

const PROBLEM_KEYS: Record<ConnectProblem, string> = {
  empty: "invalid",
  invalid: "invalid",
  insecure: "insecure",
  unreachable: "unreachable",
  "not-novogent": "notNovogent",
};

function isResult(value: unknown): value is ConnectResult {
  if (typeof value !== "object" || value === null) return false;
  const result = value as Record<string, unknown>;
  return (
    result.ok === true ||
    (typeof result.problem === "string" &&
      Object.hasOwn(PROBLEM_KEYS, result.problem) &&
      typeof result.host === "string")
  );
}

/** Novogent's mark in an empty `<svg>` of the page, from the drawing the web app uses. */
function drawMark(id: string): void {
  const mark = document.getElementById(id);
  if (!(mark instanceof SVGSVGElement)) throw new Error(`The address page has no #${id}`);
  const parts = [
    { d: MARK_PATHS.body, paint: "fill-current", evenOdd: true },
    { d: MARK_PATHS.ball, paint: "fill-mark" },
  ];
  for (const { d, paint, evenOdd } of parts) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    path.setAttribute("class", paint);
    if (evenOdd) path.setAttribute("fill-rule", "evenodd");
    mark.append(path);
  }
}

/** Windows and Linux paint the frame behind the window's buttons, so the strip beside them is it too. */
function joinWindowButtons(): void {
  if (!navigator.platform.startsWith("Mac"))
    document.querySelector(".title-bar")?.classList.replace("bg-sunken", "bg-frame");
}

async function start(bridge: SetupBridge): Promise<void> {
  joinWindowButtons();
  const state: unknown = await bridge.state();
  if (!isState(state)) return;
  const t = (key: string, values: Record<string, string> = {}) =>
    (state.strings[key] ?? key).replace(
      /\{\{(\w+)\}\}/g,
      (_match, name: string) => values[name] ?? "",
    );
  const host = state.host ?? "";

  const page = element("page", HTMLElement);
  const title = element("title", HTMLHeadingElement);
  const intro = element("intro", HTMLParagraphElement);
  const offline = element("offline", HTMLDivElement);
  const retry = element("retry", HTMLButtonElement);
  const repair = element("repair", HTMLButtonElement);
  const another = element("another", HTMLButtonElement);
  const form = element("form", HTMLFormElement);
  const input = element("address", HTMLInputElement);
  const error = element("error", HTMLParagraphElement);
  const connect = element("connect", HTMLButtonElement);
  const back = element("back", HTMLButtonElement);
  const startup = element("startup", HTMLLabelElement);
  const openAtLogin = element("open-at-login", HTMLInputElement);
  const here = element("here", HTMLElement);
  const hereIntro = element("here-intro", HTMLParagraphElement);
  const hereError = element("here-error", HTMLParagraphElement);
  const hereButton = element("here-button", HTMLButtonElement);
  const companion = element("companion", HTMLButtonElement);

  drawMark("mark");
  drawMark("installer-mark");
  document.documentElement.lang = state.language;
  document.documentElement.dir = directionOf(state.language);
  document.title = t("title");
  element("label", HTMLLabelElement).textContent = t("label");
  element("hint", HTMLParagraphElement).textContent = t("hint");
  input.placeholder = t("placeholder");
  input.value = state.prefill;
  connect.textContent = t("connect");
  retry.textContent = t("retry");
  repair.textContent = t("repairHere");
  companion.textContent = t("flowCompanion");
  another.textContent = t("another");
  back.setAttribute("aria-label", t("back", { host }));
  back.title = t("back", { host });
  element("workspaces-title", HTMLHeadingElement).textContent = t("workspaces");
  element("workspaces", HTMLElement).hidden = state.workspaces.length === 0;
  element("workspaces-list", HTMLUListElement).append(
    ...state.workspaces.map((workspace) => {
      const button = make(
        "button",
        "flex min-h-12 w-full items-center gap-3 px-3 py-2 text-start text-subhead transition-colors hover:bg-fill-2 focus-visible:-outline-offset-2 active:bg-fill-2 compact:min-h-11 compact:text-title",
        workspaceTile(workspace, "size-8 rounded-lg text-footnote"),
        make("span", "min-w-0 flex-1 truncate", workspace.name),
      );
      button.type = "button";
      button.dataset.workspace = workspace.name;
      button.addEventListener("click", () => bridge.switchTo(workspace.id));
      return make("li", "", button);
    }),
  );
  element("startup-label", HTMLSpanElement).textContent = t("openAtLogin");
  startup.hidden = state.openAtLogin === null;
  openAtLogin.checked = state.openAtLogin ?? false;

  let busy = false;
  const refresh = () => {
    connect.disabled = busy || input.value.trim() === "";
    connect.textContent = busy ? t("connecting") : t("connect");
    input.readOnly = busy;
    openAtLogin.disabled = busy;
  };

  // While the page says the company does not answer, it keeps asking, so a server that starts
  // after the app opens without a click.
  let retrying: ReturnType<typeof setTimeout> | undefined;
  const retryLater = (attempt: number) => {
    retrying = setTimeout(() => {
      void bridge.check().then((opened) => {
        if (opened !== true && !offline.hidden) retryLater(attempt + 1);
      });
    }, retryDelay(attempt));
  };

  // Novogent on this computer: the installer when it is not there yet, else opening it.
  let installedHere = state.installedHere;
  const startAtLogin = () => (startup.hidden ? null : openAtLogin.checked);
  const problemText = (result: unknown) =>
    isResult(result) && !result.ok ? t(PROBLEM_KEYS[result.problem], { host: result.host }) : "";
  const installer = createInstaller({
    bridge: bridge.install,
    t,
    open: async () => problemText(await bridge.openLocal(startAtLogin())) || null,
    // A flow from the menu goes back where it came from; one started here returns to this page.
    close: () => {
      if (state.flow || state.host) bridge.back();
      else show(state.mode);
    },
    ended: (flow, ok) => {
      if (ok && flow === "onboard") installedHere = true;
      if (ok && flow === "uninstall") installedHere = false;
    },
  });

  const creates = () => installedHere && state.createHere;
  const showHere = () => {
    const [introKey, buttonKey] = creates()
      ? ["createHereIntro", "createHere"]
      : installedHere
        ? ["hereInstalledIntro", "openHere"]
        : ["hereIntro", "installHere"];
    hereIntro.textContent = t(introKey);
    hereButton.textContent = t(buttonKey);
    hereError.textContent = "";
  };

  let shown = state.mode;
  const show = (mode: SetupMode) => {
    shown = mode;
    installer.hide();
    const isOffline = mode === "offline";
    const stopped = isOffline || mode === "crashed";
    clearTimeout(retrying);
    if (isOffline) retryLater(0);
    const [titleKey, introKey] = HEADINGS[mode];
    title.textContent = t(titleKey);
    intro.textContent = t(introKey, { host });
    offline.hidden = !stopped;
    repair.hidden = !(isOffline && state.localHere && installedHere);
    another.hidden = !isOffline;
    form.hidden = stopped;
    back.hidden = (mode !== "change" && mode !== "add") || !state.host;
    here.hidden = mode !== "first" && mode !== "add";
    showHere();
    page.hidden = false;
    if (stopped) retry.focus();
    else input.focus();
  };

  input.addEventListener("input", () => {
    error.textContent = "";
    input.removeAttribute("aria-invalid");
    refresh();
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (busy || input.value.trim() === "") return;
    busy = true;
    error.textContent = "";
    refresh();
    void bridge.connect(input.value, startAtLogin()).then((result: unknown) => {
      busy = false;
      refresh();
      // On success the main process opens the Novogent and this page goes away.
      if (!isResult(result) || result.ok) return;
      error.textContent = t(PROBLEM_KEYS[result.problem], { host: result.host });
      input.setAttribute("aria-invalid", "true");
      input.focus();
    });
  });

  hereButton.addEventListener("click", () => {
    if (!installedHere) {
      page.hidden = true;
      installer.run("onboard");
      return;
    }
    if (creates()) return bridge.createWorkspace();
    hereButton.disabled = true;
    hereError.textContent = "";
    void bridge.openLocal(startAtLogin()).then((result) => {
      hereButton.disabled = false;
      hereError.textContent = problemText(result);
    });
  });

  companion.addEventListener("click", () => {
    page.hidden = true;
    installer.run("companion");
  });
  retry.addEventListener("click", () => bridge.back());
  repair.addEventListener("click", () => {
    page.hidden = true;
    installer.run("repair");
  });
  // From another address back to the page that opened it, else out of the address page.
  const goBack = () => {
    if (state.mode === "offline" && shown === "change") show("offline");
    else bridge.back();
  };
  back.addEventListener("click", goBack);
  another.addEventListener("click", () => show("change"));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !back.hidden && !page.hidden) goBack();
  });

  refresh();
  if (state.flow) {
    page.hidden = true;
    installer.run(state.flow);
  } else show(state.mode);
}

if (window.novogentSetup) void start(window.novogentSetup);
