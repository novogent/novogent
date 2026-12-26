import {
  filteredLines,
  groupRosterRow,
  PINNED_PLACE,
  rosterBlocks,
  type RosterBlock,
  type RosterFilter,
  type RosterLine,
  type RosterRow,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { cn } from "@novogent/ui/lib/utils";
import { Link, useParams } from "@tanstack/react-router";
import {
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";

import { useShell } from "@/components/shell/shell-context";

import { BotFace } from "@/components/bot-face";
import { FaceStack } from "@/components/group/faces";
import { useOpenTopic } from "@/components/topics/use-topics";

import { RosterDrag, useBlockSort, useBotDrag } from "./drag";
import { GroupRowView } from "./group-row";
import { RosterMachines } from "./machines";
import { ROW_ART, RosterRowView, UnreadMark, type Density } from "./row";
import { RowTopics } from "./row-topics";
import { EmptySection, SectionHead, SectionNameField } from "./section";
import { useRowTopics } from "./use-row-topics";

/**
 * The roster's rows and sections in one white card, as the phone's home or the sidebar shows them,
 * in the person's order: a pointer drags a header to move its block and a Bot onto another block to
 * file it. Working and Waiting keep only the chats at work or waiting for the person, flat and
 * without sections, and a folded list shows each chat as its face alone.
 */
export function RosterList({ density, faces = false }: { density: Density; faces?: boolean }) {
  const { roster, layout, groups, selectedId, naming, keyboardMove, listFilter } = useShell();
  const selectedGroup = useParams({ strict: false }).groupId ?? null;
  const input = useMemo(
    () => ({
      rows: roster.rows,
      groups: [...groups.groups, ...groups.closed].map((group) =>
        groupRosterRow(group, groups.unread.has(group.id), groups.named.has(group.id)),
      ),
      sections: layout.sections,
      looseAt: layout.looseAt,
      folded: layout.folded,
      pinned: layout.pinned,
      selectedId,
      selectedGroup,
    }),
    [
      roster.rows,
      groups.groups,
      groups.closed,
      groups.unread,
      groups.named,
      layout,
      selectedId,
      selectedGroup,
    ],
  );
  const blocks = useMemo(() => rosterBlocks(input), [input]);
  const kept = useMemo(
    () => (listFilter === "all" ? null : filteredLines(input, listFilter)),
    [input, listFilter],
  );
  const [dragging, setDragging] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const compact = density === "compact";
  const box = useSelectionBox(list, compact ? selectedId : null, kept ?? blocks);
  if (faces) return <FacesList blocks={blocks} selectedGroup={selectedGroup} />;
  if (kept?.length === 0) return <NothingKept filter={listFilter} />;

  return (
    // Isolated, so the card's own white paints under the selected row's highlight.
    <ul
      ref={list}
      className={cn("card relative isolate mx-4", compact ? "space-y-0.5 p-1.5" : "p-1")}
    >
      {compact && box ? (
        // One highlight for the selected row that glides from row to row in the sidebar.
        <li
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-x-1.5 top-0 -z-10 rounded-2xl bg-fill-1",
            box.glide &&
              !keyboardMove &&
              "transition-[translate,height,background-color] duration-[280ms] ease-sheet",
            // A dragged row or block leaves its place; the highlight comes back where it lands.
            dragging && "opacity-0",
          )}
          style={
            {
              translate: `0 ${box.top}px`,
              height: box.height,
            } as CSSProperties
          }
        />
      ) : null}
      <RosterDrag blocks={blocks} onActive={setDragging}>
        {kept ? (
          <Lines lines={kept} sectionId={null} density={density} movable={false} />
        ) : (
          blocks.map((block, index) => (
            <Block
              key={block.id}
              block={block}
              index={index}
              // The pinned chats have no place in the order, so they move nowhere.
              up={block.place === null ? null : (blocks[index - 1]?.place ?? null)}
              down={block.place === null ? null : (blocks[index + 1]?.place ?? null)}
              density={density}
            />
          ))
        )}
      </RosterDrag>
      {naming?.mode === "new" ? (
        <li>
          <SectionNameField density={density} first={blocks.length === 0} />
        </li>
      ) : null}
    </ul>
  );
}

