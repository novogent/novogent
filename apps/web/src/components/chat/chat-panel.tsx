import { PANEL_WIDTH } from "@novogent/api/schemas/appearance";
import type { AskFirstState, ChatInfo } from "@novogent/api/schemas/chat";
import type { ChatPin } from "@novogent/api/schemas/pins";
import type { Topic } from "@novogent/api/schemas/topics";
import type { TimelineEntry } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import {
  Activity,
  AlarmClock,
  ArchiveRestore,
  ChevronDown,
  Folder,
  Info,
  MessagesSquare,
  Pin,
  Plus,
  X,
} from "lucide-react";
import { createPortal } from "react-dom";
import {
  lazy,
  Suspense,
  useId,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type DOMAttributes,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";

import { useRosterWords } from "@/components/roster/words";
import { useWide } from "@/components/shell/browser";
import { EdgeResizer } from "@/components/shell/edge-resizer";
import { useShell } from "@/components/shell/shell-context";
import { ListSkeleton, LoadError } from "@/components/states";
import { StopMark, stopOf, TopicsIcon } from "@/components/topics/rail";
import { useTopicActions, useTopicName, useTopics } from "@/components/topics/use-topics";
import { useBackdropPress } from "@/lib/backdrop-press";
import { inOwnLayer, useModalWhileMounted } from "@/lib/use-modal";

import { BotFiles } from "./bot-files";
import { ChatInfoList } from "./chat-info";
import type { PanelItem } from "./panel-file";
import type { PanelRun } from "./panel-run";
import { PANEL_TABS, type PanelTab } from "./panel-state";
import { PinsList } from "./pins-list";
import type { PreviewChat } from "./preview-card";
import { RoutinesPanel } from "./routines-panel";
import { WorkPanel } from "./work-panel";

// The readers load only when a file opens beside the chat, so the chat keeps its bytes.
const PanelReader = lazy(() =>
  import("./panel-reader").then((module) => ({ default: module.PanelReader })),
);
const AppReader = lazy(() =>
  import("./app-reader").then((module) => ({ default: module.AppReader })),
);
const RunReader = lazy(() =>
  import("./run-reader").then((module) => ({ default: module.RunReader })),
);

const ICONS: Record<PanelTab, ComponentType<{ className?: string; strokeWidth?: number }>> = {
  info: Info,
  work: Activity,
  routines: AlarmClock,
  files: Folder,
  topics: TopicsIcon,
  pins: Pin,
};

interface PanelProps {
  tab: PanelTab;
  onTab: (tab: PanelTab) => void;
  onClose: () => void;
  botId: string;
  topic: string | null;
  name: string;
  busy: boolean;
  info: ChatInfo;
  askFirst: AskFirstState | null;
  onChangeModel?: (() => void) | undefined;
  onNewTopic: () => void;
  pins: ChatPin[];
  pinsFailed: boolean;
  onShowPin: (rowId: number) => void;
  onUnpin: (pin: ChatPin) => void;
  entries: TimelineEntry[];
  /** The file or app the panel shows over its tab, if one is open. */
  file: PanelItem | null;
  /** What opened the file, where focus goes back when it closes. */
  from: HTMLElement | null;
  onFile: (file: PanelItem | null) => void;
  /** The routine run the panel reads over its tab, if one is open. */
  run: PanelRun | null;
  onRun: (run: PanelRun | null) => void;
  /** The chat a run's pages and views draw in, as they do in the thread. */
  preview: PreviewChat;
  /** Grows when a turn ends. */
  version: number;
}

/**
 * The side panel beside a chat in the wide frame: the chat's info, what the Bot works on, its
 * routines and their runs, the Bot's own files, its topics and the pinned messages, one at a time. A file a chat names or a tab lists, or an app
 * a reply links, opens over the tab at the panel's own width and goes back to it, focus on what opened it. It is a
 * white panel of its own on the island's grey ground, beside the chat's, and floats over the chat
 * where the window has no room for both. Its start edge sets
 * its width, kept with the person; docked it leaves the thread at least 22.5rem. Dragged nearly
 * shut, the panel folds away and closes when the pointer lets go.
 */
export function ChatPanel(props: PanelProps) {
  const { t } = useTranslation();
  const { panelWidth, side } = useShell();
  const id = useId();
  const [closing, setClosing] = useState(false);
  const reader = useReader(props);
  const width = panelWidth.width ?? PANEL_WIDTH.usual;
  if (!side) return null;
  return createPortal(
    <aside
      id={id}
      data-chat-panel={props.tab}
      style={{ "--ng-panel-w": `${width}px` } as CSSProperties}
      aria-label={t("chat.panel.label")}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented && inOwnLayer(event)) {
          event.preventDefault();
          if (props.file || props.run) reader.close();
          else props.onClose();
        }
      }}
      className={cn(
        "scheme-panel relative z-30 my-2 me-2 flex w-(--ng-panel-w) min-w-0 flex-initial flex-col rounded-2xl bg-bg transition-[width] duration-200 ease-out [&:has(>[data-dragging])]:transition-none",
        "max-[1199px]:absolute max-[1199px]:inset-y-2 max-[1199px]:end-2 max-[1199px]:m-0 max-[1199px]:max-w-[calc(100%-3rem)] max-[1199px]:shadow-float",
        closing && "w-0 overflow-hidden",
      )}
    >
      <EdgeResizer
        column={id}
        edge="start"
        variable="--ng-panel-w"
        bounds={{ min: PANEL_WIDTH.min, max: PANEL_WIDTH.max, usual: PANEL_WIDTH.usual }}
        width={width}
        folded={closing}
        label={t("chat.panel.resize")}
        hint={t("chat.panel.resizeHint")}
        onResize={panelWidth.set}
        onFold={setClosing}
        onDragEnd={(folded) => {
          if (!folded) return;
          setClosing(false);
          props.onClose();
        }}
        className="inset-y-0"
      />
      <PanelTabs {...props} reader={reader} />
    </aside>,
    side,
  );
}

