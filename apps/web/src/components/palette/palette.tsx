import {
  markedPieces,
  openPaletteFilter,
  paletteFiltered,
  paletteKeep,
  paletteMove,
  type PaletteSection,
  type Ranked,
} from "@novogent/core";
import {
  type PaletteRow,
  paletteSource,
  type PaletteViewSection,
  paletteVisit,
  usePaletteView,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { fieldClass } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { Check, RotateCw, Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { AppIcon } from "@/components/apps/app-icon";
import { BotFace } from "@/components/bot-face";
import { MachineLabel, MachineStatus } from "@/components/roster/machines";
import { useShell } from "@/components/shell/shell-context";
import { EmptyState } from "@/components/states";
import { useBackdropPress } from "@/lib/backdrop-press";
import { afterDraft } from "@/lib/use-draft";

import { paletteIcon, usePaletteEntries } from "./entries";
import { FilterBar } from "./filter-bar";
import { Keys } from "./keys";
import { usePreferences, useRunTarget } from "./run";
import { ShortcutsSheet } from "./shortcuts-sheet";
import { closeLayer, rememberRecent, storedRecents, useFinePointer, useLayer } from "./state";

/** The palette and the shortcut help, loaded on their first use (see `PaletteLayer`). */
export function PaletteLayers() {
  const layer = useLayer();
  return (
    <>
      <PaletteDialog open={layer === "palette"} />
      <ShortcutsSheet open={layer === "shortcuts"} />
    </>
  );
}

/**
 * Search and commands: a full-screen sheet on phones, a dialog near the top from 900 px. It is a
 * native modal `<dialog>`, so the page behind is inert, Esc closes it and focus goes back where it
 * was; its content mounts on every open, so each opening starts from an empty field.
 */
function PaletteDialog({ open }: { open: boolean }) {
  const { t } = useTranslation();
  const backdrop = useBackdropPress<HTMLDialogElement>(closeLayer);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      data-palette-layer=""
      aria-label={t("palette.open")}
      // Esc closes the layer at once; the close event comes a task later and may find the
      // palette opened again by a quick Cmd/Ctrl+K, which it must leave open.
      onCancel={closeLayer}
      onClose={(event) => {
        if (!event.currentTarget.open) closeLayer();
      }}
      {...backdrop}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-bg p-0 text-ink outline-none backdrop:bg-scrim open:animate-fade min-[900px]:mx-auto min-[900px]:mt-[12dvh] min-[900px]:mb-auto min-[900px]:h-auto min-[900px]:max-h-[min(36rem,76dvh)] min-[900px]:w-[min(40rem,calc(100vw-3rem))] min-[900px]:rounded-xl min-[900px]:bg-elevated min-[900px]:shadow-float min-[900px]:ring-1 min-[900px]:ring-line"
    >
      {open ? <PaletteBody /> : null}
    </dialog>
  );
}

const retryId = (section: PaletteSection) => `retry:${section}`;

function PaletteBody() {
  const { t } = useTranslation();
  const fine = useFinePointer();
  const preferences = usePreferences();
  const run = useRunTarget();
  const { wide, columns, roster } = useShell();
  const navigate = useNavigate();
  const field = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [unfiltered] = useState(() => openPaletteFilter(Date.now()));
  const [filter, setFilter] = useState(unfiltered);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [recents] = useState(storedRecents);
  const listId = useId();
  const { prepared, states, partial, retry, filterable, ask } = usePaletteEntries({
    open: true,
    query,
    filter,
    theme: preferences.theme,
    textSize: preferences.textSize,
    language: preferences.language,
    keyboard: fine,
    ...(wide ? { columnsHidden: columns.hidden } : {}),
  });
  // A listbox holds only what can be chosen; a section that is still loading waits beside it.
  const { typed, loading, choosable, pending, missing, nothing, count } = usePaletteView({
    prepared,
    states,
    partial,
    query,
    recents,
  });

  const ids = useMemo(
    () =>
      choosable.flatMap((section) => [
        ...section.items.map((item) => item.entry.id),
        ...(section.state === "failed" ? [retryId(section.section)] : []),
      ]),
    [choosable],
  );
  const active = paletteKeep(ids, activeId);
  const optionId = (id: string) => `${listId}-${encodeURIComponent(id)}`;

  useEffect(() => {
    if (!active) return;
    document
      .getElementById(`${listId}-${encodeURIComponent(active)}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  const choose = (id: string | null) => {
    if (!id) return;
    const failed = choosable.find((section) => retryId(section.section) === id);
    if (failed) {
      retry(failed.section);
      return;
    }
    const entry = choosable
      .flatMap((section) => section.items)
      .find((item) => item.entry.id === id)?.entry;
    if (!entry || entry.target.kind === "retry") return;
    rememberRecent(paletteVisit(entry));
    closeLayer();
    run(entry.target);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActiveId(paletteMove(ids, active, event.key === "ArrowDown" ? 1 : -1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(active);
    }
  };

  const listed = choosable.length > 0;
  const filtered = filterable && paletteFiltered(filter);

  return (
    <div
      className={cn(
        "flex h-full max-h-[inherit] flex-col",
        // The filters' lists and calendar open inside the dialog, which cuts off what passes its edge.
        filterable && "min-[900px]:min-h-[min(36rem,76dvh)]",
      )}
    >
      <div className="flex shrink-0 items-center gap-1 px-4 pt-[max(var(--ng-inset-top),8px)] pb-2 hairline-b min-[900px]:gap-3 min-[900px]:px-4 min-[900px]:pt-0 min-[900px]:pb-0">
        <label className="relative flex min-w-0 flex-1 items-center">
          <span className="sr-only">{t("palette.label")}</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute start-3 size-4.5 text-ink-3 min-[900px]:start-1 min-[900px]:size-5"
            strokeWidth={2}
          />
          <input
            ref={field}
            type="text"
            role="combobox"
            aria-expanded={listed}
            aria-controls={listed ? listId : undefined}
            aria-autocomplete="list"
            aria-activedescendant={active ? optionId(active) : undefined}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            value={query}
            placeholder={t("palette.placeholder")}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
            className={cn(
              fieldClass,
              "h-10 pe-3 ps-9.5 min-[900px]:h-14 min-[900px]:rounded-none min-[900px]:bg-transparent! min-[900px]:ps-9 min-[900px]:shadow-none!",
            )}
          />
        </label>
        <Button variant="accent" onClick={closeLayer} className="-me-3 min-[900px]:hidden">
          {t("palette.cancel")}
        </Button>
        {fine ? (
          <span className="hidden flex-none min-[900px]:block">
            <Keys combo="esc" small />
          </span>
        ) : null}
      </div>

      {filterable ? (
        <FilterBar
          filter={filter}
          bots={roster.rows}
          surface={wide ? "card" : "ground"}
          onChange={setFilter}
        />
      ) : null}

      {/* A tab stop of its own: a long list scrolls by keyboard too, while arrows stay the field's. */}
      <div
        tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain pt-2 pb-[max(env(safe-area-inset-bottom),12px)] focus-visible:outline-offset-[-2px] min-[900px]:pb-2"
      >
        {listed ? (
          <div id={listId} role="listbox" aria-label={t("palette.results")}>
            {choosable.map((section) => (
              <SectionView
                key={section.section}
                section={section}
                partial={partial[section.section]}
                active={active}
                optionId={optionId}
                fine={fine}
                onHover={setActiveId}
                onChoose={choose}
              />
            ))}
          </div>
        ) : null}
        {pending.map((section) => (
          <PendingSection key={section.section} section={section.section} />
        ))}
        {missing.map((section) => (
          <PartialNote key={section} text={partial[section]} />
        ))}
        {nothing ? (
          <div className="animate-fade">
            <EmptyState
              quiet
              title={t(filtered ? "palette.noneFiltered" : "palette.none", { query: query.trim() })}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {filtered ? (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setFilter(unfiltered);
                        field.current?.focus();
                      }}
                    >
                      {t("palette.filter.clear")}
                    </Button>
                  ) : null}
                  {ask ? (
                    <Button
                      variant="secondary"
                      data-action="ask-main"
                      onClick={() => {
                        closeLayer();
                        void afterDraft(ask.botId, ask.text).then((text) =>
                          navigate({
                            to: "/bots/$botId",
                            params: { botId: ask.botId },
                            search: { text },
                          }),
                        );
                      }}
                    >
                      {t("palette.ask", { name: ask.name })}
                    </Button>
                  ) : null}
                </div>
              }
            >
              {filtered ? null : t("palette.noneHint")}
            </EmptyState>
          </div>
        ) : null}
      </div>

      {fine ? (
        <div className="hidden shrink-0 items-center gap-4 px-4 py-2 text-caption text-ink-2 hairline-t min-[900px]:flex">
          <span className="flex items-center gap-1.5">
            <Keys combo="up down" small />
            {t("palette.hints.move")}
          </span>
          <span className="flex items-center gap-1.5">
            <Keys combo="enter" small />
            {t("palette.hints.open")}
          </span>
          <span className="flex items-center gap-1.5">
            <Keys combo="esc" small />
            {t("palette.hints.close")}
          </span>
        </div>
      ) : null}
      <p role="status" className="sr-only">
        {typed && !loading ? t("palette.count", { count }) : ""}
      </p>
    </div>
  );
}

const headClass =
  "px-5 pt-1 pb-1 text-footnote font-semibold text-ink-2 min-[900px]:px-4 min-[900px]:text-caption";

/** A searched section still on its way: its header and a quiet row saying what it is doing. */
function PendingSection({ section }: { section: PaletteSection }) {
  const { t } = useTranslation();
  const headId = useId();
  return (
    <section aria-labelledby={headId} aria-busy="true" className="pb-2">
      <h2 id={headId} className={headClass}>
        {t(`palette.sections.${section}`)}
      </h2>
      <p className="mx-2 flex min-h-11 items-center gap-3 px-2.5 text-footnote text-ink-2">
        <span aria-hidden className="size-7 flex-none animate-pulse rounded-md bg-fill-2" />
        {t(`palette.loading.${paletteSource(section)}`)}
      </p>
    </section>
  );
}

function PartialNote({ text }: { text: string | undefined }) {
  return text ? (
    <p role="status" className="px-5 pt-1 text-caption text-ink-2 min-[900px]:px-4">
      {text}
    </p>
  ) : null;
}

function SectionView({
  section,
  partial,
  active,
  optionId,
  fine,
  onHover,
  onChoose,
}: {
  section: PaletteViewSection;
  partial: string | undefined;
  active: string | null;
  optionId: (id: string) => string;
  fine: boolean;
  onHover: (id: string) => void;
  onChoose: (id: string) => void;
}) {
  const { t } = useTranslation();
  const headId = useId();
  const retry = retryId(section.section);
  return (
    <div role="group" aria-labelledby={headId} className="pb-2">
      <div id={headId} role="presentation" className={headClass}>
        {t(`palette.sections.${section.section}`)}
      </div>
      {section.items.map((item) => (
        <Row
          key={item.entry.id}
          item={item}
          id={optionId(item.entry.id)}
          active={item.entry.id === active}
          fine={fine}
          onHover={onHover}
          onChoose={onChoose}
        />
      ))}
      {section.state === "failed" ? (
        <div
          role="option"
          id={optionId(retry)}
          aria-selected={retry === active}
          onPointerMove={fine && retry !== active ? () => onHover(retry) : undefined}
          onClick={() => onChoose(retry)}
          className="mx-2 flex min-h-11 cursor-default items-center gap-3 rounded-lg px-2.5 text-footnote text-ink-2 aria-selected:bg-fill-2 pointer-coarse:min-h-13"
        >
          <span
            aria-hidden
            className="grid size-7 flex-none place-items-center rounded-md bg-fill-2 text-danger"
          >
            <RotateCw className="size-4" strokeWidth={2} />
          </span>
          {t(`palette.failed.${paletteSource(section.section)}`)}
        </div>
      ) : null}
      <PartialNote text={partial} />
    </div>
  );
}

function Row({
  item,
  id,
  active,
  fine,
  onHover,
  onChoose,
}: {
  item: Ranked<PaletteRow>;
  id: string;
  active: boolean;
  fine: boolean;
  onHover: (id: string) => void;
  onChoose: (id: string) => void;
}) {
  const { t } = useTranslation();
  const { entry } = item;
  return (
    <div
      role="option"
      id={id}
      aria-selected={active}
      data-palette-option={entry.id}
      onPointerMove={fine && !active ? () => onHover(entry.id) : undefined}
      onClick={() => onChoose(entry.id)}
      className="mx-2 flex min-h-11 cursor-default items-center gap-3 rounded-lg px-2.5 py-1.5 select-none aria-selected:bg-fill-2 active:bg-fill-2 pointer-coarse:min-h-13"
    >
      <LeadView entry={entry} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          {entry.iconMask ? (
            <AppIcon mask={entry.iconMask} className="size-4 self-center text-ink-2" />
          ) : null}
          <span className="min-w-0 flex-1 truncate text-subhead font-medium text-ink">
            {markedPieces(entry.title, item.marks).map((piece, index) =>
              piece.match ? (
                <mark key={index} className="bg-transparent font-semibold text-ink">
                  {piece.text}
                </mark>
              ) : (
                <span key={index}>{piece.text}</span>
              ),
            )}
            {entry.passage ? (
              <span className="font-normal text-ink-2">{` · ${entry.passage.chat}`}</span>
            ) : null}
          </span>
          <MachineLabel machine={entry.machine} inline />
          {entry.time ? (
            <span className="flex-none text-caption text-ink-2 tabular-nums">{entry.time}</span>
          ) : null}
        </span>
        {entry.passage ? (
          <span className="line-clamp-2 text-footnote text-ink-2">
            {entry.passage.from === "you" ? (
              <span className="font-medium">{`${t("palette.you")}: `}</span>
            ) : null}
            {entry.passage.parts.map((part, index) =>
              part.match ? (
                <mark key={index} className="bg-transparent font-semibold text-ink">
                  {part.text}
                </mark>
              ) : (
                <span key={index}>{part.text}</span>
              ),
            )}
          </span>
        ) : entry.subtitle ? (
          <span className="block truncate text-footnote text-ink-2">{entry.subtitle}</span>
        ) : null}
        <MachineStatus machine={entry.machine} />
      </span>
      {entry.current ? (
        <span className="flex flex-none items-center gap-1 text-caption text-ink-2">
          <Check aria-hidden className="size-4 text-accent" strokeWidth={2.5} />
          <span className="sr-only">{t("palette.inUse")}</span>
        </span>
      ) : fine && entry.keys ? (
        <span className="flex-none">
          <Keys combo={entry.keys} small />
        </span>
      ) : null}
    </div>
  );
}

function LeadView({ entry: { lead, target } }: { entry: PaletteRow }) {
  if (lead.kind === "face") {
    return (
      <BotFace
        botId={lead.botId}
        hue={lead.hue}
        size={28}
        state={lead.state}
        className="flex-none"
      />
    );
  }
  const Icon = paletteIcon(target);
  if (lead.hue === null) {
    return (
      <span
        aria-hidden
        className="grid size-7 flex-none place-items-center rounded-md bg-fill-2 text-ink-2"
      >
        <Icon className="size-4" strokeWidth={1.85} />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className="grid size-7 flex-none place-items-center rounded-md bg-accent-soft text-accent"
    >
      <Icon className="size-4" strokeWidth={1.85} />
    </span>
  );
}