/** A section, or the Bots on no section: its header when it has one, then its lines. */
function Block({
  block,
  index,
  up,
  down,
  density,
}: {
  block: RosterBlock;
  index: number;
  /** The places of the blocks shown before and after it, for its menu's moves. */
  up: number | null;
  down: number | null;
  density: Density;
}) {
  const sort = useBlockSort(block, index);
  return (
    <li
      ref={sort.ref}
      data-block={block.id}
      className={cn(
        "rounded-2xl transition-[background-color,box-shadow] duration-150",
        sort.isDragging && "bg-elevated shadow-float",
        sort.takesBot && "bg-accent-soft ring-2 ring-focus-ring ring-inset",
      )}
    >
      {block.header ? (
        <SectionHead
          block={block}
          up={up}
          down={down}
          density={density}
          first={index === 0}
          handleRef={sort.handleRef}
          onClickCapture={sort.onClickCapture}
        />
      ) : null}
      {block.lines.length > 0 ? (
        <ul className={cn(density === "compact" && "space-y-0.5")}>
          <Lines
            lines={block.lines}
            sectionId={block.section?.id ?? null}
            density={density}
            movable
          />
        </ul>
      ) : null}
    </li>
  );
}

/** Bot and group rows, and the hint inside an empty section. */
function Lines({
  lines,
  sectionId,
  density,
  movable,
}: {
  lines: RosterLine[];
  /** The section they are shown in, null for the Bots on no section. */
  sectionId: string | null;
  density: Density;
  /** Bot rows can be dragged onto another block. */
  movable: boolean;
}) {
  const { roster } = useShell();
  const selectedGroup = useParams({ strict: false }).groupId ?? null;
  return lines.map((line, at) => {
    const last = !isRow(lines[at + 1]);
    if (line.kind === "row")
      return (
        <BotLine
          key={line.row.id}
          row={line.row}
          sectionId={sectionId}
          density={density}
          last={last}
          movable={movable}
        />
      );
    if (line.kind === "group")
      return (
        <li key={`group:${line.row.id}`}>
          <GroupRowView
            row={line.row}
            density={density}
            selected={line.row.id === selectedGroup}
            last={last}
            now={roster.now}
          />
        </li>
      );
    return (
      <li key={`empty:${line.sectionId}`}>
        <EmptySection density={density} />
      </li>
    );
  });
}

function BotLine({
  row,
  sectionId,
  density,
  last,
  movable,
}: {
  row: RosterRow;
  sectionId: string | null;
  density: Density;
  last: boolean;
  movable: boolean;
}) {
  const { roster, layout, selectedId } = useShell();
  const pinned = layout.pinned.includes(row.id);
  const drag = useBotDrag(row, pinned ? PINNED_PLACE : sectionId, movable);
  const listId = useId();
  const openTopic = useOpenTopic();
  const here = density === "compact" && row.id === selectedId;
  const topics = useRowTopics(row, here);
  const listsOpenTopic = topics.open && topics.list.some((topic) => topic.id === openTopic);
  return (
    <li
      ref={drag.ref}
      data-roster-item={row.id}
      onClickCapture={drag.onClickCapture}
      // The rail runs down from the face's centre, and the topics start where the Bot's words do.
      style={
        {
          "--rail": `calc(0.75rem + ${ROW_ART[density] / 2}px)`,
          "--words": `calc(1.5rem + ${ROW_ART[density]}px)`,
        } as CSSProperties
      }
      className={cn(
        // The open chat's Bot has its ground from the list's gliding highlight.
        topics.open && !here && "rounded-2xl bg-fill-1",
        drag.isDragging && "rounded-2xl bg-elevated shadow-float",
      )}
    >
      <RosterRowView
        ref={topics.ref}
        row={row}
        density={density}
        selected={here && !listsOpenTopic}
        last={last || topics.open}
        now={roster.now}
        topics={
          topics.list.length > 0
            ? {
                count: topics.list.length,
                running: topics.list.filter((topic) => topic.running).length,
                open: topics.open,
                listId,
                onToggle: topics.toggle,
              }
            : null
        }
      />
      {topics.open ? (
        <RowTopics id={listId} botId={row.id} botName={row.bot.name} topics={topics.list} />
      ) : null}
    </li>
  );
}

