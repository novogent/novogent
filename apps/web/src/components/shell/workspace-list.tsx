import { findIn, keyHint } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { FilterPills } from "@novogent/ui/components/filter-pills";
import { SearchField } from "@novogent/ui/components/search-field";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpDown, ArrowUpRight, Check, ChevronDown, ChevronUp, Plus } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";

import { CompanyLogoMark } from "@/components/company/appearance";
import { applePlatform } from "@/components/palette/state";
import {
  addCompany,
  manageWorkspaces,
  moveCompany,
  openCompanyWindow,
  switchCompany,
  type DesktopCompany,
} from "@/lib/desktop";
import { DragArea, useSortItem } from "@/lib/drag";
import { orpc } from "@/utils/orpc";

/** From this many workspaces the list scrolls under a search field and a filter. */
const SEARCH_FROM = 8;
/** The Window menu has a key for this many workspaces, the first ones in the list. */
const KEYS = 9;

type Show = "all" | "waiting";

const words =
  "pressable flex h-11 flex-none items-center rounded-xl px-3 text-subhead font-medium text-ink/84 hover:bg-fill-2 hover:text-ink compact:text-body";

/**
 * The workspaces of the desktop app, on the frame's black at the head of the account panel, in the
 * order the Window menu gives them their keys. Dragging a row, or its arrows while the order is
 * being changed, moves it. The lime marks only the workspaces where Bots wait for the person. One
 * workspace needs no list of itself.
 */
export function WorkspaceList({
  companies,
  close,
}: {
  companies: DesktopCompany[];
  close: () => void;
}) {
  const { t } = useTranslation();
  const access = useQuery({
    ...orpc.access.status.queryOptions(),
    enabled: !!manageWorkspaces,
    meta: { ownErrorState: true },
  });
  // The person's move shows at once; the app's own list, which follows, replaces it.
  const [told, setTold] = useState(companies);
  const [list, setList] = useState(companies);
  if (told !== companies) {
    setTold(companies);
    setList(companies);
  }
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [arranging, setArranging] = useState(false);
  const [notice, setNotice] = useState("");
  const scroller = useRef<HTMLUListElement>(null);

  // Opens at the current workspace, wherever it stands in a long list, and stays there when the
  // panel, placed after it is drawn, leaves the list less height.
  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const center = () => {
      const row = box.querySelector<HTMLElement>("[data-current]");
      if (row) box.scrollTop = row.offsetTop - (box.clientHeight - row.offsetHeight) / 2;
    };
    center();
    const watch = new ResizeObserver(center);
    watch.observe(box);
    return () => watch.disconnect();
  }, []);

  const add = addCompany;
  const manage = manageWorkspaces;
  if (!switchCompany || !add || !list.some((company) => company.current)) return null;

  const several = list.length > 1;
  const long = list.length >= SEARCH_FROM;
  const wanted = query.trim();
  const waiting = list.filter((company) => company.waiting > 0).length;
  const narrowed = long && (wanted !== "" || show === "waiting");
  const rows = list
    .map((company, index) => ({ company, index }))
    .filter(
      ({ company }) =>
        !narrowed ||
        ((show === "all" || company.waiting > 0) &&
          (wanted === "" || findIn(company.label, wanted).length > 0)),
    );

  const go = (company: DesktopCompany) => {
    close();
    if (!company.current) switchCompany?.(company.id);
  };
  const move = (from: number, to: number) => {
    const company = list[from];
    if (!moveCompany || !company || from === to || to < 0 || to >= list.length) return;
    const next = [...list];
    next.splice(from, 1);
    next.splice(to, 0, company);
    setList(next);
    setNotice(t("shell.companies.moved", { name: company.label, position: to + 1 }));
    moveCompany(company.id, to);
  };

  return (
    <section
      aria-label={t("shell.companies.title")}
      // A short window takes the room from the list, never from the add row or the account below.
      className={cn(
        "flex flex-col pb-1.5",
        long ? "min-h-74" : list.length > 4 ? "min-h-51" : "flex-none",
      )}
      // The first Escape clears the search; the panel closes on the next one.
      onKeyDown={(event) => {
        if (event.key === "Escape" && query) event.stopPropagation();
      }}
    >
      <p role="status" className="sr-only">
        {notice}
      </p>
      {long ? (
        <div className="flex flex-none flex-col gap-1.5 pb-1.5">
          <SearchField
            label={t("shell.companies.search")}
            value={query}
            onChange={setQuery}
            onSubmit={() => {
              const first = rows[0];
              if (first && wanted) go(first.company);
            }}
            autoFocus
          />
          {waiting > 0 || show === "waiting" ? (
            <FilterPills<Show>
              label={t("shell.companies.filter")}
              value={show}
              onChange={setShow}
              surface="card"
              options={[
                { value: "all", label: t("shell.companies.all") },
                { value: "waiting", label: t("shell.companies.waitingOnly"), count: waiting },
              ]}
            />
          ) : null}
        </div>
      ) : null}
      {several ? (
        <DragArea
          onDrop={({ sorted }) => {
            if (sorted) move(sorted.from, sorted.to);
          }}
        >
          <ul
            ref={scroller}
            className={cn(
              // The margin leaves room for the ring of a row, which runs from edge to edge.
              "relative -m-1 min-h-0 overflow-y-auto overscroll-contain p-1",
              // Six rows and a half, so the cut row shows that the list goes on.
              long && "max-h-91 compact:max-h-84.5",
            )}
          >
            {rows.map(({ company, index }) => (
              <WorkspaceRow
                key={company.id}
                company={company}
                index={index}
                last={index === list.length - 1}
                fixed={narrowed || !moveCompany}
                arranging={arranging && !narrowed}
                go={() => go(company)}
                move={(to) => move(index, to)}
                close={close}
              />
            ))}
          </ul>
          {rows.length === 0 ? (
            <p className="px-3 py-4 text-subhead text-ink-2 compact:text-body">
              {wanted
                ? t("shell.companies.noMatch", { query: wanted })
                : t("shell.companies.clear")}
            </p>
          ) : null}
        </DragArea>
      ) : null}
      <div className="flex flex-none items-center gap-0.5">
        <button
          type="button"
          data-action="add-company"
          className={cn(words, "min-w-0 flex-1 gap-2.5 ps-2")}
          onClick={() => {
            close();
            add();
          }}
        >
          <span
            aria-hidden
            className="grid size-9 flex-none place-items-center rounded-lg border-[1.5px] border-dashed border-ink/36"
          >
            <Plus className="size-4" />
          </span>
          <span className="truncate">{t("shell.companies.add")}</span>
        </button>
        {several && moveCompany ? (
          <IconButton
            data-action="arrange-workspaces"
            label={t("shell.companies.arrange")}
            aria-pressed={arranging}
            className={cn(arranging && "bg-fill-3 text-ink")}
            onClick={() => {
              setArranging(!arranging);
              setQuery("");
              setShow("all");
            }}
          >
            <ArrowUpDown aria-hidden />
          </IconButton>
        ) : null}
        {manage && access.data?.superadmin ? (
          <button
            type="button"
            data-action="manage-workspaces"
            title={t("settings.workspaces.title")}
            className={words}
            onClick={() => {
              close();
              manage();
            }}
          >
            {t("shell.companies.manage")}
          </button>
        ) : null}
      </div>
    </section>
  );
}

