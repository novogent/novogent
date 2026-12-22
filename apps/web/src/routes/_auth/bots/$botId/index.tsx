import { COMPANY_BOT_ID } from "@novogent/api/schemas/bot-id";
import { TOPIC_ID_PATTERN } from "@novogent/api/schemas/topic-id";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { BotFace } from "@/components/bot-face";
import { Sheet } from "@/components/bot-page/sheet";
import { ChatScreen } from "@/components/chat/chat-screen";
import { ChatNotGiven } from "@/components/chat/states";
import { PaneIds } from "@/components/chat/pane";
import { SeekMessage } from "@/components/palette/seek";
import { useTwoPanes } from "@/components/shell/browser";
import { useShell } from "@/components/shell/shell-context";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/bots/$botId/")({
  // `?seek=` opens the chat on a passage a search found (`seekParam` in packages/core); `?text=`
  // (from a `novogent://bots/<id>?text=` link) puts text in the composer, never sending it;
  // `?with=` opens another Bot's chat beside this one where the screen has room for two;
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
    with:
      typeof search.with === "string" && COMPANY_BOT_ID.test(search.with) ? search.with : undefined,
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
 * A Bot's chat (its Bot Chat or a topic), and another Bot's beside it on a wide screen. Keyed by
 * the Bot and topic, so each starts fresh.
 */
function BotChatRoute() {
  const { botId } = Route.useParams();
  const { seek, text, with: withBot, topic, row } = Route.useSearch();
  const chatKey = topic ? `${botId}/${topic}` : botId;
  const navigate = Route.useNavigate();
  // The row is opened once; a reload or Back starts at the chat's end again.
  const opened = useCallback(
    () => void navigate({ search: (search) => ({ ...search, row: undefined }), replace: true }),
    [navigate],
  );
  const { rows } = useShell().roster;
  const two = useTwoPanes();
  const [choosing, setChoosing] = useState(false);
  const [active, setActive] = useState<"main" | "beside">("main");
  // The text lands in the draft once; a reload or Back does not put it there again.
  useEffect(() => {
    if (text !== undefined)
      void navigate({ search: (search) => ({ ...search, text: undefined }), replace: true });
  }, [text, navigate]);

  const talks = (id: string) => rows.find((each) => each.id === id)?.can.message !== false;
  const here = rows.find((each) => each.id === botId);
  const beside = two && withBot && withBot !== botId && talks(withBot) ? withBot : undefined;
  const openBeside = two ? () => setChoosing(true) : undefined;
  const chooser = (
    <BesideChooser
      botId={botId}
      open={choosing}
      onOpenChange={setChoosing}
      onPick={(id) => {
        setChoosing(false);
        setActive("beside");
        void navigate({ search: (search) => ({ ...search, with: id }) });
      }}
    />
  );

  if (here && !here.can.message && !(topic && here.can.share)) return <ChatNotGiven row={here} />;
  if (!beside) {
    return (
      <>
        <ChatScreen
          key={chatKey}
          botId={botId}
          topic={topic ?? null}
          initialText={text}
          onOpenBeside={openBeside}
          openAt={row}
          onOpened={opened}
        />
        {seek ? <SeekMessage key={`${chatKey}:${seek}`} seek={seek} /> : null}
        {two ? chooser : null}
      </>
    );
  }
  return (
    <div className="grid h-pane grid-cols-2">
      <div
        className="min-w-0"
        onFocusCapture={() => setActive("main")}
        onPointerDownCapture={() => setActive("main")}
      >
        <ChatScreen
          key={chatKey}
          botId={botId}
          topic={topic ?? null}
          initialText={text}
          pane={{ active: active === "main" }}
          onOpenBeside={openBeside}
          openAt={row}
          onOpened={opened}
        />
      </div>
      <div
        className="min-w-0 border-s border-line"
        onFocusCapture={() => setActive("beside")}
        onPointerDownCapture={() => setActive("beside")}
      >
        <PaneIds value="beside">
          <ChatScreen
            key={beside}
            botId={beside}
            pane={{
              active: active === "beside",
              onClose: () => {
                setActive("main");
                void navigate({ search: (search) => ({ ...search, with: undefined }) });
              },
            }}
          />
        </PaneIds>
      </div>
      {seek ? <SeekMessage key={`${chatKey}:${seek}`} seek={seek} /> : null}
      {chooser}
    </div>
  );
}

/** The other Bots, one of which opens beside this chat. */
function BesideChooser({
  botId,
  open,
  onOpenChange,
  onPick,
}: {
  botId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (id: string) => void;
}) {
  const { t } = useTranslation();
  const { rows } = useShell().roster;
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), enabled: open });
  const others = (bots.data ?? []).filter(
    (bot) => bot.id !== botId && rows.find((each) => each.id === bot.id)?.can.message !== false,
  );
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("chat.beside.title")}
      description={t("chat.beside.subtitle")}
    >
      <ul className="card overflow-hidden">
        {others.map((bot) => (
          <li key={bot.id} className="not-first:separator-t">
            <button
              type="button"
              data-beside={bot.id}
              onClick={() => onPick(bot.id)}
              className="pressable flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-start hover:bg-fill-2"
            >
              <BotFace botId={bot.id} hue={hueForBot(bot)} size={40} />
              <span className="min-w-0 flex-1 truncate text-body font-medium">{bot.name}</span>
              <ChevronRight className="size-5 shrink-0 text-ink-3 rtl:rotate-180" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
