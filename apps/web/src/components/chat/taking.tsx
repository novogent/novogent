import { maskSecrets } from "@novogent/api/schemas/bring-over";
import { conversationPlace } from "@novogent/api/schemas/conversation";
import {
  readableLine,
  takenRange,
  taskWords,
  type TakenFile,
  type TakenMessage,
} from "@novogent/core";
import type { GiveStart } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useRouter } from "@tanstack/react-router";
import { Check, ListTodo, Send, X } from "lucide-react";
import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { usePlaceName } from "@/components/for-you/reminders";
import { useShell } from "@/components/shell/shell-context";
import { client } from "@/utils/orpc";

import { readChatFile } from "./chat-file";

const TakeSheet = lazy(() =>
  import("./take-sheet").then((module) => ({ default: module.TakeSheet })),
);

/** What the messages of a chat offer to be taken elsewhere with. */
export interface Taking {
  /** Messages are being chosen. */
  on: boolean;
  /** The messages that can be chosen while `on`, by id. */
  takes: ReadonlyMap<string, TakenMessage>;
  picked: ReadonlySet<string>;
  toggle: (id: string) => void;
  /** Chooses everything from the message chosen last to this one; null while none is. */
  to: ((id: string) => void) | null;
  /** Opens Give a task with one message; null when the person gives no Bot a task. */
  task: ((message: { id: string | null; rowId: number | null; text: string }) => void) | null;
}

export const TakingContext = createContext<Taking | null>(null);
/** The message a menu or a mark stands in. */
export const TakeIdContext = createContext<string | null>(null);

/** Reads a file of a message through the door it came by. */
async function readTaken(file: TakenFile): Promise<File> {
  const blob =
    file.from === "group"
      ? await client.groups.file({
          groupId: file.groupId,
          messageId: file.messageId,
          fileId: file.fileId,
        })
      : file.door === "audio"
        ? await client.files.audio({ botId: file.botId, path: file.path })
        : await readChatFile(file.door, file.botId, file.path);
  return new File([await blob.arrayBuffer()], file.name, { type: blob.type });
}

const NONE: ReadonlyMap<string, TakenMessage> = new Map();
const NOBODY: ReadonlySet<string> = new Set();

/** The address of a message on this server, or of its group. */
function useAddressOf(): (chat: string, rowId: number | null) => string {
  const router = useRouter();
  return useCallback(
    (chat, rowId) => {
      const place = conversationPlace(chat);
      if (!place) return window.location.origin;
      const { href } =
        place.kind === "group"
          ? router.buildLocation({ to: "/groups/$groupId", params: { groupId: place.groupId } })
          : router.buildLocation({
              to: "/bots/$botId",
              params: { botId: place.botId },
              search: {
                ...(place.topic === null ? {} : { topic: place.topic }),
                ...(rowId === null ? {} : { row: rowId }),
              },
            });
      return new URL(href, window.location.origin).href;
    },
    [router],
  );
}

/**
 * Choosing messages of the chat named `chat` and taking them to a task or to another Bot. `read`
 * gives its messages, oldest first, and must be stable while they are the same: it runs only once
 * something is taken, because a long chat has many.
 */