/** Working or Waiting with nothing in it. */
function NothingKept({ filter }: { filter: RosterFilter }) {
  const { t } = useTranslation();
  return (
    <p className="px-4 py-8 text-center text-footnote text-ink-2">
      {t(filter === "waiting" ? "roster.filter.noneWaiting" : "roster.filter.noneWorking")}
    </p>
  );
}

/** The folded list: each Bot and group as its face, with its name on hover. */
function FacesList({
  blocks,
  selectedGroup,
}: {
  blocks: RosterBlock[];
  selectedGroup: string | null;
}) {
  const { t } = useTranslation();
  const { roster, selectedId } = useShell();
  const machines = useContext(RosterMachines);
  const title = (row: RosterRow) => {
    const machine = machines.get(row.id);
    return machine ? [machine.botName, machine.status].filter(Boolean).join(" · ") : row.bot.name;
  };
  const items = blocks.flatMap((block) => block.lines);
  const tile =
    "pressable relative grid size-12 place-items-center rounded-xl focus-visible:z-1 hover:bg-fill-2 aria-[current=page]:bg-accent-soft";
  return (
    <ul className="flex flex-col items-center gap-1">
      {items.map((item) =>
        item.kind === "row" ? (
          <li key={item.row.id}>
            <Link
              to="/bots/$botId"
              params={{ botId: item.row.id }}
              aria-current={item.row.id === selectedId ? "page" : undefined}
              aria-label={title(item.row)}
              title={title(item.row)}
              className={tile}
            >
              <BotFace
                botId={item.row.id}
                hue={hueForBot(item.row.bot)}
                size={40}
                state={item.row.face}
              />
              {item.row.unread ? <UnreadMark className="end-0.5 bottom-0.5 ring-bg" /> : null}
            </Link>
          </li>
        ) : item.kind === "group" && !item.row.group.closed ? (
          // A closed group has no chat to open; the full list offers to delete it.
          <li key={`group:${item.row.id}`}>
            <Link
              to="/groups/$groupId"
              params={{ groupId: item.row.id }}
              aria-current={item.row.id === selectedGroup ? "page" : undefined}
              aria-label={
                item.row.named
                  ? `${item.row.group.name}, ${t("groups.roster.named")}`
                  : item.row.group.name
              }
              title={item.row.group.name}
              className={tile}
            >
              <FaceStack
                size={40}
                faces={item.row.group.members.map((member) => ({
                  id: member.botId,
                  hue: hueForBot(
                    roster.rows.find((each) => each.id === member.botId)?.bot ?? {
                      id: member.botId,
                    },
                  ),
                  state: item.row.face === "idle" ? "idle" : item.row.face,
                }))}
              />
              {item.row.unread ? <UnreadMark className="end-0.5 bottom-0.5 ring-bg" /> : null}
            </Link>
          </li>
        ) : null,
      )}
    </ul>
  );
}

/** A Bot or group row, which draws a hairline under itself when another row follows. */
const isRow = (item: RosterLine | undefined) => item?.kind === "row" || item?.kind === "group";

/**
 * Where the selected row sits in the list. The first placement appears in place; later moves glide.
 * `shown` is what the list draws, so a new filter or order measures the row again.
 */
function useSelectionBox(
  list: RefObject<HTMLUListElement | null>,
  selectedId: string | null,
  shown: readonly unknown[],
): { top: number; height: number; glide: boolean } | null {
  const [box, setBox] = useState<{ top: number; height: number; glide: boolean } | null>(null);
  useLayoutEffect(() => {
    const element = selectedId
      ? list.current?.querySelector<HTMLElement>(`[data-roster-item="${CSS.escape(selectedId)}"]`)
      : null;
    const measure = () => {
      if (!element) return setBox(null);
      setBox((before) => {
        const next = {
          top: element.offsetTop,
          height: element.offsetHeight,
          glide: before !== null,
        };
        return before && before.top === next.top && before.height === next.height ? before : next;
      });
    };
    measure();
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [list, selectedId, shown]);
  return box;
}
