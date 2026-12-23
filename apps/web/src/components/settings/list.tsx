import { cn } from "@novogent/ui/lib/utils";
import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { createContext, useContext, useId, type ReactNode } from "react";

/**
 * How tall a group's rows stand: `md` for settings, `lg` for a section's pages (the Company's),
 * with a larger tile and the name in Roundo.
 */
type RowSize = "md" | "lg";
const Size = createContext<RowSize>("md");

/**
 * A titled group of rows on a card with separators, and an optional footnote under it; the title
 * and footnote start just inside the card's edge and `aside` sits at the title's end.
 */
export function ListGroup({
  title,
  aside,
  footer,
  size = "md",
  children,
}: {
  title?: ReactNode;
  aside?: ReactNode;
  footer?: ReactNode;
  size?: RowSize;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={title ? id : undefined} className="space-y-1.5">
      {title ? (
        <div className="flex items-baseline justify-between gap-3 px-1">
          <h2
            id={id}
            className={
              size === "lg" ? "font-heading text-title" : "text-footnote font-medium text-ink-2"
            }
          >
            {title}
          </h2>
          {aside ? <div className="shrink-0 text-footnote text-ink-2">{aside}</div> : null}
        </div>
      ) : null}
      <Size.Provider value={size}>
        <ul className="card overflow-hidden py-1">{children}</ul>
      </Size.Provider>
      {footer ? <p className="px-1 text-footnote text-pretty text-ink-2">{footer}</p> : null}
    </section>
  );
}

/**
 * A grey rounded square holding a row's icon, leading it: 32 px, or 44 px in a `lg` group. The row
 * then starts 12 px in, and its separator starts where its words do.
 */
export function Tile({ children }: { children: ReactNode }) {
  const size = useContext(Size);
  return (
    <span
      aria-hidden
      data-tile
      className={`grid shrink-0 place-items-center bg-fill-1 text-ink ${
        size === "lg" ? "size-11 rounded-xl [&_svg]:size-5" : "size-8 rounded-lg [&_svg]:size-4.5"
      }`}
    >
      {children}
    </span>
  );
}

interface RowContent {
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** A short value at the end of the row ("None yet", a count). */
  detail?: ReactNode;
  trailing?: ReactNode;
  /** The title and subtitle wrap instead of truncating, for words that must be read whole. */
  wrap?: boolean;
  /** A wide `trailing` control moves under the title where a language's words need the room. */
  folds?: boolean;
}

function Body({
  icon,
  title,
  subtitle,
  detail,
  trailing,
  chevron,
  wrap,
  folds,
}: RowContent & { chevron?: boolean }) {
  const size = useContext(Size);
  return (
    <>
      {icon}
      <span className={cn("min-w-0", folds ? "flex-auto" : "flex-1")}>
        <span
          className={`block ${size === "lg" ? "font-heading text-body font-medium compact:text-title" : "text-subhead compact:text-title compact:font-normal"} ${
            wrap ? "text-pretty break-words" : "truncate"
          }`}
        >
          {title}
        </span>
        {subtitle ? (
          <span className={`block text-footnote text-ink-2 ${wrap ? "text-pretty" : "truncate"}`}>
            {subtitle}
          </span>
        ) : null}
      </span>
      {detail ? (
        <span className="max-w-[45%] shrink-0 truncate text-footnote text-ink-2 tabular-nums compact:text-subhead">
          {detail}
        </span>
      ) : null}
      {folds ? <span className="ms-auto flex max-w-full">{trailing}</span> : trailing}
      {chevron ? (
        <ChevronRight
          className={cn("-me-1 shrink-0 text-ink-3", size === "lg" ? "size-4.5" : "size-4")}
          strokeWidth={2}
          aria-hidden
        />
      ) : null}
    </>
  );
}

// Drawn: a 48 px row, 12 px in before a tile (16 px without one) and 14 px from the end.
const ROW =
  "flex min-h-12 w-full items-center gap-3 ps-4 pe-3.5 py-2 text-start compact:min-h-11 has-[>[data-tile]]:ps-3";
const PRESSABLE = `${ROW} transition-colors select-none hover:bg-fill-2 focus-visible:-outline-offset-2 active:bg-fill-2`;

/** The row's box, taller with a 12 px start in a `lg` group so its larger tile sits square. */
function useRowClass(base: string) {
  return cn(base, useContext(Size) === "lg" && "min-h-16 ps-3 compact:min-h-16 compact:py-2.5");
}

/**
 * A row's list item, with the separator above it. Past a tile the separator starts where the
 * words do (12 + 32 + 12 px, or 12 + 44 + 12 in a `lg` group) and runs to the card's edge, or to
 * 14 px from it in a `lg` group, as drawn.
 */
function useItemClass() {
  return useContext(Size) === "lg"
    ? "not-first:separator-t has-[[data-tile]]:[--ng-separator-start:4.25rem] has-[[data-tile]]:[--ng-separator-end:0.875rem]"
    : "not-first:separator-t has-[[data-tile]]:[--ng-separator-start:3.5rem] has-[[data-tile]]:[--ng-separator-end:0rem]";
}

/** A row that opens another screen. */
export function LinkRow({
  to,
  params,
  search,
  id,
  ...content
}: RowContent & Pick<LinkProps, "to" | "params" | "search"> & { id?: string }) {
  const row = useRowClass(PRESSABLE);
  const item = useItemClass();
  return (
    <li className={item}>
      <Link id={id} to={to} params={params} search={search} className={row}>
        <Body {...content} chevron />
      </Link>
    </li>
  );
}

/** A row that acts in place, or opens a sheet. */
export function ButtonRow({
  onClick,
  disabled,
  chevron,
  id,
  ...content
}: RowContent & { onClick: () => void; disabled?: boolean; chevron?: boolean; id?: string }) {
  const row = useRowClass(PRESSABLE);
  const item = useItemClass();
  return (
    <li className={item}>
      <button
        id={id}
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={cn(row, "disabled:opacity-60 disabled:hover:bg-transparent")}
      >
        <Body {...content} chevron={chevron} />
      </button>
    </li>
  );
}

/** A row that only shows something; its trailing control (a switch, a button) is its own. */
export function Row({ id, ...content }: RowContent & { id?: string }) {
  const row = useRowClass(ROW);
  const item = useItemClass();
  return (
    <li id={id} className={cn(row, item, content.folds && "flex-wrap")}>
      <Body {...content} />
    </li>
  );
}

/** A row whose text is a sentence: it wraps instead of truncating. */
export function NoteRow({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <li className="px-4 py-3 not-first:separator-t">
      <p className="text-body">{title}</p>
      <div className="mt-0.5 text-footnote text-pretty text-ink-2">{children}</div>
    </li>
  );
}