function WorkspaceRow({
  company,
  index,
  last,
  fixed,
  arranging,
  go,
  move,
  close,
}: {
  company: DesktopCompany;
  /** The place in the whole list, which a search or the filter does not change. */
  index: number;
  last: boolean;
  fixed: boolean;
  arranging: boolean;
  go: () => void;
  move: (to: number) => void;
  close: () => void;
}) {
  const { t } = useTranslation();
  const sort = useSortItem<HTMLLIElement>({
    id: company.id,
    index,
    type: "workspace",
    accept: ["workspace"],
    fixed,
  });
  const name = company.label;
  const waits = company.waiting > 0;
  const keyed = index < KEYS;
  return (
    <li
      ref={sort.ref}
      data-current={company.current || undefined}
      onClickCapture={sort.onClickCapture}
      className={cn(
        "flex items-center rounded-xl",
        company.current ? "bg-fill-2" : "hover:bg-fill-1",
        sort.isDragging && "bg-fill-3",
      )}
    >
      <button
        ref={sort.handleRef}
        type="button"
        data-company={name}
        aria-current={company.current || undefined}
        aria-keyshortcuts={keyed ? `${applePlatform ? "Meta" : "Control"}+${index + 1}` : undefined}
        onClick={go}
        className="pressable flex h-14 min-w-0 flex-1 items-center gap-2.5 rounded-xl ps-2 pe-2 text-start compact:h-13"
      >
        <span className="relative flex-none">
          <CompanyLogoMark
            look={company}
            className="size-9 rounded-lg text-subhead font-semibold"
          />
          {waits ? (
            <span
              aria-hidden
              className="absolute -end-0.75 -top-0.75 size-2.75 rounded-full bg-highlight ring-3 ring-frame"
            />
          ) : null}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-subhead font-medium compact:text-body">{name}</span>{" "}
          <span className={cn("truncate text-footnote", waits ? "text-highlight" : "text-ink-2")}>
            {waits
              ? t("shell.companies.waiting", { count: company.waiting })
              : t("shell.companies.clear")}
          </span>
        </span>
        {keyed && !arranging ? (
          <kbd aria-hidden className="flex-none font-sans text-footnote text-ink-2 tabular-nums">
            {keyHint(`mod+${index + 1}`, applePlatform)}
          </kbd>
        ) : null}
      </button>
      {arranging ? (
        <>
          <IconButton
            data-action="workspace-up"
            label={t("shell.companies.up", { name })}
            // Not `disabled`, which would drop the focus of a row that just reached the end.
            aria-disabled={index === 0 || undefined}
            onClick={() => move(index - 1)}
          >
            <ChevronUp aria-hidden />
          </IconButton>
          <IconButton
            data-action="workspace-down"
            label={t("shell.companies.down", { name })}
            aria-disabled={last || undefined}
            onClick={() => move(index + 1)}
          >
            <ChevronDown aria-hidden />
          </IconButton>
        </>
      ) : company.current ? (
        <span aria-hidden className="grid size-11 flex-none place-items-center compact:size-9">
          <Check className="size-4.5" strokeWidth={2.25} />
        </span>
      ) : (
        <IconButton
          label={t("shell.companies.newWindow", { name })}
          data-company-window={name}
          onClick={() => {
            close();
            openCompanyWindow?.(company.id);
          }}
        >
          <ArrowUpRight aria-hidden />
        </IconButton>
      )}
    </li>
  );
}
