import type { BroughtLine } from "@novogent/api/schemas/bring-over";
import { describeWhen, type RosterRow } from "@novogent/core";
import { type ReviewLine, type useBringOver, useRoutineWords } from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { cn } from "@novogent/ui/lib/utils";
import { Check } from "lucide-react";
import { useMemo, useState } from "react";

import { useBotOptions } from "@/components/bot-options";
import { ListGroup } from "@/components/settings/list";
import { EmptyState, Notice } from "@/components/states";

type Over = ReturnType<typeof useBringOver>;
/** Lines of a group shown before the rest is asked for. */
const SHOWN = 8;
const KINDS = ["fact", "style", "skill", "routine"] as const;

/** The lines read out of the answer, by where they go, and the button that keeps the ticked ones. */
export function ReviewLines({
  over,
  review,
  bots,
  taker,
  onTaker,
  sorter,
}: {
  over: Over;
  review: NonNullable<Over["review"]>;
  /** The Bots that may take the ticked skills and routines. */
  bots: readonly RosterRow[];
  taker: RosterRow | null;
  onTaker: (botId: string) => void;
  /** The Bot that sorts what was not placed; null when the person may write to none. */
  sorter: RosterRow | null;
}) {
  const { t, i18n } = useTranslation();
  const { items, withheld, rest } = review;
  const options = useBotOptions(useMemo(() => bots.map(({ bot }) => bot), [bots]));
  const toBot = over.needsBot.manage || over.needsBot.assign;
  return (
    <>
      {withheld.length > 0 ? (
        <Notice tone="warning" data-bring-over="withheld">
          {t("bringOver.withheld", { what: joinList(withheld, i18n.language) })}
        </Notice>
      ) : null}
      {KINDS.map((kind) => (
        <Group
          key={kind}
          kind={kind}
          items={items.filter(({ line }) => line.kind === kind)}
          onChange={over.change}
        />
      ))}
      {rest ? (
        <section className="space-y-3 card p-4" data-bring-over="rest">
          <h2 className="text-body font-semibold">
            {items.length > 0 ? t("bringOver.rest.some") : t("bringOver.rest.all")}
          </h2>
          <p
            // Scrolls on its own, so the keyboard has to reach it.
            tabIndex={0}
            role="region"
            aria-label={t("bringOver.rest.text")}
            dir="auto"
            className="max-h-44 overflow-y-auto rounded-xl bg-fill-1 px-3.5 py-3 text-footnote whitespace-pre-wrap text-ink-2 [overflow-wrap:anywhere]"
          >
            {rest}
          </p>
          {sorter ? (
            <>
              <p className="text-subhead text-pretty text-ink-2">
                {t("bringOver.rest.body", { name: sorter.bot.name })}
              </p>
              {/* Sending it opens the chat, which would lose the ticks of the lines on this page. */}
              {over.ticked > 0 ? (
                <p className="text-footnote text-pretty text-ink-2">{t("bringOver.rest.first")}</p>
              ) : (
                <Button
                  variant={items.length > 0 ? "secondary" : "primary"}
                  busy={over.sorting}
                  disabled={over.keeping}
                  onClick={() => over.sortBy(sorter.id)}
                  data-action="let-bot-sort"
                >
                  {t("bringOver.rest.sort", { name: sorter.bot.name })}
                </Button>
              )}
            </>
          ) : null}
        </section>
      ) : null}
      {items.length === 0 ? (
        rest || withheld.length > 0 ? null : (
          <EmptyState>{t("bringOver.nothing")}</EmptyState>
        )
      ) : (
        <div className="space-y-4">
          {toBot ? (
            taker ? (
              <Field label={t("bringOver.bot.label")} hint={t("bringOver.bot.hint")}>
                {({ id, describedBy }) => (
                  <Select
                    id={id}
                    name="bot"
                    aria-describedby={describedBy}
                    value={taker.id}
                    onValueChange={onTaker}
                    options={options}
                    className="w-full"
                  />
                )}
              </Field>
            ) : (
              <Notice tone="warning">{t("bringOver.bot.none")}</Notice>
            )
          ) : null}
          <Button
            variant="primary"
            busy={over.keeping}
            disabled={over.ticked === 0 || (toBot && !taker)}
            onClick={() => over.keep(toBot ? (taker?.id ?? null) : null)}
            data-action="bring-over-keep"
          >
            {t("bringOver.keep", { count: over.ticked })}
          </Button>
        </div>
      )}
    </>
  );
}

