import { COMPANY_BOT_ID } from "@novogent/api/schemas/bot-id";
import { GOAL_ID_PATTERN } from "@novogent/api/schemas/goal-id";

import { type CalendarEvent, eventText, readEvent } from "./calendar-event.ts";

/**
 * A widget: what a Bot's reply shows as a card the app draws, written as a line of its own,
 * `::metric{label="Revenue" value="21430" unit="USD"}` (Hermes's transcript directive). Every
 * value is a string a Bot wrote, read leniently here; a line that cannot be read becomes an
 * `unread` card and its problem goes back to the Bot. `goal` and `budget` name company data the card reads live.
 */
export type Widget =
  | (Card & {
      kind: "metric";
      label: string;
      value: number;
      unit: string | null;
      delta: WidgetDelta | null;
      /** Which way of the delta is good news: revenue up, cost down. */
      good: "up" | "down";
      /** Earlier values, oldest first, for the line under the figure. */
      trend: number[];
    })
  | (Card & {
      kind: "progress";
      label: string;
      value: number;
      target: number;
      unit: string | null;
      shape: "bar" | "ring";
    })
  | (Card & { kind: "breakdown"; label: string; unit: string | null; items: WidgetShare[] })
  | (Card & { kind: "ranking"; label: string; unit: string | null; items: WidgetShare[] })
  | { kind: "goal"; id: string; tone: WidgetTone; note: null }
  | { kind: "budget"; bot: string | null; tone: WidgetTone; note: null }
  | { kind: "event"; event: CalendarEvent; tone: WidgetTone; note: null }
  /** A line that could not be read: an empty card in its place, named by its label if it has one. */
  | { kind: "unread"; label: string | null };

interface Card {
  tone: WidgetTone;
  /** A line under the card's title: the period, the source. */
  note: string | null;
}

export interface WidgetDelta {
  value: number;
  percent: boolean;
}

export interface WidgetShare {
  name: string;
  value: number;
}

/** The widgets a line can name; `unread` is what a line that cannot be read becomes. */
export const WIDGET_KINDS = [
  "metric",
  "progress",
  "breakdown",
  "ranking",
  "goal",
  "budget",
  "event",
] as const satisfies readonly Exclude<Widget["kind"], "unread">[];

export const WIDGET_TONES = [
  "plain",
  "dark",
  "blue",
  "orange",
  "green",
  "pink",
  "violet",
  "teal",
  "amber",
  "red",
] as const;
export type WidgetTone = (typeof WIDGET_TONES)[number];

/** The data palette's slot (`--ng-data-N`) a hue tone draws in; plain and dark have none. */
export const WIDGET_TONE_SLOTS: Record<WidgetTone, number | null> = {
  plain: null,
  dark: null,
  blue: 1,
  orange: 2,
  green: 3,
  pink: 4,
  violet: 5,
  teal: 6,
  amber: 7,
  red: 8,
};

/** A metric a row of tiles holds: a figure and its label, with no line, change or note. */
export type FigureWidget = Extract<Widget, { kind: "metric" }>;

/** One row of a reply's widgets: a card, or two or three plain figures as tiles side by side. */
export type WidgetRow = { kind: "card"; widget: Widget } | { kind: "tiles"; items: FigureWidget[] };

const plainFigure = (widget: Widget): widget is FigureWidget =>
  widget.kind === "metric" &&
  widget.trend.length < 2 &&
  widget.delta === null &&
  widget.note === null;

/** Rows of three for a run of plain figures, ending in rows of two so no row holds one. */
function tileSizes(count: number): number[] {
  const sizes: number[] = [];
  for (let left = count; left > 0;) {
    const size = left === 4 ? 2 : Math.min(left, 3);
    sizes.push(size);
    left -= size;
  }
  return sizes;
}

/**
 * How a reply's widget lines are laid out: a run of two or more plain figures (a value and a
 * label, nothing else) becomes rows of tiles side by side, read at a glance; every other line,
 * and a figure on its own, is a card.
 */
export function widgetRows(items: readonly Widget[]): WidgetRow[] {
  const rows: WidgetRow[] = [];
  let run: FigureWidget[] = [];
  const close = () => {
    const [only] = run;
    if (run.length === 1 && only) rows.push({ kind: "card", widget: only });
    else if (run.length > 1)
      for (const size of tileSizes(run.length))
        rows.push({ kind: "tiles", items: run.splice(0, size) });
    run = [];
  };
  for (const widget of items) {
    if (plainFigure(widget)) {
      run.push(widget);
      continue;
    }
    close();
    rows.push({ kind: "card", widget });
  }
  close();
  return rows;
}

/**
 * A widget line read: the widget, or the empty card it shows instead with what kept it from
 * showing, said to the Bot that wrote it.
 */