/**
 * The same panel where the wide frame's band is not: a drawer that rises from the bottom on a
 * phone, and a centred dialog from 900 px beside a second chat. It is a native modal `<dialog>`, so
 * the chat behind is inert; Escape closes an open file first and then the drawer, as a press on the
 * scrim does. On a phone its top drags down, and let go far or fast enough it closes. It exists only
 * while open, and focus goes back to what opened it.
 */
export function ChatDrawer(props: PanelProps) {
  const { t } = useTranslation();
  const backdrop = useBackdropPress<HTMLDialogElement>(props.onClose);
  const ref = useRef<HTMLDialogElement>(null);
  const reader = useReader(props);
  const wide = useWide();
  const drag = useDragDown(ref, props.onClose, !wide);

  useModalWhileMounted(ref);

  return (
    <dialog
      ref={ref}
      data-chat-panel={props.tab}
      data-chat-drawer
      aria-label={t("chat.panel.label")}
      onClose={props.onClose}
      // Escape on its way to closing the dialog closes an open file instead.
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented || !inOwnLayer(event)) return;
        if (props.file || props.run) {
          event.preventDefault();
          reader.close();
        }
      }}
      {...backdrop}
      className="m-0 mt-auto flex h-[min(85dvh,calc(100dvh-var(--ng-inset-top)-12px))] max-h-none w-full max-w-none flex-col overflow-hidden rounded-t-3xl border-0 bg-elevated p-0 pb-[env(safe-area-inset-bottom)] text-ink shadow-sheet outline-none backdrop:bg-scrim open:animate-drawer min-[900px]:m-auto min-[900px]:h-[min(720px,calc(100dvh-48px))] min-[900px]:max-w-140 min-[900px]:rounded-3xl min-[900px]:pb-0 min-[900px]:shadow-float min-[900px]:ring-1 min-[900px]:ring-line min-[900px]:open:animate-rise"
    >
      <div
        aria-hidden
        data-drawer-handle
        {...drag}
        className="flex h-5 flex-none items-end justify-center max-[899px]:touch-none min-[900px]:h-2"
      >
        <span className="h-1.25 w-9 rounded-full bg-fill-3 min-[900px]:hidden" />
      </div>
      <PanelTabs {...props} reader={reader} drag={drag} />
    </dialog>
  );
}

