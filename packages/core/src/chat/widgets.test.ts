import assert from "node:assert/strict";
import { test } from "node:test";

import { markdownReport, parseMarkdown, plainText } from "./markdown.ts";
import {
  widgetDeltaMood,
  widgetFigure,
  widgetFraction,
  widgetNumber,
  widgetRows,
} from "./widgets.ts";

test("widget lines in a row draw as one group of cards, read leniently as a Bot writes them", () => {
  const tree = parseMarkdown(
    [
      "This month:",
      "",
      '::metric{label="Revenue" value="$21,430" unit="USD" delta="+3.5%" trend="18K 19.5K 21430" tone="blue"}',
      "::progress{label=Shops value=16 target=24 shape=ring}",
      '::breakdown{label="Spend" unit="USD" items="Models: 412; Tools: 96.5; Hosting: 40"}',
      "",
      '::goal{id="goal-0cc3d10afd55"}',
    ].join("\n"),
  );
  assert.equal(tree.length, 2);
  const group = tree[1];
  assert.ok(group?.t === "widgets");
  assert.deepEqual(
    group.items.map((item) => item.kind),
    ["metric", "progress", "breakdown", "goal"],
  );
  const [metric, , breakdown] = group.items;
  assert.ok(metric?.kind === "metric" && breakdown?.kind === "breakdown");
  assert.equal(metric.value, 21430);
  assert.deepEqual(metric.delta, { value: 3.5, percent: true });
  assert.deepEqual(metric.trend, [18000, 19500, 21430]);
  assert.equal(metric.tone, "blue");
  assert.deepEqual(breakdown.items[1], { name: "Tools", value: 96.5 });
  assert.match(plainText(tree), /Revenue: 21430 USD/);
});

test("a budget names a company Bot by ID or omits the Bot for the whole company", () => {
  const id = "b~0123456789abcdef0123456789abcdef";
  const [group] = parseMarkdown(
    [`::budget{bot="${id}"}`, "::budget{}", "::budget{bot=ada}", '::budget{bot=""}'].join("\n"),
  );
  assert.ok(group?.t === "widgets");
  assert.deepEqual(group.items, [
    { kind: "budget", bot: id, tone: "plain", note: null },
    { kind: "budget", bot: null, tone: "plain", note: null },
    { kind: "unread", label: null },
    { kind: "unread", label: null },
  ]);
});

test("plain figures in a run sit side by side as tiles, and a figure with a line stays a card", () => {
  const widgets = (lines: string[]) => {
    const group = parseMarkdown(lines.join("\n"))[0];
    assert.ok(group?.t === "widgets");
    return group.items;
  };
  const rows = widgetRows(
    widgets([
      "::metric{label=Matched value=38}",
      "::metric{label=Open value=4}",
      '::metric{label=Unpaid value=6820 unit="TRY"}',
      '::metric{label=Revenue value=21430 trend="18K 21430"}',
      "::metric{label=Alone value=1}",
    ]),
  );
  assert.deepEqual(
    rows.map((row) => (row.kind === "tiles" ? row.items.length : row.widget.kind)),
    [3, "metric", "metric"],
  );
  const four = widgetRows(widgets(["a", "b", "c", "d"].map((l) => `::metric{label=${l} value=1}`)));
  assert.deepEqual(
    four.map((row) => (row.kind === "tiles" ? row.items.length : 0)),
    [2, 2],
    "no row of tiles holds one figure",
  );
  assert.equal(widgetFigure(6820, "TRY", "en", { narrow: true }).main, "₺6,820");
});

test("a time for the calendar is a card of its own, and one without its offset goes back to the Bot", () => {
  const [group] = parseMarkdown('::event{title="Dentist" start="2026-12-31"}');
  assert.ok(group?.t === "widgets");
  const [widget] = group.items;
  assert.ok(widget?.kind === "event");
  assert.deepEqual(widget.event.when, { allDay: true, first: "2026-12-31", last: "2026-12-31" });
  assert.equal(plainText([group]), "Dentist: 2026-12-31");
  const { widgets } = markdownReport('::event{title="Dentist" start="2026-12-31T15:00"}');
  assert.match(widgets[0] ?? "", /^::event start="2026-12-31T15:00" is a day such as/);
});

test("a widget line that cannot be read is an empty card, and what is wrong goes back to the Bot", () => {
  const source = [
    '::metric{label="Revenue" value="a lot"}',
    '::progress{label="Shops" value="16" target="0"}',
    '::goal{id="Q3 revenue"}',
    '::metric{label="Cost" value="12" tone="neon"}',
  ].join("\n");
  const tree = parseMarkdown(source);
  const group = tree[0];
  assert.ok(tree.length === 1 && group?.t === "widgets");
  assert.deepEqual(
    group.items.map((item) => (item.kind === "unread" ? item.label : item.kind)),
    ["Revenue", "Shops", null, "Cost"],
  );
  assert.equal(plainText(tree), "", "a person never reads the line's own markup");
  const { widgets } = markdownReport(source);
  assert.equal(widgets.length, 4);
  assert.match(widgets[0] ?? "", /^::metric needs value=/);
  assert.match(widgets[1] ?? "", /^::progress needs target=/);
  assert.match(widgets[2] ?? "", /^::goal needs id=/);
  assert.match(widgets[3] ?? "", /tone="neon" is not one of/);
  assert.deepEqual(markdownReport("::preview{file=board.html}").widgets, []);
});

test("figures read in the person's language, and a change is good or bad by the way it should move", () => {
  assert.equal(widgetNumber("1.2M"), 1_200_000);
  assert.equal(widgetNumber("−120"), -120);
  assert.equal(widgetNumber("12 shops"), null);
  assert.deepEqual(widgetFigure(21430, "USD", "en"), { main: "$21,430", unit: null });
  assert.deepEqual(widgetFigure(12.5, "%", "tr"), { main: "%12,5", unit: null });
  assert.deepEqual(widgetFigure(16, "shops", "en"), { main: "16", unit: "shops" });
  const together = widgetFraction([412, 96.5]);
  assert.equal(widgetFigure(412, "USD", "en", { fraction: together }).main, "$412.00");
  assert.equal(widgetFigure(415_000, "USD", "en", { compact: true }).main, "$415K");
  assert.equal(widgetDeltaMood({ value: 4, percent: true }, "down"), "bad");
  assert.equal(widgetDeltaMood({ value: -4, percent: true }, "down"), "good");
});
