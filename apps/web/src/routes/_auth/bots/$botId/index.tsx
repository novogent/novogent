import { TOPIC_ID_PATTERN } from "@novogent/api/schemas/topic-id";
import { cn } from "@novogent/ui/lib/utils";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";

import { BesideChooser } from "@/components/chat/beside-chooser";
import { ChatScreen } from "@/components/chat/chat-screen";
import {
  COLUMNS_MAX,
  columnKey,
  distinctColumns,
  readBeside,
  replacedPlace,
  writeBeside,
  type ChatColumn,
} from "@/components/chat/columns";
import { ChatNotGiven } from "@/components/chat/states";
import { PaneProvider, paneSuffix } from "@/components/chat/pane";
import { SeekMessage } from "@/components/palette/seek";
import { useTwoPanes } from "@/components/shell/browser";
import { useShell } from "@/components/shell/shell-context";

export const Route = createFileRoute("/_auth/bots/$botId/")({
  // `?seek=` opens the chat on a passage a search found (`seekParam` in packages/core); `?text=`
  // (from a `novogent://bots/<id>?text=` link) puts text in the composer, never sending it;
  // `?with=` opens other chats beside this one on a wide screen (components/chat/columns.ts);
  // `?topic=` opens one of the Bot's topics in place of its Bot Chat; `?row=` opens the chat at a
  // stored row (a notification's reply), then leaves the address.
  validateSearch: (
    search: Record<string, unknown>,
  ): { seek?: string; text?: string; with?: string; topic?: string; row?: number } => ({
    row: rowOf(search.row),
    seek:
      typeof search.seek === "string" && search.seek.length > 0 && search.seek.length <= 1000
        ? search.seek
        : undefined,
    text:
      typeof search.text === "string" && search.text.trim() && search.text.length <= TEXT_MAX
        ? search.text
        : undefined,
    with: writeBeside(readBeside(search.with)),
    topic:
      typeof search.topic === "string" && TOPIC_ID_PATTERN.test(search.topic)
        ? search.topic
        : undefined,
  }),
  component: BotChatRoute,
});

const TEXT_MAX = 8000;

/** A stored row's id from the address, which reads `?row=12` as a number. */
function rowOf(value: unknown): number | undefined {
  const row = typeof value === "string" && /^\d{1,15}$/.test(value) ? Number(value) : value;
  return typeof row === "number" && Number.isSafeInteger(row) && row >= 0 ? row : undefined;
}

/**
 * A Bot's chat (its Bot Chat or a topic), and on a wide screen up to four more beside it: other
 * Bots' chats, or other chats of the same Bot. Each is keyed by its Bot and topic, so another chat
 * starts fresh and one that only moves to another column goes on.
 */
function BotChatRoute() {
  const { botId } = Route.useParams();
  const { seek, text, with: beside, topic = null, row } = Route.useSearch();
  const navigate = Route.useNavigate();
  // The row is opened once; a reload or Back starts at the chat's end again.
  const opened = useCallback(
    () => void navigate({ search: (search) => ({ ...search, row: undefined }), replace: true }),
    [navigate],
  );
  const { rows } = useShell().roster;
  const wide = useTwoPanes();
  const [choosingFor, setChoosingFor] = useState<string | null>(null);
  const [focused, setFocused] = useState(0);
  // The text lands in the draft once; a reload or Back does not put it there again.
  useEffect(() => {
    if (text !== undefined)
      void navigate({ search: (search) => ({ ...search, text: undefined }), replace: true });
  }, [text, navigate]);

  // A person given only conversations with others opens those, not the Bot's own chat.
  const opens = (column: ChatColumn) => {
    const can = rows.find((each) => each.id === column.botId)?.can;
    return !can || can.message || (column.topic !== null && can.share);
  };
  const main = { botId, topic };
  const columns = distinctColumns([main, ...readBeside(beside).filter(opens)]);
  const shown = wide ? columns : [main];
  const several = shown.length > 1;
  const active = focused < shown.length ? focused : 0;

  // A chat just opened beside the others comes into view, ready to be written in.
  const strip = useRef<HTMLDivElement>(null);
  const opening = useRef<string | null>(null);
  const shownKeys = shown.map(columnKey);
  useEffect(() => {
    const at = opening.current === null ? -1 : shownKeys.indexOf(opening.current);
    if (at < 0) return;
    opening.current = null;
    setFocused(at);
    strip.current?.children[at]?.scrollIntoView({ block: "nearest", inline: "nearest" });
    document.getElementById(`composer-${paneSuffix(at)}`)?.focus({ preventScroll: true });
  }, [shownKeys.join(",")]);
  const open = (column: ChatColumn) => {
    setChoosingFor(null);
    opening.current = columnKey(column);
    void navigate({
      resetScroll: false,
      search: (search) => ({
        ...search,
        with: writeBeside(
          distinctColumns([
            { botId, topic: search.topic ?? null },
            ...readBeside(search.with),
            column,
          ]).slice(1),
        ),
      }),
    });
  };
  const close = (index: number) => {
    setFocused(active === index ? 0 : active > index ? active - 1 : active);
    void navigate({
      resetScroll: false,
      search: (search) => ({
        ...search,
        with: writeBeside(columns.filter((_, at) => at > 0 && at !== index)),
      }),
    });
  };

  const here = rows.find((each) => each.id === botId);
  if (here && !opens(main)) return <ChatNotGiven row={here} />;
  return (
    <>
      {/* Columns keep a width a chat reads well at; past the window's, the strip scrolls sideways. */}
      <div
        ref={strip}
        data-chat-columns={shown.length}
        className={
          several
            ? "flex h-pane overflow-x-auto overflow-y-hidden overscroll-x-contain"
            : "contents"
        }
      >
        {shown.map((column, index) => (
          <div
            key={columnKey(column)}
            data-chat-column={columnKey(column)}
            onFocusCapture={() => setFocused(index)}
            onPointerDownCapture={() => setFocused(index)}
            className={
              several
                ? cn(
                    "h-full flex-1 basis-0 [--ng-pane-h:100%]",
                    shown.length > 2 ? "min-w-96" : "min-w-80",
                    index > 0 && "border-s border-line",
                  )
                : "contents"
            }
          >
            <PaneProvider
              value={{
                suffix: paneSuffix(index),
                place: (chat) => ({ ...replacedPlace(columns, index, chat), resetScroll: false }),
              }}
            >
              <ChatScreen
                botId={column.botId}
                topic={column.topic}
                {...(index === 0 ? { initialText: text, openAt: row, onOpened: opened } : {})}
                {...(several
                  ? {
                      pane: {
                        active: active === index,
                        ...(index > 0 ? { onClose: () => close(index) } : {}),
                      },
                    }
                  : {})}
                {...(wide && columns.length < COLUMNS_MAX
                  ? { onOpenBeside: () => setChoosingFor(column.botId) }
                  : {})}
              />
            </PaneProvider>
          </div>
        ))}
      </div>
      {seek ? <SeekMessage key={`${columnKey(main)}:${seek}`} seek={seek} /> : null}
      {wide ? (
        <BesideChooser
          botId={choosingFor}
          columns={columns}
          onClose={() => setChoosingFor(null)}
          onPick={open}
        />
      ) : null}
    </>
  );
}