export type WidgetRead =
  | { ok: true; widget: Widget }
  | { ok: false; widget: Extract<Widget, { kind: "unread" }>; problem: string };

const LABEL_MAX = 60;
const NOTE_MAX = 120;
const UNIT_MAX = 12;
const ITEMS_MAX = 12;
const TREND_MAX = 60;

const clip = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

/**
 * A number as a Bot writes it: "21430", "21,430", "-3.5", "+12%", "32K", "1.2M" or "$1,248";
 * null for anything else. A comma groups thousands, a dot marks decimals.
 */
export function widgetNumber(text: string): number | null {
  const match = /^\s*([-+−])?\s*\p{Sc}?\s*(\d[\d,_]*(?:\.\d+)?)\s*([kmb])?\s*%?\s*$/iu.exec(text);
  if (!match?.[2]) return null;
  const scale = { k: 1e3, m: 1e6, b: 1e9 }[match[3]?.toLowerCase() ?? ""] ?? 1;
  const value = Number(match[2].replace(/[,_]/g, "")) * scale;
  if (!Number.isFinite(value)) return null;
  return match[1] === "-" || match[1] === "−" ? -value : value;
}

function readShares(text: string): WidgetShare[] | string {
  const items: WidgetShare[] = [];
  for (const entry of text.split(/[;\n]/)) {
    if (!entry.trim()) continue;
    const at = Math.max(entry.lastIndexOf(":"), entry.lastIndexOf("="));
    const name = at > 0 ? entry.slice(0, at).trim() : "";
    const value = at > 0 ? widgetNumber(entry.slice(at + 1)) : null;
    if (!name || value === null || value < 0)
      return `"${entry.trim()}" is not "name: value" with a number of 0 or more`;
    items.push({ name: clip(name, LABEL_MAX), value });
  }
  if (items.length === 0) return `items="…" lists "name: value" pairs, split by ";"`;
  if (items.length > ITEMS_MAX) return `items="…" holds at most ${ITEMS_MAX} pairs`;
  return items;
}

const isWidgetKind = (name: string): name is (typeof WIDGET_KINDS)[number] =>
  (WIDGET_KINDS as readonly string[]).includes(name);

/**
 * The widget a `::name{…}` line draws, or what is wrong with it; null when `name` is not a
 * widget, such as `preview` or a directive another surface draws.
 */
export function readWidget(name: string, attributes: Map<string, string>): WidgetRead | null {
  if (!isWidgetKind(name)) return null;
  const kind = name;
  const get = (key: string) => attributes.get(key)?.trim() || null;
  const named = get("label") ?? get("title");
  const fail = (problem: string): WidgetRead => ({
    ok: false,
    widget: {
      kind: "unread",
      label: named ? clip(named, LABEL_MAX) : null,
    },
    problem: `::${kind} ${problem}`,
  });
  const toneText = get("tone")?.toLowerCase() ?? "plain";
  const tone = (WIDGET_TONES as readonly string[]).includes(toneText)
    ? (toneText as WidgetTone)
    : null;
  if (!tone) return fail(`tone="${toneText}" is not one of ${WIDGET_TONES.join(", ")}`);

  if (kind === "goal") {
    const id = get("id");
    return id && GOAL_ID_PATTERN.test(id)
      ? { ok: true, widget: { kind, id, tone, note: null } }
      : fail(`needs id="goal-…", the id of one of the company's goals`);
  }
  if (kind === "budget") {
    const bot = attributes.get("bot")?.trim() ?? null;
    return bot === null || COMPANY_BOT_ID.test(bot)
      ? { ok: true, widget: { kind, bot, tone, note: null } }
      : fail(`bot="${bot}" needs the id from bots.list. Omit bot for the company's budget.`);
  }

  if (kind === "event") {
    const event = readEvent(named, get);
    return typeof event === "string"
      ? fail(event)
      : { ok: true, widget: { kind, event, tone, note: null } };
  }

  const label = named;
  if (!label) return fail(`needs label="…", what the figures are`);
  const unitText = get("unit");
  if (unitText && unitText.length > UNIT_MAX)
    return fail(`unit="${unitText}" is longer than ${UNIT_MAX} characters`);
  const card = {
    tone,
    note: get("note") ? clip(get("note") ?? "", NOTE_MAX) : null,
    label: clip(label, LABEL_MAX),
    unit: unitText,
  };

  if (kind === "metric") {
    const value = widgetNumber(get("value") ?? "");
    if (value === null) return fail(`needs value="…", a number such as 21430 or 32K`);
    const widgetDeltaText = get("delta");
    const deltaValue = widgetDeltaText === null ? null : widgetNumber(widgetDeltaText);
    if (widgetDeltaText !== null && deltaValue === null)
      return fail(`delta="${widgetDeltaText}" is not a change such as +3.5% or -120`);
    const goodText = get("good") ?? "up";
    if (goodText !== "up" && goodText !== "down")
      return fail(`good="${goodText}" is "up" or "down", the way the figure should move`);
    const trend = (get("trend") ?? "")
      .split(/[\s;,]+/)
      .filter(Boolean)
      .map(widgetNumber);
    if (trend.some((point) => point === null))
      return fail(`trend="…" is numbers split by spaces, oldest first`);
    return {
      ok: true,
      widget: {
        kind,
        ...card,
        value,
        delta:
          deltaValue === null || widgetDeltaText === null
            ? null
            : { value: deltaValue, percent: widgetDeltaText.trim().endsWith("%") },
        good: goodText,
        trend: (trend as number[]).slice(-TREND_MAX),
      },
    };
  }
  if (kind === "progress") {
    const value = widgetNumber(get("value") ?? "");
    const target = widgetNumber(get("target") ?? "");
    if (value === null) return fail(`needs value="…", where it stands now, a number`);
    if (target === null || target <= 0) return fail(`needs target="…", a number above 0`);
    const shape = get("shape") ?? "bar";
    if (shape !== "bar" && shape !== "ring") return fail(`shape="${shape}" is "bar" or "ring"`);
    return { ok: true, widget: { kind, ...card, value, target, shape } };
  }
  const items = readShares(get("items") ?? "");
  if (typeof items === "string") return fail(items);
  if (kind === "breakdown" && items.every((item) => item.value === 0))
    return fail(`items="…" adds up to nothing`);
  return { ok: true, widget: { kind, ...card, items } };
}