interface Reader {
  /** The tab's area, where focus lands when what opened a file is gone. */
  body: RefObject<HTMLDivElement | null>;
  /** Goes back from the open file to its tab, focus on what opened the file. */
  close: () => void;
}

function useReader({ from, onFile, onRun }: PanelProps): Reader {
  const body = useRef<HTMLDivElement>(null);
  return {
    body,
    close: () => {
      onFile(null);
      onRun(null);
      requestAnimationFrame(() => {
        // Behind the drawer the chat is inert, so a file opened from it gives focus to the tab.
        const drawer = body.current?.closest("dialog");
        const reachable =
          from?.isConnected && !from.closest("[hidden]") && (!drawer || drawer.contains(from));
        (reachable ? from : body.current)?.focus();
      });
    },
  };
}

type DragDown = Pick<
  DOMAttributes<HTMLElement>,
  "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel"
>;

/**
 * The drawer's top follows a finger or a pointer down, on a phone only. Let go past a third of its
 * height or still moving down fast, it slides away and closes; otherwise it slides back. A press
 * that never moved stays a press on what it landed on.
 */
function useDragDown(
  ref: RefObject<HTMLDialogElement | null>,
  onClose: () => void,
  enabled: boolean,
): DragDown {
  const drag = useRef<{ id: number; y: number; last: number; at: number; speed: number } | null>(
    null,
  );
  const moved = useRef(false);
  const end = (event: ReactPointerEvent<HTMLElement>, cancelled: boolean) => {
    const now = drag.current;
    const dialog = ref.current;
    drag.current = null;
    if (!now || now.id !== event.pointerId || !dialog || !moved.current) return;
    moved.current = false;
    const offset = Math.max(0, event.clientY - now.y);
    const away =
      !cancelled && (offset > dialog.offsetHeight / 3 || (now.speed > 0.5 && offset > 24));
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const easing = getComputedStyle(dialog).getPropertyValue("--ease-sheet").trim() || "ease-out";
    dialog.style.translate = "";
    if (away) {
      if (still) return onClose();
      dialog
        .animate([{ translate: `0 ${offset}px` }, { translate: "0 100%" }], {
          duration: 220,
          easing,
          fill: "forwards",
        })
        .finished.then(onClose, onClose);
    } else if (!still) {
      dialog.animate([{ translate: `0 ${offset}px` }, { translate: "0 0" }], {
        duration: 260,
        easing,
      });
    }
  };
  return {
    onPointerDown: (event) => {
      if (!enabled || !event.isPrimary || event.button !== 0) return;
      drag.current = {
        id: event.pointerId,
        y: event.clientY,
        last: event.clientY,
        at: event.timeStamp,
        speed: 0,
      };
    },
    onPointerMove: (event) => {
      const now = drag.current;
      const dialog = ref.current;
      if (!now || now.id !== event.pointerId || !dialog) return;
      const offset = Math.max(0, event.clientY - now.y);
      if (!moved.current) {
        if (offset < 8) return;
        // From here the drag owns the pointer, so letting go over a tab does not press it.
        moved.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      const elapsed = event.timeStamp - now.at;
      if (elapsed > 0) now.speed = (event.clientY - now.last) / elapsed;
      now.last = event.clientY;
      now.at = event.timeStamp;
      dialog.style.translate = `0 ${offset}px`;
    },
    onPointerUp: (event) => end(event, false),
    onPointerCancel: (event) => end(event, true),
  };
}

/** The tabs and what the open one shows, or a file read over it: the side panel's and the drawer's. */
function PanelTabs({
  tab,
  onTab,
  onClose,
  botId,
  topic,
  name,
  busy,
  info,
  askFirst,
  onChangeModel,
  onNewTopic,
  pins,
  pinsFailed,
  onShowPin,
  onUnpin,
  entries,
  file,
  onFile,
  run,
  onRun,
  preview,
  version,
  reader,
  drag,
}: PanelProps & { reader: Reader; drag?: DragDown }) {
  const { t } = useTranslation();
  const label: Record<PanelTab, string> = {
    info: t("chat.panel.info"),
    work: t("chat.panel.work"),
    routines: t("chat.panel.routines"),
    files: t("chat.panel.files"),
    topics: t("chat.panel.topics"),
    pins: t("chat.panel.pins"),
  };
  // The folder the Files tab shows, relative to the Bot's own; another Bot starts at its top.
  const [place, setPlace] = useState({ botId, folder: "" });
  const folder = place.botId === botId ? place.folder : "";
  const reading = file !== null || run !== null;
  return (
    <>
      <div
        {...drag}
        className={cn(
          "flex flex-none items-center gap-1",
          // Beside the chat it is as high as the chat's header, that row's padding around its 44 px
          // face, so the controls of both stand on one line.
          drag
            ? "h-12 px-2 max-[899px]:touch-none"
            : "island-top:title-bar h-[calc(1.75rem+44px)] ps-3 pe-2",
        )}
      >
        {/* Icons share the row evenly and the open one has its name beside it; a wide panel keeps
            them together at its start. */}
        <div
          role="tablist"
          aria-label={t("chat.panel.label")}
          className="me-auto flex max-w-120 min-w-0 flex-1 gap-0.5"
        >
          {PANEL_TABS.map((each) => {
            const Icon = ICONS[each];
            const open = tab === each;
            return (
              <button
                key={each}
                type="button"
                role="tab"
                data-panel-tab={each}
                aria-selected={open}
                aria-label={label[each]}
                title={label[each]}
                onClick={() => {
                  if (reading) {
                    onFile(null);
                    onRun(null);
                  }
                  onTab(each);
                }}
                className={cn(
                  "flex h-9 items-center justify-center gap-2 rounded-full text-footnote font-medium transition-colors duration-100 pointer-coarse:h-11",
                  open
                    ? "min-w-0 flex-initial bg-fill-2 px-4 text-ink"
                    : "min-w-7 flex-1 text-ink-2 hover:bg-fill-1 hover:text-ink",
                )}
              >
                <Icon aria-hidden className="size-4.5 flex-none" strokeWidth={1.85} />
                {open ? (
                  <span aria-hidden className="truncate">
                    {label[each]}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        <IconButton data-close-panel onClick={onClose} label={t("chat.panel.close")} size="sm">
          <X strokeWidth={2} aria-hidden />
        </IconButton>
      </div>
      <div
        ref={reader.body}
        role="tabpanel"
        tabIndex={-1}
        aria-label={label[tab]}
        className="min-h-0 flex-1 overflow-y-auto rounded-b-2xl pb-4 outline-none"
      >
        {run ? (
          <Suspense
            fallback={<p className="px-4 text-footnote text-ink-3">{t("common.loading")}</p>}
          >
            <RunReader
              run={run}
              preview={preview}
              backLabel={t("chat.panel.back", { tab: label[tab] })}
              onBack={reader.close}
            />
          </Suspense>
        ) : file?.kind === "app" ? (
          <Suspense
            fallback={<p className="px-4 text-footnote text-ink-3">{t("common.loading")}</p>}
          >
            <AppReader
              key={`${file.name}/${file.page}`}
              app={file}
              backLabel={t("chat.panel.back", { tab: label[tab] })}
              onBack={reader.close}
            />
          </Suspense>
        ) : file ? (
          <Suspense
            fallback={<p className="px-4 text-footnote text-ink-3">{t("common.loading")}</p>}
          >
            <PanelReader
              botId={botId}
              file={file}
              backLabel={t("chat.panel.back", { tab: label[tab] })}
              onBack={reader.close}
            />
          </Suspense>
        ) : null}
        {/* The tab stays under an open file, so its place and the row that opened it remain. */}
        <div hidden={reading}>
          {tab === "info" ? (
            <ChatInfoList
              botId={botId}
              topic={topic}
              busy={busy}
              name={name}
              info={info}
              askFirst={askFirst}
              onChangeModel={onChangeModel}
              className="px-3 pt-1"
            />
          ) : tab === "work" ? (
            <WorkPanel
              botId={botId}
              name={name}
              entries={entries}
              hidden={reading}
              onFile={onFile}
            />
          ) : tab === "routines" ? (
            <RoutinesPanel botId={botId} name={name} onRun={onRun} />
          ) : tab === "files" ? (
            <BotFiles
              botId={botId}
              name={name}
              folder={folder}
              onFolder={(next) => setPlace({ botId, folder: next })}
              onFile={onFile}
              version={version}
            />
          ) : tab === "topics" ? (
            <TopicsList botId={botId} topic={topic} onNewTopic={onNewTopic} />
          ) : (
            <PinsList
              name={name}
              pins={pins}
              failed={pinsFailed}
              onShow={onShowPin}
              onUnpin={onUnpin}
              className="px-4"
            />
          )}
        </div>
      </div>
    </>
  );
}

const row =
  "flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-subhead text-ink-2 transition-colors duration-100 hover:bg-fill-1 hover:text-ink aria-[current=page]:bg-fill-2 aria-[current=page]:font-medium aria-[current=page]:text-ink";

/** The Bot Chat and every topic, a new one, and the archived ones to bring back. */
function TopicsList({
  botId,
  topic,
  onNewTopic,
}: {
  botId: string;
  topic: string | null;
  onNewTopic: () => void;
}) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const name = useTopicName();
  const topics = useTopics(botId);
  const [showArchived, setShowArchived] = useState(false);
  const archived = useTopics(botId, { archived: true, enabled: showArchived });
  const now = Date.now();
  return (
    <div className="flex flex-col gap-px px-2 pt-1">
      <button
        type="button"
        onClick={onNewTopic}
        className={cn(row, "font-medium text-accent hover:text-accent")}
      >
        <Plus className="size-4 flex-none" strokeWidth={2} aria-hidden />
        {t("topics.new")}
      </button>
      <Link
        to="/bots/$botId"
        params={{ botId }}
        search={{}}
        aria-current={topic === null ? "page" : undefined}
        className={row}
      >
        <MessagesSquare className="size-4 flex-none" strokeWidth={1.85} aria-hidden />
        <span className="min-w-0 flex-1 truncate">{t("topics.main")}</span>
      </Link>
      {topics.isError ? (
        <LoadError message={t("topics.loadFailed")} onRetry={() => void topics.refetch()} />
      ) : null}
      {(topics.data ?? []).map((each) => (
        <Link
          key={each.id}
          to="/bots/$botId"
          params={{ botId }}
          search={{ topic: each.id }}
          data-panel-topic={each.id}
          aria-current={each.id === topic ? "page" : undefined}
          className={row}
        >
          <span className="grid size-4 flex-none place-items-center">
            <StopMark kind={stopOf(each, each.id === topic)} />
          </span>
          <span className="min-w-0 flex-1 truncate">{name(each)}</span>
          {each.running || each.at ? (
            <span className="flex-none text-caption font-normal text-ink-2 tabular-nums">
              {each.running ? t("topics.working") : words.time(each.at ?? now, now)}
            </span>
          ) : null}
        </Link>
      ))}
      <Button
        variant="quiet"
        size="sm"
        aria-expanded={showArchived}
        onClick={() => setShowArchived(!showArchived)}
        className="mt-3 gap-1.5 self-start px-2.5"
      >
        {t("topics.archived")}
        <ChevronDown
          className={cn("transition-transform duration-150", showArchived && "rotate-180")}
          strokeWidth={2}
          aria-hidden
        />
      </Button>
      {showArchived ? (
        archived.data === undefined ? (
          <ListSkeleton rows={2} />
        ) : archived.data.length === 0 ? (
          <p className="px-2.5 py-2 text-footnote text-ink-2">{t("topics.noArchived")}</p>
        ) : (
          archived.data.map((each) => <ArchivedRow key={each.id} botId={botId} topic={each} />)
        )
      ) : null}
    </div>
  );
}

function ArchivedRow({ botId, topic }: { botId: string; topic: Topic }) {
  const { t } = useTranslation();
  const name = useTopicName();
  const actions = useTopicActions(botId);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex min-h-10 items-center gap-2.5 px-2.5 text-subhead text-ink-2">
      <span className="min-w-0 flex-1 truncate">{name(topic)}</span>
      <IconButton
        disabled={busy}
        data-restore-topic={topic.id}
        label={t("topics.restore", { name: name(topic) })}
        size="sm"
        onClick={() => {
          setBusy(true);
          void actions.archive(topic, false).finally(() => setBusy(false));
        }}
      >
        <ArchiveRestore strokeWidth={1.85} aria-hidden />
      </IconButton>
    </div>
  );
}
