/**
 * The panel under the menu bar icon: the Bots that need the person under their workspace, quick
 * chat, and what the shell itself offers. The main process says what is there and does what a
 * press asks; this page only draws it.
 */
import {
  AVATAR_BOX,
  defaultAvatar,
  headPaint,
  MARK_PATHS,
  stillFace,
  type StillEyes,
} from "@novogent/avatar";
import { directionOf } from "@novogent/i18n/languages";
import { botHue, hueHex, inkOn } from "@novogent/tokens";

import { element, keepingFocus, make } from "../shared/page.ts";
import type { TrayBot, TrayPanelState, TrayPress, TrayWorkspace } from "../shared/tray.ts";

interface TrayBridge {
  state(): Promise<TrayPanelState | null>;
  /** Says how high everything stands, once it is drawn. */
  drawn(height: number): void;
  press(press: TrayPress): void;
  onChanged(next: () => void): void;
}

declare global {
  interface Window {
    novogentTray?: TrayBridge;
  }
}

const SVG = "http://www.w3.org/2000/svg";

function draw(tag: string, attributes: Record<string, string>, ...children: Node[]): SVGElement {
  const made = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, value);
  made.append(...children);
  return made;
}

/** The mark's body in the ink around it and its ball in the lime, as every screen draws it. */
const mark = () => [
  draw("path", { d: MARK_PATHS.body, fill: "currentColor", "fill-rule": "evenodd" }),
  draw("path", { d: MARK_PATHS.ball, class: "fill-highlight" }),
];

/** The drawing `BotFace` shows at rest: the head in the Bot's colour, its eyes and its antenna. */
function drawing(bot: TrayBot): SVGElement {
  const look = bot.look ?? defaultAvatar(bot.id);
  const eyes: StillEyes = bot.waiting ? "open" : "happy";
  const face = stillFace(look, eyes);
  const own = headPaint(look.color, botHue(bot.id, bot.hue));
  const head = look.color ?? own.head;
  const eye = look.eyeColor === null || look.eyeColor === "transparent" ? own.eyes : look.eyeColor;
  return draw(
    "svg",
    { viewBox: `0 0 ${AVATAR_BOX} ${AVATAR_BOX}`, class: "size-8 overflow-visible" },
    draw("path", { d: face.head, transform: face.headTransform, fill: head }),
    ...(face.antenna
      ? [
          draw("circle", {
            cx: String(face.antenna.x),
            cy: String(face.antenna.y),
            r: String(face.antenna.r),
            fill: head,
          }),
        ]
      : []),
    draw(
      "g",
      { transform: face.eyesTransform, fill: eye },
      ...face.eyes.map(({ d, transform }) => draw("path", { d, transform })),
    ),
  );
}

function faceOf(bot: TrayBot): HTMLElement {
  const face = make("span", "grid size-8 shrink-0 place-items-center");
  face.setAttribute("aria-hidden", "true");
  if (!bot.picture) {
    face.append(drawing(bot));
    return face;
  }
  const picture = make("img", "size-8 rounded-full object-cover");
  picture.alt = "";
  picture.addEventListener("error", () => face.replaceChildren(drawing(bot)));
  picture.src = bot.picture;
  face.append(picture);
  return face;
}

/** The workspace's tile, its logo on its colour or its initial, as wide as the faces under it. */
function tileOf(workspace: TrayWorkspace): HTMLElement {
  const colour = workspace.colour ?? (workspace.hue === null ? null : hueHex(workspace.hue));
  const ink =
    colour === null
      ? "bg-fill-3 text-ink-2"
      : inkOn(colour) === "dark"
        ? "on-light text-ink"
        : "on-dark text-ink";
  const tile = make(
    "span",
    `grid size-6 shrink-0 place-items-center overflow-hidden rounded-md text-caption font-medium ${ink}`,
  );
  tile.setAttribute("aria-hidden", "true");
  if (colour !== null) tile.style.background = colour;
  if (workspace.logo) {
    const logo = make("img", "size-full object-contain");
    logo.alt = "";
    logo.src = workspace.logo;
    tile.append(logo);
  } else {
    tile.append((/[\p{L}\p{N}]/u.exec(workspace.name)?.[0] ?? "?").toLocaleUpperCase());
  }
  return make("span", "grid w-8 shrink-0 place-items-center", tile);
}

const chevron = () =>
  draw(
    "svg",
    {
      viewBox: "0 0 24 24",
      "aria-hidden": "true",
      class: "size-3.5 shrink-0 text-ink-3 rtl:-scale-x-100",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    },
    draw("path", { d: "m9 18 6-6-6-6" }),
  );

const ROW =
  "flex w-full items-center gap-2.5 rounded-2xl px-2.5 text-start transition-colors duration-150 hover:bg-fill-1 focus-visible:-outline-offset-2 active:bg-fill-2";
const QUIET =
  "rounded-full px-2.5 py-1.5 text-footnote text-ink-2 transition-colors duration-150 hover:bg-fill-1 hover:text-ink active:bg-fill-2";