function Group({
  kind,
  items,
  onChange,
}: {
  kind: (typeof KINDS)[number];
  items: readonly ReviewLine[];
  onChange: Over["change"];
}) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  if (items.length === 0) return null;
  const shown = all ? items : items.slice(0, SHOWN);
  const more = items.length - shown.length;
  return (
    <ListGroup title={t(`bringOver.group.${kind}`)} footer={t(`bringOver.groupNote.${kind}`)}>
      {shown.map((item) => (
        <Line key={item.id} item={item} onChange={onChange} />
      ))}
      {more > 0 ? (
        <li className="separator-t">
          <button
            type="button"
            onClick={() => setAll(true)}
            className="min-h-11 w-full px-4 text-start text-subhead text-ink-2 hover:bg-fill-1"
          >
            {t("bringOver.more", { count: more })}
          </button>
        </li>
      ) : null}
    </ListGroup>
  );
}

function Line({ item, onChange }: { item: ReviewLine; onChange: Over["change"] }) {
  const { t } = useTranslation();
  const { id, line, on } = item;
  const name = line.kind === "skill" || line.kind === "routine" ? line.name : line.text;
  const edit = (next: BroughtLine) => onChange(id, { line: next });
  return (
    <li
      className="flex items-start gap-1 py-1.5 ps-2 pe-4 not-first:separator-t"
      data-brought={line.kind}
    >
      <label className="relative grid size-11 shrink-0 cursor-pointer place-items-center rounded-full has-focus-visible:outline-2 has-focus-visible:outline-focus-ring">
        <input
          type="checkbox"
          className="peer sr-only"
          checked={on}
          onChange={(event) => onChange(id, { on: event.target.checked })}
          aria-label={t("bringOver.take", { name })}
        />
        <span
          aria-hidden
          className={cn(
            "grid size-6 place-items-center rounded-full transition-colors",
            on ? "bg-accent text-accent-ink" : "ring-[1.5px] ring-line-strong ring-inset",
          )}
        >
          {on ? <Check className="size-4" strokeWidth={2.75} /> : null}
        </span>
      </label>
      <div className="min-w-0 flex-1 space-y-2 py-1">
        {line.kind === "skill" ? (
          <SkillFields line={line} edit={edit} />
        ) : line.kind === "routine" ? (
          <RoutineFields line={line} edit={edit} />
        ) : (
          <Words
            label={t("bringOver.edit.line")}
            value={line.text}
            max={line.kind === "fact" ? 2000 : 1000}
            onChange={(text) => edit({ ...line, text })}
          />
        )}
        <Marks item={item} />
      </div>
    </li>
  );
}

/** What the person should know before the tick: why it is off, what is remembered, what failed. */
function Marks({ item: { line, why, near, left } }: { item: ReviewLine }) {
  const { t } = useTranslation();
  return (
    <>
      {left ? (
        <p role="alert" className="text-footnote text-pretty text-danger">
          {t(`bringOver.left.${left}`)}
        </p>
      ) : null}
      {why ? (
        <p className="text-footnote text-pretty text-ink-2">{t(`bringOver.why.${why}`)}</p>
      ) : near ? (
        <p className="text-footnote text-pretty text-ink-2 [overflow-wrap:anywhere]">
          {t("bringOver.near", { text: near })}
        </p>
      ) : line.kind === "fact" ? (
        <p className="text-footnote text-ink-2">{t("bringOver.new")}</p>
      ) : null}
    </>
  );
}

function Words({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: string;
  max: number;
  onChange: (value: string) => void;
}) {
  return (
    <Textarea
      aria-label={label}
      dir="auto"
      rows={1}
      maxLength={max}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="max-h-72 min-h-11 compact:min-h-9"
    />
  );
}

function SkillFields({
  line,
  edit,
}: {
  line: Extract<BroughtLine, { kind: "skill" }>;
  edit: (next: BroughtLine) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <p className="text-subhead font-medium [overflow-wrap:anywhere]">{line.name}</p>
      <Words
        label={t("bringOver.edit.about")}
        value={line.description}
        max={200}
        onChange={(description) => edit({ ...line, description })}
      />
      <details>
        <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-lg text-footnote font-medium text-ink-2 select-none hover:text-ink">
          {t("bringOver.edit.steps")}
        </summary>
        <Words
          label={t("bringOver.edit.steps")}
          value={line.body}
          max={60_000}
          onChange={(body) => edit({ ...line, body })}
        />
      </details>
    </>
  );
}

function RoutineFields({
  line,
  edit,
}: {
  line: Extract<BroughtLine, { kind: "routine" }>;
  edit: (next: BroughtLine) => void;
}) {
  const { t } = useTranslation();
  const { words } = useRoutineWords();
  return (
    <>
      <Input
        aria-label={t("bringOver.edit.name")}
        dir="auto"
        maxLength={80}
        value={line.name}
        onChange={(event) => edit({ ...line, name: event.target.value })}
      />
      <p className="text-footnote text-ink-2">{describeWhen(line.when, words)}</p>
      <Words
        label={t("bringOver.edit.task")}
        value={line.instruction}
        max={8000}
        onChange={(instruction) => edit({ ...line, instruction })}
      />
    </>
  );
}