export function useTaking({
  chat,
  botId,
  read,
}: {
  chat: string;
  /** The Bot the chat is with; null in a group. */
  botId: string | null;
  read: () => TakenMessage[];
}): {
  taking: Taking;
  stop: () => void;
  /** Opens Give a task with words selected in a reply; null when the person gives no Bot a task. */
  passage: ((text: string, rowId: number | null) => void) | null;
  bar: ReactNode;
} {
  const { t, i18n } = useTranslation();
  const { roster, giveTask } = useShell();
  const name = usePlaceName(chat);
  const addressOf = useAddressOf();
  // Kept with its chat: another one opens with nothing chosen.
  const [choice, setChoice] = useState<{ chat: string; ids: ReadonlySet<string> } | null>(null);
  const last = useRef<string | null>(null);
  // Read through a ref, so a reply being written does not redraw every message's menu.
  const readNow = useRef(read);
  readNow.current = read;
  const [sending, setSending] = useState<TakenMessage[] | null>(null);
  const on = choice?.chat === chat;
  const ids = on ? choice.ids : NOBODY;
  const takes = useMemo(
    () => (on ? new Map(read().map((message) => [message.id, message])) : NONE),
    [on, read],
  );
  const chosen = useMemo(
    () => [...takes.values()].filter((message) => ids.has(message.id)),
    [takes, ids],
  );
  const stop = useCallback(() => {
    last.current = null;
    setChoice(null);
  }, []);
  const toggle = useCallback(
    (id: string) =>
      setChoice((now) => {
        const next = new Set(now?.chat === chat ? now.ids : []);
        if (!next.delete(id)) {
          next.add(id);
          last.current = id;
        }
        return { chat, ids: next };
      }),
    [chat],
  );
  const to = useCallback(
    (id: string) => {
      const from = last.current;
      if (from === null) return;
      const range = takenRange([...takes.values()], from, id);
      last.current = id;
      setChoice((now) => ({
        chat,
        ids: new Set([...(now?.chat === chat ? now.ids : []), ...range]),
      }));
    },
    [chat, takes],
  );
  const assigns = roster.rows.some((row) => row.can.assign);
  const asked = roster.rows.find((row) => row.id === botId && row.can.assign)?.id;
  const give = useCallback(
    (messages: TakenMessage[]) => {
      const start: GiveStart = {
        text: taskWords(messages, { attached: t("chat.take.attached"), locale: i18n.language }),
        files: [
          ...new Map(
            messages.flatMap(({ files }) => files).map((file) => [file.key, file]),
          ).values(),
        ].map((file) => ({ key: file.key, name: file.name, read: () => readTaken(file) })),
        source: { chat, rowId: messages[0]?.rowId ?? null },
      };
      giveTask(asked, start);
    },
    [chat, asked, giveTask, t, i18n.language],
  );
  const single = useCallback(
    (given: { id: string | null; rowId: number | null; text: string }) => {
      const known =
        given.id === null ? undefined : readNow.current().find(({ id }) => id === given.id);
      give([
        known ?? {
          id: given.id ?? "",
          rowId: given.rowId,
          who: "",
          other: false,
          text: maskSecrets(given.text),
          at: null,
          files: [],
        },
      ]);
    },
    [give],
  );
  const passage = useCallback(
    (text: string, rowId: number | null) => single({ id: null, rowId, text }),
    [single],
  );
  const ranged = ids.size > 0 ? to : null;
  const taking = useMemo<Taking>(
    () => ({ on, takes, picked: ids, toggle, to: ranged, task: assigns ? single : null }),
    [on, takes, ids, toggle, ranged, assigns, single],
  );
  const group = conversationPlace(chat)?.kind === "group";
  const bar = (
    <>
      {on ? (
        <section
          aria-label={t("chat.take.bar")}
          data-take-bar
          className="flex flex-wrap items-center gap-2 rounded-2xl bg-elevated py-1.5 ps-3.5 pe-1.5"
        >
          <p role="status" className="min-w-0 flex-1 text-footnote font-medium whitespace-nowrap">
            {t("chat.take.count", { count: chosen.length })}
          </p>
          <IconButton
            data-action="take-stop"
            label={t("chat.take.stop")}
            onClick={stop}
            className="order-1 min-[640px]:order-last"
          >
            <X aria-hidden />
          </IconButton>
          <div className="order-last flex w-full gap-2 min-[640px]:order-1 min-[640px]:w-auto">
            {assigns ? (
              <Button
                data-action="take-task"
                disabled={chosen.length === 0}
                icon={<ListTodo aria-hidden />}
                className="flex-1"
                onClick={() => {
                  give(chosen);
                  stop();
                }}
              >
                {t("chat.take.task")}
              </Button>
            ) : null}
            <Button
              variant="primary"
              data-action="take-send"
              disabled={chosen.length === 0}
              icon={<Send aria-hidden />}
              className="flex-1"
              onClick={() => setSending(chosen)}
            >
              {t("chat.take.send")}
            </Button>
          </div>
        </section>
      ) : null}
      {sending ? (
        <Suspense fallback={null}>
          <TakeSheet
            messages={sending}
            except={botId}
            from={t(group ? "chat.take.copiedGroup" : "chat.take.copied", { name })}
            address={addressOf(chat, sending[0]?.rowId ?? null)}
            read={readTaken}
            onClose={(done) => {
              setSending(null);
              if (done) stop();
            }}
          />
        </Suspense>
      ) : null}
    </>
  );
  return { taking, stop, passage: assigns ? passage : null, bar };
}

/**
 * A message's place in the chat. While messages are chosen it stands beside its own round mark; its
 * content is the same element either way, so nothing in it starts over.
 */
export function TakeMark({ id, children }: { id: string; children: ReactNode }) {
  const { t } = useTranslation();
  const taking = useContext(TakingContext);
  const message = taking?.takes.get(id);
  const picked = taking?.picked.has(id) ?? false;
  return (
    <TakeIdContext.Provider value={id}>
      <div className={taking?.on ? "relative ps-12" : "contents"}>
        {taking && message ? (
          <button
            type="button"
            role="checkbox"
            aria-checked={picked}
            data-take={id}
            aria-label={t("chat.take.pick", {
              name: message.who,
              words: readableLine(message.text).slice(0, 80) || (message.files[0]?.name ?? ""),
            })}
            onClick={(event) => {
              if (event.shiftKey && taking.to) taking.to(id);
              else taking.toggle(id);
            }}
            className="absolute start-0 top-0 grid size-11 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            <span
              aria-hidden
              className={cn(
                "grid size-6 place-items-center rounded-full",
                picked ? "bg-accent text-accent-ink" : "ring-2 ring-line-strong ring-inset",
              )}
            >
              {picked ? <Check className="size-4" strokeWidth={2.5} /> : null}
            </span>
          </button>
        ) : null}
        {children}
      </div>
    </TakeIdContext.Provider>
  );
}