async function start(bridge: TrayBridge): Promise<void> {
  const page = element("page", HTMLElement);
  const head = element("head", HTMLElement);
  const title = element("title", HTMLHeadingElement);
  const list = element("list", HTMLDivElement);
  const foot = element("foot", HTMLElement);
  document.getElementById("mark")?.append(...mark());

  const button = (key: string, look: string, press: TrayPress, ...children: (Node | string)[]) => {
    const made = make("button", look, ...children);
    made.type = "button";
    made.dataset.key = key;
    made.addEventListener("click", () => bridge.press(press));
    return made;
  };

  const botRow = (workspace: string, bot: TrayBot) => {
    const words = make(
      "span",
      "min-w-0 flex-1",
      make("span", "block truncate text-footnote font-medium", make("bdi", "", bot.name)),
    );
    if (bot.line)
      words.append(
        make("span", "line-clamp-2 text-caption break-words text-ink-2", make("bdi", "", bot.line)),
      );
    const press: TrayPress = { kind: "bot", workspace, bot: bot.id };
    const row = button(`bot:${workspace}:${bot.id}`, `${ROW} py-1.5`, press, faceOf(bot), words);
    return make("li", "", row);
  };

  const workspaceRow = (workspace: TrayWorkspace) => {
    const words = make(
      "span",
      "min-w-0 flex-1 truncate text-footnote font-medium",
      make("bdi", "", workspace.name),
    );
    if (workspace.host)
      words.append(" ", make("bdi", "text-caption font-normal text-ink-2", workspace.host));
    return button(
      `open:${workspace.id}`,
      `${ROW} min-h-10 py-1.5`,
      { kind: "open", workspace: workspace.id },
      tileOf(workspace),
      words,
      chevron(),
    );
  };

  const paint = (state: TrayPanelState) => {
    const t = (key: string) => state.strings[key] ?? key;
    document.documentElement.lang = state.language;
    document.documentElement.dir = directionOf(state.language);
    title.textContent = t("title");
    const cards: HTMLElement[] = [];
    if (state.working) {
      const stop = button(
        "stop-work",
        "pressable min-h-8 w-full rounded-full bg-danger-soft px-3 py-1.5 text-footnote font-medium text-ink",
        { kind: "stop-work" },
        t("stop"),
      );
      const said = make("p", "text-footnote text-pretty", state.working);
      cards.push(make("section", "card space-y-2.5 p-3", said, stop));
    }
    for (const workspace of state.workspaces) {
      if (workspace.bots.length + workspace.more === 0) continue;
      const bots = make("ul", "", ...workspace.bots.map((bot) => botRow(workspace.id, bot)));
      if (workspace.more > 0) {
        const more = button(
          `more:${workspace.id}`,
          `${ROW} py-2 ps-13 text-footnote text-ink-2`,
          { kind: "open", workspace: workspace.id },
          t(`more:${workspace.id}`),
        );
        bots.append(make("li", "", more));
      }
      cards.push(make("section", "card p-1", workspaceRow(workspace), bots));
    }
    const quiet = state.workspaces.filter(({ bots, more }) => bots.length + more === 0);
    if (quiet.length > 0) {
      const rows = quiet.map((workspace) => make("li", "", workspaceRow(workspace)));
      cards.push(make("ul", "card p-1", ...rows));
    }
    if (!state.locked && state.workspaces.length === 0)
      cards.push(
        make(
          "div",
          "card p-1",
          button(
            "open",
            `${ROW} min-h-10 text-footnote font-medium`,
            { kind: "open", workspace: null },
            t("open"),
          ),
        ),
      );
    list.replaceChildren(...cards);

    const main =
      "pressable flex min-h-9 w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-1.5 text-footnote font-medium text-accent-ink";
    const actions: HTMLElement[] = [];
    if (state.locked) actions.push(button("unlock", main, { kind: "unlock" }, t("unlock")));
    else if (state.quickChat) {
      const words = make("bdi", "min-w-0 truncate", state.quickChat.label);
      const keys = make("kbd", "shrink-0 font-sans font-normal opacity-70", state.quickChat.keys);
      keys.dir = "ltr";
      actions.push(button("quick-chat", main, { kind: "quick-chat" }, words, keys));
    }
    const ends = make("div", "flex flex-wrap items-center justify-between gap-1");
    if (state.computer && !state.locked)
      ends.append(button("computer", QUIET, { kind: "computer" }, t("computer")));
    ends.append(button("quit", `${QUIET} ms-auto`, { kind: "quit" }, t("quit")));
    actions.push(ends);
    foot.replaceChildren(...actions);
    page.hidden = false;
  };

  const refresh = async () => {
    const state = await bridge.state();
    if (!state) return;
    keepingFocus(page, () => paint(state));
    bridge.drawn(Math.ceil(head.offsetHeight + list.offsetHeight + foot.offsetHeight));
  };
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") return bridge.press({ kind: "close" });
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const rows = [...page.querySelectorAll("button")];
    const at = rows.findIndex((row) => row === document.activeElement);
    rows[
      at === -1 && step < 0 ? rows.length - 1 : (at + step + rows.length) % rows.length
    ]?.focus();
  });
  // The panel closes with its focus and opens again with nothing chosen.
  window.addEventListener("blur", () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  bridge.onChanged(() => void refresh());
  await refresh();
}

if (window.novogentTray) void start(window.novogentTray);
