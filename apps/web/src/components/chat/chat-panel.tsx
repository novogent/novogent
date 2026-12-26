import { PANEL_WIDTH } from "@novogent/api/schemas/appearance";
import type { AskFirstState, ChatInfo } from "@novogent/api/schemas/chat";
import type { ChatPin } from "@novogent/api/schemas/pins";
import type { OlderMessages, TimelineEntry } from "@novogent/core";
import { useAccessStatus } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { Activity, AlarmClock, Folder, Info, Link2, MessageSquareText, Pin, X } from "lucide-react";
import {
  lazy,
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type DOMAttributes,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";

import { useBotRights } from "@/components/bot-page/rights";
import { useWide } from "@/components/shell/browser";
import { EdgeResizer } from "@/components/shell/edge-resizer";
import { useShell } from "@/components/shell/shell-context";
import { TopicsIcon } from "@/components/topics/rail";
import { TopicsList } from "@/components/topics/topics-list";
import { useBackdropPress } from "@/lib/backdrop-press";
import { inOwnLayer, useModalWhileMounted } from "@/lib/use-modal";

import { BotFiles } from "./bot-files";
import { ChatInfoList } from "./chat-info";
import { useChatPlace } from "./pane";
import type { PanelItem } from "./panel-file";
import type { PanelRun } from "./panel-run";
import { PANEL_TABS, type PanelTab } from "./panel-state";
import { PinsList } from "./pins-list";
import type { PreviewChat } from "./preview-card";
import { RoutinesPanel } from "./routines-panel";
import type { ShowMessage } from "./use-show-row";
import { WorkPanel } from "./work-panel";

// The readers load only when a file opens beside the chat, so the chat keeps its bytes.
const PanelReader = lazy(() =>
  import("./panel-reader").then((module) => ({ default: module.PanelReader })),
);
const AppReader = lazy(() =>
  import("./app-reader").then((module) => ({ default: module.AppReader })),
);
const AskedList = lazy(() =>
  import("./asked-list").then((module) => ({ default: module.AskedList })),
);
const FindsList = lazy(() =>
  import("./finds-list").then((module) => ({ default: module.FindsList })),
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
  asked: MessageSquareText,
  finds: Link2,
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
  /** Goes to a message of the chat: a pin's, or one a list of the panel names. */
  onShow: ShowMessage;
  /** Several people write in this chat. */
  shared: boolean;
  onUnpin: (pin: ChatPin) => void;
  entries: TimelineEntry[];
  /** Reads every message before the loaded ones; null once the chat is read to its start. */
  older: OlderMessages | null;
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
 * routines and their runs, the Bot's own files, its topics, the pinned messages, the person's own
 * messages and the chat's files and links, one at a time. A file a chat names or a tab lists, or an app
 * a reply links, opens over the tab at the panel's own width and goes back to it, focus on what opened it. It is a
 * white panel of its own on the island's grey ground, beside the chat's, and floats over the chat
 * where the window has no room for both. Its start edge sets
 * its width, kept with the person; docked it leaves the thread at least 25rem. Dragged nearly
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
        "scheme-panel relative z-30 my-2 me-2 flex island-top:mt-1 w-(--ng-panel-w) min-w-0 flex-initial flex-col rounded-2xl bg-bg transition-[width] duration-200 ease-out [&:has(>[data-dragging])]:transition-none",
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
  tab: asked,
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
  onShow,
  shared,
  onUnpin,
  entries,
  older,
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
  const { may } = useBotRights(botId);
  const company = useAccessStatus();
  // A tab the person's rights leave shut is not offered; one kept open from another Bot is Info.
  const shownTabs = PANEL_TABS.filter(
    (each) => (each !== "files" || company.may("files")) && (each !== "routines" || may("assign")),
  );
  const tab = shownTabs.includes(asked) ? asked : "info";
  const tabRow = useRef<HTMLDivElement>(null);
  // The open tab comes to the middle of a row too narrow for all, which shows the ones beside it.
  useEffect(() => {
    // A frame later, because the drawer opens after its children's effects and has no size before.
    const frame = requestAnimationFrame(() => {
      const row = tabRow.current;
      const open = row?.querySelector('[aria-selected="true"]')?.getBoundingClientRect();
      if (!row || !open) return;
      const { left, width } = row.getBoundingClientRect();
      row.scrollBy({ left: open.left + open.width / 2 - left - width / 2 });
    });
    return () => cancelAnimationFrame(frame);
  }, [tab]);
  const navigate = useNavigate();
  const chatPlace = useChatPlace();
  const label: Record<PanelTab, string> = {
    info: t("chat.panel.info"),
    work: t("chat.panel.work"),
    routines: t("chat.panel.routines"),
    files: t("chat.panel.files"),
    topics: t("chat.panel.topics"),
    pins: t("chat.panel.pins"),
    asked: t("chat.panel.asked"),
    finds: t("chat.panel.finds"),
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
          "@container flex flex-none items-center gap-1",
          // Beside the chat it is as high as the chat's header, so the controls of both stand on
          // one line.
          drag
            ? "h-12 px-2 max-[899px]:touch-none"
            : "island-top:title-bar h-(--ng-bar-h) ps-3 pe-2",
        )}
      >
        {/* Icons share the row evenly and the open one has its name beside it where there is room; a
            wide panel keeps them together at its start. Where they do not all fit, the row scrolls
            sideways, so each tab keeps its size and none lies under the close button. */}
        <div
          ref={tabRow}
          role="tablist"
          aria-label={t("chat.panel.label")}
          className={cn(
            "scroll-fade-x me-auto flex max-w-120 min-w-0 flex-1 gap-0.5 overflow-x-auto [scrollbar-width:none]",
            drag ? "touch-pan-x pointer-coarse:*:min-w-11" : "justify-between",
          )}
        >
          {shownTabs.map((each) => {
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
                  "flex h-9 items-center justify-center gap-2 rounded-full text-footnote font-medium transition-colors duration-100 focus-visible:-outline-offset-2 pointer-coarse:h-11 island-top:h-(--ng-bar-control)",
                  open
                    ? "min-w-7 flex-initial bg-fill-2 px-4 text-ink"
                    : cn(
                        "min-w-7 text-ink-2 hover:bg-fill-1 hover:text-ink",
                        // Beside the chat the gaps between them move the desktop app's window.
                        drag ? "flex-1" : "flex-[0_1_2.5rem]",
                      ),
                )}
              >
                <Icon aria-hidden className="size-4.5 flex-none" strokeWidth={1.85} />
                {open ? (
                  <span aria-hidden className="truncate @max-sm:hidden">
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
              turns={version}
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
              older={older}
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
            <TopicsList
              botId={botId}
              topic={topic}
              onNewTopic={onNewTopic}
              onGo={(id) => void navigate(chatPlace({ botId, topic: id }))}
            />
          ) : tab === "asked" || tab === "finds" ? (
            <Suspense
              fallback={<p className="px-4 text-footnote text-ink-3">{t("common.loading")}</p>}
            >
              {tab === "asked" ? (
                <AskedList
                  key={`${botId}/${topic}`}
                  botId={botId}
                  topic={topic}
                  shared={shared}
                  version={version}
                  onShow={onShow}
                />
              ) : (
                <FindsList
                  key={`${botId}/${topic}`}
                  botId={botId}
                  topic={topic}
                  name={name}
                  version={version}
                  onFile={onFile}
                  onShow={onShow}
                />
              )}
            </Suspense>
          ) : (
            <PinsList
              name={name}
              pins={pins}
              failed={pinsFailed}
              onShow={onShow}
              onUnpin={onUnpin}
              className="px-4"
            />
          )}
        </div>
      </div>
    </>
  );
}