/** A widget's figures as words, for a reply read as plain text; live widgets name what they read. */
export function widgetText(widget: Widget): string {
  const unit = (value: number, of: string | null) => (of ? `${value} ${of}` : `${value}`);
  switch (widget.kind) {
    case "metric":
      return `${widget.label}: ${unit(widget.value, widget.unit)}`;
    case "progress":
      return `${widget.label}: ${unit(widget.value, widget.unit)} / ${unit(widget.target, widget.unit)}`;
    case "breakdown":
    case "ranking":
      return [
        widget.label,
        ...widget.items.map((item) => `${item.name}: ${unit(item.value, widget.unit)}`),
      ].join("\n");
    case "event":
      return eventText(widget.event);
    case "goal":
    case "budget":
    case "unread":
      return "";
  }
}

const CURRENCY = /^[A-Z]{3}$/;

/** The decimals figures shown together take, so a list reads "$412.00" beside "$96.50". */
export function widgetFraction(values: readonly number[]): number {
  return values.every(Number.isInteger) ? 0 : 2;
}

/**
 * A figure in the person's language: the number with its currency or percent sign as `main`, and a
 * unit of another kind apart, to set smaller beside it. Large numbers shorten ("415K") when
 * `compact`; `fraction` fixes the decimals for figures shown together ({@link widgetFraction}).
 */
export function widgetFigure(
  value: number,
  unit: string | null,
  locale: string,
  {
    compact = false,
    fraction,
    narrow = false,
  }: { compact?: boolean; fraction?: number; narrow?: boolean } = {},
): { main: string; unit: string | null } {
  // Money shows its cents once it has any; another number only the decimals it has.
  const money = unit !== null && CURRENCY.test(unit);
  const whole = Number.isInteger(value);
  const shape: Intl.NumberFormatOptions = {
    minimumFractionDigits: fraction ?? (whole || !money ? 0 : 2),
    maximumFractionDigits: fraction ?? (whole ? 0 : 2),
    ...(compact && Math.abs(value) >= 1e5
      ? { notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 1 }
      : {}),
  };
  if (money)
    try {
      return {
        main: new Intl.NumberFormat(locale, {
          ...shape,
          style: "currency",
          currency: unit,
          ...(narrow ? { currencyDisplay: "narrowSymbol" } : {}),
        }).format(value),
        unit: null,
      };
    } catch {
      // Not a currency Intl knows: the code stands as a unit.
    }
  if (unit === "%")
    return {
      main: new Intl.NumberFormat(locale, { ...shape, style: "percent" }).format(value / 100),
      unit: null,
    };
  return { main: new Intl.NumberFormat(locale, shape).format(value), unit };
}

/** A change with its sign, "+3.5%" or "−120", in the person's language. */
export function widgetDeltaText(delta: WidgetDelta, locale: string): string {
  const number = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 2,
    signDisplay: "exceptZero",
    ...(delta.percent ? { style: "percent" } : {}),
  }).format(delta.percent ? delta.value / 100 : delta.value);
  return number.replace("-", "−");
}

/** Whether a change is good news, bad news or no change, by the way the figure should move. */
export function widgetDeltaMood(delta: WidgetDelta, good: "up" | "down"): "good" | "bad" | "flat" {
  if (delta.value === 0) return "flat";
  return delta.value > 0 === (good === "up") ? "good" : "bad";
}
